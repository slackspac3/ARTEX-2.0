//go:build performance

package assurance

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"
)

// TestReportingReadPerformance exercises the integrated Assurance Center on
// loopback. The budget covers authenticated API reads, including audit writes.
// Enrollment, synthetic data creation and one warm-up per user are excluded.
func TestReportingReadPerformance(t *testing.T) {
	const (
		clients   = 4
		reads     = 20
		p95Budget = 1500 * time.Millisecond
		maxBudget = 5 * time.Second
	)
	cfg, err := pgx.ParseConfig(os.Getenv("ARTEX_ASSURANCE_TEST_DSN"))
	if err != nil || cfg.Host != "127.0.0.1" || cfg.Database != "artextest" {
		t.Fatal("requires the isolated CI PostgreSQL fixture on loopback")
	}
	db, run := accountTestStore(t)
	run(`CREATE TABLE findings(id bigint PRIMARY KEY, severity text, verification_status text, evidence text,
		confidence_rationale text, counterevidence text, report text, evidence_version bigint,
		report_evidence_version bigint, status text);
		CREATE TABLE finding_traffic_bindings(id bigserial, finding_id bigint, snapshot_id text, role text, note text, position int);
		INSERT INTO findings SELECT i,'high','verified','private-data','private-data','','private-data',1,1,'pending'
			FROM generate_series(1,64) i;
		INSERT INTO finding_traffic_bindings(finding_id,snapshot_id,role,note,position)
			SELECT i,'synthetic','supporting','private-data',1 FROM generate_series(1,64) i WHERE i%4<>0;`)

	// The setup helper pins its search path to a single connection. Set it
	// on every connection of a dedicated pool so database reads can overlap.
	var schema string
	if err := db.QueryRow("SELECT current_schema()").Scan(&schema); err != nil || schema == "" {
		t.Fatal("no isolated assurance schema")
	}
	cfg.RuntimeParams["search_path"] = schema
	pool := stdlib.OpenDB(*cfg)
	defer pool.Close()
	pool.SetMaxOpenConns(clients)
	pool.SetMaxIdleConns(clients)
	h := openAccountTest(t, pool, false)
	adminCookie := h.login("admin", firstPassword, adminPassword)
	server := httptest.NewTLSServer(h.handler)
	defer server.Close()

	var sessions [clients]*http.Cookie
	var endpoints [clients]string
	for i := range clients {
		role := reviewer
		endpoints[i] = "summary"
		if i%2 == 1 {
			role = executive
			endpoints[i] = "report"
		}
		name := fmt.Sprintf("reader%d", i)
		h.create(adminCookie, name, role)
		sessions[i] = h.login(name, firstPassword, reviewPassword)
		if err := checkRead(t.Context(), server, sessions[i], endpoints[i], maxBudget); err != nil {
			t.Fatalf("warm-up %s: %v", endpoints[i], err)
		}
	}

	ctx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()
	var latencies [clients][reads]time.Duration
	var group sync.WaitGroup
	start := make(chan struct{})
	for i := range clients {
		group.Go(func() {
			<-start
			for j := range reads {
				begin := time.Now()
				if err := checkRead(ctx, server, sessions[i], endpoints[i], maxBudget); err != nil {
					t.Errorf("%s read %d: %v", endpoints[i], j+1, err)
					return
				}
				latencies[i][j] = time.Since(begin)
			}
		})
	}
	close(start)
	group.Wait()
	if t.Failed() {
		return
	}
	// Confirm all four distinct principals reached the audited service.
	var actors, events int
	if err := pool.QueryRowContext(ctx, `SELECT count(DISTINCT actor),count(*) FROM assurance_events
		WHERE action IN ('summary','report') AND outcome='allowed'`).Scan(&actors, &events); err != nil ||
		actors != clients || events != clients*(reads+1) {
		t.Fatalf("incomplete audit trail for reads: actors=%d events=%d", actors, events)
	}
	for _, endpoint := range []string{"summary", "report"} {
		var samples []time.Duration
		for i, name := range endpoints {
			if name == endpoint {
				samples = append(samples, latencies[i][:]...)
			}
		}
		slices.Sort(samples)
		p95 := samples[(len(samples)*95+99)/100-1]
		worst := samples[len(samples)-1]
		fmt.Printf("PERFORMANCE %s_clients=%d %s_requests=%d %s_p95_us=%d %s_max_us=%d\n",
			endpoint, clients/2, endpoint, len(samples), endpoint, p95.Microseconds(), endpoint, worst.Microseconds())
		if p95 > p95Budget || worst > maxBudget {
			t.Errorf("%s latency out of budget: p95 %s, max %s", endpoint, p95, worst)
		}
	}
}

func checkRead(parent context.Context, server *httptest.Server, cookie *http.Cookie, endpoint string, limit time.Duration) error {
	ctx, cancel := context.WithTimeout(parent, limit)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, "GET", server.URL+prefix+endpoint, nil)
	if err != nil {
		return err
	}
	req.Host = "review.example"
	req.Header.Set("Origin", origin)
	req.AddCookie(cookie)
	res, err := server.Client().Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK || res.Header.Get("Cache-Control") != "no-store" {
		return fmt.Errorf("unexpected response status or cache policy (HTTP %d)", res.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, 256<<10))
	var got snapshot
	if err != nil || bytes.Contains(data, []byte("private-data")) || json.Unmarshal(data, &got) != nil ||
		got.Workspace != "team" || got.Counts != (counts{Total: 64, Pending: 64, Unlinked: 16}) {
		return errors.New("invalid or non-minimized snapshot")
	}
	if endpoint == "summary" && (len(got.Items) != pageSize || got.Items[0].ID != 64 || got.Next != 45) {
		return errors.New("reviewer queue missing or out of order")
	}
	if endpoint == "report" && (got.Items != nil || got.Next != 0) {
		return errors.New("executive export contained individual records")
	}
	return nil
}
