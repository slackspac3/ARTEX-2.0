package assurance

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
)

const origin = "https://review.example"

func config(t *testing.T) Config {
	return Config{
		Workspace: "team", Origin: origin, BootstrapFile: filepath.Join(t.TempDir(), "bootstrap"), ReviewDays: 15, AuditDays: 30,
	}
}

func TestConfig(t *testing.T) {
	c := config(t)
	if c.validate() != nil {
		t.Fatal("valid configuration rejected")
	}
	for _, change := range []func(*Config){
		func(c *Config) { c.Origin = "http://review.example" },
		func(c *Config) { c.Origin = "https://a@review.example" },
		func(c *Config) { c.Origin = "https://review.example/path" },
		func(c *Config) { c.Origin = "https://review.example/" },
		func(c *Config) { c.Origin = "https://review.example?test=1" },
		func(c *Config) { c.ReviewDays = 31 },
		func(c *Config) { c.Workspace = "" },
		func(c *Config) { c.BootstrapFile = "relative" },
		func(c *Config) { c.BootstrapFile = "" },
	} {
		bad := c
		change(&bad)
		if bad.validate() == nil {
			t.Fatal("invalid deployment configuration accepted")
		}
	}
	raw, err := json.Marshal(c)
	if err != nil {
		t.Fatal(err)
	}
	if got, err := parse(strings.NewReader(string(raw))); err != nil || got != c {
		t.Fatal("configuration did not round-trip", err)
	}
	for _, invalid := range []string{
		string(raw) + "{}",
		strings.TrimSuffix(string(raw), "}") + `,"password":"inline"}`,
		strings.TrimSuffix(string(raw), "}") + `,"tenant_id":"old"}`,
	} {
		if _, err := parse(strings.NewReader(invalid)); err == nil {
			t.Fatal("accepted unsupported configuration data")
		}
	}
}

func TestGates(t *testing.T) {
	s := Service{cfg: config(t), https: func(r *http.Request) bool { return r.TLS != nil }}
	handler := s.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { t.Error("unexpected panel access") }))
	for _, tc := range []struct {
		method, url, from string
		status            int
	}{
		{"GET", origin + "/api/me", "", 401}, {"GET", origin + prefix + "access", "", 503}, // No account store.
		{"GET", "https://different.example" + prefix + "access", "", 403}, {"POST", origin + prefix + "logout", "https://different.example", 403},
		{"GET", "http://review.example" + prefix + "access", "", 403}, {"POST", origin + prefix + "login", "", 403},
		{"POST", origin + prefix + "login", "https://different.example", 403},
		{"POST", origin + prefix + "login", origin, 400}, // Missing JSON content type.
		{"GET", origin + prefix + "start", "", 404},
		{"POST", origin + prefix + "callback", origin, 404},
		{"POST", origin + "/api/auth/login", "", 403}, {"POST", origin + "/api/auth/login", origin, 401},
	} {
		w := httptest.NewRecorder()
		r := httptest.NewRequest(tc.method, tc.url, nil)
		if tc.from != "" {
			r.Header.Set("Origin", tc.from)
		}
		handler.ServeHTTP(w, r)
		if w.Code != tc.status || w.Header().Get("Cache-Control") != "no-store" {
			t.Errorf("%s %d", tc.url, w.Code)
		}
	}
}

func TestPostgresReview(t *testing.T) {
	db, run := accountTestStore(t)
	run(`CREATE TABLE findings(id bigint PRIMARY KEY, severity text, verification_status text,evidence text,confidence_rationale text,counterevidence text,report text,
    evidence_version bigint,report_evidence_version bigint,status text);
 CREATE TABLE finding_traffic_bindings(id bigserial,finding_id bigint,snapshot_id text,role text,note text,position int);
 INSERT INTO findings SELECT i,'high','verified','private-data','private-data','','private-data',1,1,'pending' FROM generate_series(1,25) i;
 INSERT INTO finding_traffic_bindings(finding_id,snapshot_id,role,note,position) VALUES(25,'a','supporting','private-data',1);
 UPDATE findings SET severity='private-data',report_evidence_version=0 WHERE id=24;`)
	h := openAccountTest(t, db, false)
	s := h.service
	ctx := context.Background()
	other := Service{db: db, cfg: s.cfg, https: s.https, local: s.local}
	other.cfg.Workspace = "other"
	if other.bind(ctx) == nil {
		t.Fatal("reassignment allowed")
	}
	other.cfg = Config{}
	if other.bind(ctx) == nil {
		t.Fatal("downgrade allowed")
	}
	w := httptest.NewRecorder()
	other.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t.Fatal("local replica served an enrolled store")
	})).ServeHTTP(w, httptest.NewRequest("GET", origin+"/api/me", nil))
	if w.Code != 503 || !s.ready(ctx) || other.ready(ctx) {
		t.Fatal("readiness did not reflect the binding")
	}
	run("ALTER TABLE assurance_events RENAME TO offline_events")
	if s.ready(ctx) {
		t.Fatal("incomplete restore reported ready")
	}
	run("ALTER TABLE offline_events RENAME TO assurance_events")
	if !s.ready(ctx) {
		t.Fatal("readiness did not recover")
	}
	// Use real workspace identities and sessions even when testing the
	// existing approval and review flows. An administrator can change the
	// author's role, but a role change cannot manufacture a second signer.
	adminCookie := h.login("admin", firstPassword, adminPassword)
	a := actor{Role: reviewer, Key: h.create(adminCookie, "writer", reviewer)}
	b := actor{Role: publisher, Key: h.create(adminCookie, "publisher", publisher)}
	e := actor{Role: executive, Key: h.create(adminCookie, "reader", executive)}
	h.create(adminCookie, "auditor", auditor)
	adminActor := actor{Role: admin, Key: h.find(adminCookie, "admin").ID}
	cookies := map[string]*http.Cookie{
		admin:     adminCookie,
		reviewer:  h.login("writer", firstPassword, reviewPassword),
		publisher: h.login("publisher", firstPassword, reviewPassword),
		executive: h.login("reader", firstPassword, reviewPassword),
		auditor:   h.login("auditor", firstPassword, reviewPassword),
	}
	switchAuthor := func(role string) *http.Cookie {
		t.Helper()
		h.change(adminCookie, "role", a.Key, role, "", 204)
		return h.login("writer", reviewPassword, "")
	}
	request := func(p actor, method, path, body string, status int) string {
		t.Helper()
		cookie := cookies[p.Role]
		if p.Role == publisher && p.Key == a.Key {
			cookie = switchAuthor(publisher)
			defer func() { cookies[reviewer] = switchAuthor(reviewer) }()
		}
		return h.request(cookie, method, path, body, status).Body.String()
	}
	t.Run("EngagementReports", func(t *testing.T) { testEngagements(t, request, run, a, b, e, adminActor) })
	if !s.ReportingReady(ctx) || !s.ready(ctx) {
		t.Fatal("reporting schema did not pass readiness checks")
	}
	request(a, "GET", "me", "", 401)
	request(adminActor, "GET", "me", "", 202)
	request(a, "GET", "assurance/audit", "", 403)
	request(a, "GET", "assurance/report", "", 403)
	request(e, "POST", "assurance/decisions", "{}", 403)
	request(adminActor, "POST", "assurance/decisions", "{}", 403)
	request(a, "POST", "assurance/decisions", `{"unexpected":true}`, 400)
	get := func() snapshot {
		t.Helper()
		var out snapshot
		if err := json.Unmarshal([]byte(request(a, "GET", "assurance/summary", "", 200)), &out); err != nil {
			t.Fatal(err)
		}
		return out
	}
	v := get()
	if v.Counts.Total != 25 || v.Counts.Outdated != 1 || v.Counts.Unlinked != 24 || len(v.Items) != 20 || v.Next != 6 || !v.Items[0].Eligible || v.Items[1].Eligible {
		t.Fatal("incorrect counts or review gates")
	}
	remaining, err := s.summary(ctx, a, v.Next, "pending", false)
	if err != nil || len(remaining.Items) != 5 {
		t.Fatal("pagination", err)
	}
	decide := func(who actor, i item, outcome, reason string, attest bool, status int) {
		t.Helper()
		body, _ := json.Marshal(decision{ID: i.ID, Revision: i.Revision, Previous: i.Previous, Outcome: outcome, Reason: reason, Attest: attest})
		request(who, "POST", "assurance/decisions", string(body), status)
	}
	i := v.Items[0]
	decide(a, v.Items[1], "recommended", "supported", true, 403)
	decide(a, i, "recommended", "supported", false, 403)
	decide(a, i, "recommended", "free text", true, 403)
	decide(b, i, "approved", "independent", true, 403)
	run("ALTER TABLE assurance_events ADD CONSTRAINT reject_decision CHECK (action <> 'decision')")
	decide(a, i, "recommended", "supported", true, 503)
	if get().Counts.Recommended != 0 {
		t.Fatal("decision survived failed audit")
	}
	run("ALTER TABLE assurance_events DROP CONSTRAINT reject_decision")
	decide(a, i, "recommended", "supported", true, 204)
	decide(a, i, "recommended", "supported", true, 409)
	i = get().Items[0]
	decide(actor{Role: publisher, Key: a.Key}, i, "approved", "independent", true, 403)
	decide(b, i, "approved", "independent", true, 204)
	if get().Counts.Approved != 1 {
		t.Fatal("approval missing")
	}
	for _, path := range []string{"assurance/summary", "assurance/report"} {
		if strings.Contains(request(e, "GET", path, "", 200), "items") {
			t.Fatal("executive received item data")
		}
	}
	run("UPDATE finding_traffic_bindings SET note='changed'")
	v = get()
	if v.Counts.Approved != 0 || v.Counts.Changed != 1 {
		t.Fatal("stale approval retained")
	}
	i = v.Items[0]
	run("UPDATE findings SET counterevidence='private-data' WHERE id=25")
	decide(a, i, "recommended", "supported", true, 409)
	i = get().Items[0]
	decide(a, i, "recommended", "supported", true, 403)
	decide(a, i, "returned", "conflict", true, 204)
	if !strings.Contains(request(actor{Role: auditor, Key: digest("d")}, "GET", "assurance/audit", "", 200), "returned") {
		t.Fatal("missing audit")
	}
	run("UPDATE assurance_decisions SET recorded_at=now()-interval '16 days';UPDATE assurance_events SET recorded_at=now()-interval '31 days';UPDATE assurance_sessions SET expires_at=now()")
	if err := s.prune(ctx); err != nil {
		t.Fatal(err)
	}
	var retained int
	if err := db.QueryRow("SELECT count(*) FROM assurance_engagements").Scan(&retained); err != nil || retained != 0 {
		t.Fatal("expired engagement retained", err)
	}
	var count int
	if err := db.QueryRow("SELECT (SELECT count(*) FROM assurance_decisions)+(SELECT count(*) FROM assurance_events)+(SELECT count(*) FROM assurance_sessions)").Scan(&count); err != nil || count != 0 {
		t.Fatal("retention", err, count)
	}
	cookies[reviewer] = h.login("writer", reviewPassword, "")
	if get().Counts.Total != 25 {
		t.Fatal("source data affected")
	}
	request(a, "POST", "assurance/logout", "", 204)
	request(a, "GET", "assurance/summary", "", 401)
	cookies[reviewer] = h.login("writer", reviewPassword, "")
	request(a, "GET", "assurance/summary", "", 200)
	run("UPDATE assurance_sessions SET expires_at=now()-interval '1 minute'")
	request(a, "GET", "assurance/summary", "", 401)
}
