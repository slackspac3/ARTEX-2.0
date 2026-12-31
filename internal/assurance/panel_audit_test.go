package assurance

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
)

// This exercises only the reporting gate. A synthetic panel can reject a
// request after the gate, so a receipt must never be read as proof of success.
func TestManagedPanelAuditBoundary(t *testing.T) {
	db, run := accountTestStore(t)
	h := openAccountTest(t, db, false)
	adminCookie := h.login("admin", firstPassword, adminPassword)
	adminID := h.find(adminCookie, "admin").ID
	reviewerID := h.create(adminCookie, "writer", reviewer)
	writerCookie := h.login("writer", firstPassword, reviewPassword)
	status, calls := http.StatusForbidden, 0
	h.handler = h.service.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.WriteHeader(status)
	}))
	const content = `{"note":"private-data"}`
	const path = "fixture?label=private-data"
	h.request(nil, "POST", path, content, 401)
	h.request(writerCookie, "POST", path, content, 401)
	h.request(writerCookie, "GET", "llm/governance?days=30&hours=24", "", 401)
	if calls != 0 {
		t.Fatal("non-administrator request reached the panel")
	}
	rejected := h.request(adminCookie, "POST", path, content, 403)
	status = http.StatusAccepted
	accepted := h.request(adminCookie, "POST", path, content, 202)
	if got := h.request(adminCookie, "GET", path, "", 202).Header().Get("X-ARTEX-Audit-ID"); got != "" {
		t.Fatal("read response unexpectedly claimed a write receipt")
	}
	h.request(adminCookie, "HEAD", path, "", 202)
	h.request(adminCookie, "OPTIONS", path, "", 202)
	if calls != 5 {
		t.Fatal("unexpected dispatch count")
	}

	events := readPanelAudit(t, h, adminCookie)
	if len(events) != 4 {
		t.Fatalf("expected two request/result pairs and no write for reads, got %d rows", len(events))
	}
	for i, want := range []struct {
		code    int
		outcome string
	}{{202, "accepted"}, {403, "rejected"}} {
		result, request := events[2*i], events[2*i+1]
		reply := []*httptest.ResponseRecorder{accepted, rejected}[i]
		if reply.Header().Get("X-ARTEX-Audit-ID") != strconv.FormatInt(request.ID, 10) {
			t.Fatal("response did not identify its request receipt")
		}
		if request.Action != "panel_write" || request.Outcome != "requested" || request.RequestID != request.ID ||
			result.Action != "panel_result" || result.Outcome != want.outcome || result.HTTPStatus != want.code ||
			result.RequestID != request.ID || result.ID <= request.ID || result.Actor != request.Actor || result.Role != admin {
			t.Fatalf("incorrect request/result pair for HTTP %d", want.code)
		}
	}

	// A missing receipt must prevent dispatch, including on retry.
	run(`ALTER TABLE assurance_events ADD CONSTRAINT no_new_panel_receipts CHECK (action <> 'panel_write') NOT VALID`)
	h.request(adminCookie, "POST", path, content, 503)
	if calls != 5 {
		t.Fatal("dispatched a managed panel write without an audit receipt")
	}

	var total, receipts, denials, private int
	err := db.QueryRow(`SELECT count(*),
      count(*) FILTER (WHERE actor=$1 AND role=$2 AND action='panel_write' AND outcome='requested'),
      count(*) FILTER (WHERE actor=$3 AND role=$4 AND action='panel' AND outcome='denied'),
      count(*) FILTER (WHERE to_jsonb(e)::text LIKE '%private-data%')
      FROM assurance_events e WHERE workspace=$5 AND (action IN ('panel','panel_write') OR action LIKE 'panel_result:%')`,
		adminID, admin, reviewerID, reviewer, h.service.space()).Scan(&total, &receipts, &denials, &private)
	if err != nil || total != 6 || receipts != 2 || denials != 2 || private != 0 {
		t.Fatalf("unexpected audit record counts: total=%d receipts=%d denials=%d private=%d err=%v", total, receipts, denials, private, err)
	}

	// Once the handler has run, failed audit storage must leave the
	// request unresolved without replaying the operation or faking a 503.
	run(`ALTER TABLE assurance_events DROP CONSTRAINT no_new_panel_receipts`)
	run(`ALTER TABLE assurance_events ADD CONSTRAINT no_panel_results CHECK (action NOT LIKE 'panel_result:%') NOT VALID`)
	h.request(adminCookie, "PATCH", path, content, 202)
	events = readPanelAudit(t, h, adminCookie)
	if calls != 6 || len(events) != 5 || events[0].Action != "panel_write" || events[0].Outcome != "requested" {
		t.Fatal("result failure lost the receipt or changed dispatch semantics")
	}

	// Interleave writes by the same actor. The first request finishes
	// last and neither result may be attributed to its closest neighbour.
	run(`ALTER TABLE assurance_events DROP CONSTRAINT no_panel_results`)
	h.handler = h.service.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "PATCH" {
			h.request(adminCookie, "PUT", path, content, 409)
			w.WriteHeader(204)
			return
		}
		w.WriteHeader(409)
	}))
	h.request(adminCookie, "PATCH", path, content, 204)
	events = readPanelAudit(t, h, adminCookie)
	if len(events) != 9 || events[0].HTTPStatus != 204 || events[0].RequestID != events[3].ID ||
		events[1].HTTPStatus != 409 || events[1].RequestID != events[2].ID || events[2].ID == events[3].ID {
		t.Fatal("interleaved writes lost their original receipt IDs")
	}
}

func readPanelAudit(t *testing.T, h *accountTest, cookie *http.Cookie) []auditRow {
	t.Helper()
	w := h.request(cookie, "GET", "assurance/audit", "", http.StatusOK)
	var events []auditRow
	if err := json.Unmarshal(w.Body.Bytes(), &events); err != nil {
		t.Fatal(err)
	}
	var writes []auditRow
	for _, e := range events {
		if strings.HasPrefix(e.Action, "panel_") {
			writes = append(writes, e)
		}
	}
	return writes
}

func TestManagedPanelCommitEvidence(t *testing.T) {
	db, run := accountTestStore(t)
	h := openAccountTest(t, db, false)
	adminCookie := h.login("admin", firstPassword, adminPassword)
	run("CREATE TABLE fixture_changes (id bigserial PRIMARY KEY)")

	// A reporting receipt only exists for managed writes.
	if err := RecordPanelCommit(t.Context(), nil, nil); err != nil {
		t.Fatal(err)
	}
	ConfirmPanelCommit(t.Context())

	assertChanges := func(want int) {
		t.Helper()
		var count int
		if err := db.QueryRow("SELECT count(*) FROM fixture_changes").Scan(&count); err != nil || count != want {
			t.Fatalf("fixture changes: got %d want %d err=%v", count, want, err)
		}
	}
	assertWrite := func(result string, code int, committed bool) {
		t.Helper()
		events := readPanelAudit(t, h, adminCookie)
		if len(events) < 2 || events[0].Action != "panel_result" || events[0].Outcome != result || events[0].HTTPStatus != code {
			t.Fatalf("incorrect handler result for %s", result)
		}
		id := events[0].RequestID
		if committed {
			if len(events) < 3 || events[1].Action != "panel_commit" || events[1].Outcome != "committed" || events[1].RequestID != id || events[1].HTTPStatus != 0 {
				t.Fatal("missing independent database confirmation")
			}
			events = events[1:]
		}
		if id == 0 || events[1].Action != "panel_write" || events[1].ID != id {
			t.Fatal("incorrect event correlation")
		}
	}

	// A later HTTP error does not reverse a committed change. Conversely,
	// inserting an event in a transaction that rolls back confirms nothing.
	mode := "commit"
	h.handler = h.service.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tx, err := db.BeginTx(r.Context(), nil)
		if err != nil {
			t.Fatal(err)
		}
		defer tx.Rollback()
		if _, err = tx.Exec("INSERT INTO fixture_changes DEFAULT VALUES"); err != nil {
			t.Fatal(err)
		}
		if err := RecordPanelCommit(r.Context(), nil, tx); err == nil {
			t.Fatal("accepted an unverified database")
		}
		if mode == "rebound" {
			if _, err = tx.Exec("UPDATE assurance_events SET workspace='other' WHERE action='panel_write'"); err != nil {
				t.Fatal(err)
			}
		}
		if err := RecordPanelCommit(r.Context(), db, tx); err != nil {
			w.WriteHeader(503)
			return
		}
		if mode == "rollback" {
			w.WriteHeader(409)
			return
		}
		if err := tx.Commit(); err != nil {
			t.Fatal(err)
		}
		w.WriteHeader(500)
	}))
	h.request(adminCookie, "PUT", "fixture", "", 500)
	assertWrite("failed", 500, true)
	mode = "rollback"
	h.request(adminCookie, "PUT", "fixture", "", 409)
	assertWrite("rejected", 409, false)
	mode = "rebound"
	h.request(adminCookie, "PUT", "fixture", "", 503)
	assertWrite("failed", 503, false)
	mode = "commit"
	run(`ALTER TABLE assurance_events ADD CONSTRAINT no_confirmation CHECK (action NOT LIKE 'panel_commit:%') NOT VALID`)
	h.request(adminCookie, "PUT", "fixture", "", 503)
	assertWrite("failed", 503, false)
	assertChanges(1)
	// A post-commit audit outage cannot roll back a separately committed
	// change. Its HTTP result must not manufacture commit evidence.
	h.handler = h.service.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := db.Exec("INSERT INTO fixture_changes DEFAULT VALUES"); err != nil {
			t.Fatal(err)
		}
		ConfirmPanelCommit(r.Context())
		w.WriteHeader(204)
	}))
	h.request(adminCookie, "PUT", "fixture", "", 204)
	assertWrite("accepted", 204, false)
	assertChanges(2)
	run("ALTER TABLE assurance_events DROP CONSTRAINT no_confirmation")

	// The connection can disappear after an independent operation commits.
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	h.handler = h.service.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := db.Exec("INSERT INTO fixture_changes DEFAULT VALUES"); err != nil {
			t.Fatal(err)
		}
		cancel()
		ConfirmPanelCommit(r.Context())
	}))
	req := httptest.NewRequestWithContext(ctx, "DELETE", origin+"/api/private-data?token=private-data", nil)
	req.Header.Set("Origin", origin)
	req.Header.Set("X-Request-ID", "private-data")
	req.AddCookie(adminCookie)
	h.handler.ServeHTTP(httptest.NewRecorder(), req)
	assertWrite("cancelled", 0, true)
	assertChanges(3)

	h.handler = h.service.Wrap(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusAccepted)
		panic("private-data")
	}))
	func() {
		defer func() {
			if recover() != "private-data" {
				t.Fatal("downstream panic did not propagate")
			}
		}()
		h.request(adminCookie, "POST", "fixture", "", 202)
	}()
	assertWrite("interrupted", 202, false)
	var leaked bool
	if err := db.QueryRow(`SELECT EXISTS (SELECT FROM assurance_events e WHERE to_jsonb(e)::text LIKE '%private-data%')`).Scan(&leaked); err != nil || leaked {
		t.Fatal("private input or panic text entered audit storage")
	}
}

type auditWriteFailure struct{ http.ResponseWriter }

func (auditWriteFailure) Write([]byte) (int, error) { return 0, io.ErrClosedPipe }

type auditUpgrade struct{ *httptest.ResponseRecorder }

func (auditUpgrade) Hijack() (net.Conn, *bufio.ReadWriter, error) { return nil, nil, nil }

func TestPanelResponseSemantics(t *testing.T) {
	for _, tc := range []struct {
		headers []int
		want    int
		outcome string
	}{
		{nil, 200, "accepted"},
		{[]int{100, 103, 403, 200}, 403, "rejected"},
		{[]int{101}, 101, "unknown"},
		{[]int{204}, 204, "accepted"},
		{[]int{303}, 303, "unknown"},
		{[]int{500}, 500, "failed"},
	} {
		w := &panelResponse{ResponseWriter: httptest.NewRecorder()}
		for _, code := range tc.headers {
			w.WriteHeader(code)
		}
		if code, outcome := w.result(true, false); code != tc.want || outcome != tc.outcome {
			t.Fatalf("headers %v: got %d %s", tc.headers, code, outcome)
		}
	}
	rec := httptest.NewRecorder()
	response := &panelResponse{ResponseWriter: rec}
	w := response.writer()
	if _, ok := w.(http.Flusher); !ok {
		t.Fatal("lost stream support")
	}
	if _, ok := w.(http.Hijacker); ok {
		t.Fatal("invented upgrade support")
	}
	if err := http.NewResponseController(w).Flush(); err != nil || !rec.Flushed {
		t.Fatal("stream flush not forwarded")
	}
	if _, err := io.WriteString(w, "body"); err != nil || rec.Body.String() != "body" {
		t.Fatal("body not forwarded")
	}
	w.WriteHeader(409)
	if code, out := response.result(true, false); code != 200 || out != "accepted" {
		t.Fatal("later status replaced implicit streaming response")
	}
	response = &panelResponse{ResponseWriter: auditWriteFailure{httptest.NewRecorder()}}
	if _, ok := response.writer().(http.Flusher); ok {
		t.Fatal("invented stream support")
	}
	if _, err := response.writer().Write([]byte("body")); !errors.Is(err, io.ErrClosedPipe) {
		t.Fatal("lost response error")
	}
	if _, out := response.result(true, false); out != "failed" {
		t.Fatal("write error marked accepted")
	}
	response = &panelResponse{ResponseWriter: auditUpgrade{httptest.NewRecorder()}}
	if _, _, err := http.NewResponseController(response.writer()).Hijack(); err != nil {
		t.Fatal("upgrade not forwarded")
	}
	if _, out := response.result(true, false); out != "unknown" {
		t.Fatal("connection upgrade inferred acceptance")
	}
}
