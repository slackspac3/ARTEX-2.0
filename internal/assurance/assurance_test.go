package assurance

import (
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/golang-jwt/jwt/v5"
	_ "github.com/jackc/pgx/v5/stdlib"
	"golang.org/x/oauth2"
)

const origin = "https://review.example"

func config() Config {
	return Config{
		Tenant: "10000000-1111-2222-3333-444444444444", Client: "20000000-1111-2222-3333-444444444444", Audience: "30000000-1111-2222-3333-444444444444",
		Workspace: "team", Origin: origin, Context: "c5", SecretFile: "secret", ReviewDays: 15, AuditDays: 30,
	}
}

func TestConfig(t *testing.T) {
	c := config()
	if c.validate() != nil {
		t.Fatal("valid config rejected")
	}
	for _, origin := range []string{"http://review.example", "https://a@review.example", "https://review.example/path", "https://review.example/"} {
		c.Origin = origin
		if c.validate() == nil {
			t.Error("unsafe origin accepted")
		}
	}
	c = config()
	c.ReviewDays = 31
	if c.validate() == nil {
		t.Error("invalid retention accepted")
	}
	c = config()
	c.Audience = c.Client
	if c.validate() == nil {
		t.Error("identity and API audiences conflated")
	}
}

func TestClaims(t *testing.T) {
	c := config()
	s := Service{cfg: c}
	id := claims{Tenant: c.Tenant, Object: "50000000-1111-2222-3333-444444444444", Version: "2.0"}
	a := id
	a.Client = c.Client
	a.Scope = "access_as_user"
	a.Contexts = []string{"c5"}
	a.Roles = []string{"ARTEX.team.Reviewer"}
	p, err := s.authorize(id, a)
	if err != nil || p.Role != reviewer || p.Key == id.Object {
		t.Fatal("valid reviewer rejected")
	}
	for _, change := range []func(*claims){
		func(a *claims) { a.Tenant = c.Client }, func(a *claims) { a.Client = c.Tenant }, func(a *claims) { a.Object = c.Tenant },
		func(a *claims) { a.Contexts = nil }, func(a *claims) { a.Contexts = []string{"c4"} },
		func(a *claims) { a.Scope = "not_access_as_user" }, func(a *claims) { a.Roles = []string{"ARTEX.other.Administrator"} },
		func(a *claims) { a.Roles = append(a.Roles, "ARTEX.team.Publisher") }, func(a *claims) { a.Version = "1.0" },
		func(a *claims) { a.NotBefore = time.Now().Unix() + 120 },
	} {
		b := a
		change(&b)
		if _, err = s.authorize(id, b); err == nil {
			t.Fatal("invalid claims accepted")
		}
	}
}

func TestCodeFlow(t *testing.T) {
	c := config()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	keys := &oidc.StaticKeySet{PublicKeys: []crypto.PublicKey{&key.PublicKey}}
	verifier := func(aud string) *oidc.IDTokenVerifier {
		return oidc.NewVerifier(origin, keys, &oidc.Config{ClientID: aud, SupportedSigningAlgs: []string{"RS256"}})
	}
	sign := func(data jwt.MapClaims) string {
		raw, err := jwt.NewWithClaims(jwt.SigningMethodRS256, data).SignedString(key)
		if err != nil {
			t.Error(err)
		}
		return raw
	}
	stub := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		data := jwt.MapClaims{"iss": origin, "exp": time.Now().Unix() + 600, "tid": c.Tenant, "ver": "2.0", "oid": c.Audience, "sub": "example", "aud": c.Client,
			"nonce": digest("nonce/" + r.FormValue("code_verifier"))}
		if r.FormValue("code") == "nonce" {
			data["nonce"] = "different"
		}
		id := sign(data)
		data["aud"] = c.Audience
		if r.FormValue("code") == "aud" {
			data["aud"] = c.Client
		}
		data["azp"] = c.Client
		data["acrs"] = []string{c.Context}
		data["scp"] = "access_as_user"
		data["roles"] = []string{"ARTEX.team.Publisher"}
		jwtAccess := sign(data)
		if r.FormValue("code") == "bad" {
			jwtAccess += "bad"
		}
		reply(w, 200, map[string]string{"token_type": "Bearer", "id_token": id, "access_token": jwtAccess})
	}))
	defer stub.Close()
	s := Service{cfg: c, id: verifier(c.Client), access: verifier(c.Audience), oauth: oauth2.Config{ClientID: c.Client, Endpoint: oauth2.Endpoint{AuthURL: origin + "/auth", TokenURL: stub.URL}}}
	w := httptest.NewRecorder()
	s.start(w, httptest.NewRequest("GET", origin, nil))
	location, _ := url.Parse(w.Header().Get("Location"))
	q := location.Query()
	flow := w.Result().Cookies()[0]
	if !flow.Secure || !flow.HttpOnly || q.Get("state") != digest("state/"+flow.Value) || q.Get("code_challenge_method") != "S256" || !strings.Contains(q.Get("claims"), "c5") {
		t.Fatal("incomplete challenge")
	}
	for _, code := range []string{"valid", "bad", "aud", "nonce"} {
		p, err := s.verify(t.Context(), code, flow.Value)
		if code == "valid" {
			if err != nil || p.Role != publisher || time.Until(p.Expires) > 10*time.Minute {
				t.Fatal("valid exchange rejected", err)
			}
		} else if err == nil {
			t.Errorf("accepted %s", code)
		}
	}
}

func TestGates(t *testing.T) {
	s := Service{cfg: config(), https: func(r *http.Request) bool { return r.TLS != nil }}
	handler := s.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { t.Error("unexpected panel access") }))
	for _, tc := range []struct {
		method, url, from string
		status            int
	}{
		{"GET", origin + "/api/me", "", 401}, {"GET", origin + prefix + "access", "", 200},
		{"GET", "https://different.example" + prefix + "access", "", 403}, {"POST", origin + prefix + "logout", "https://different.example", 403},
		{"GET", "http://review.example" + prefix + "access", "", 403}, {"POST", origin + prefix + "callback", "", 303},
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
	dsn := os.Getenv("ARTEX_ASSURANCE_TEST_DSN")
	if dsn == "" {
		t.Skip("requires a disposable PostgreSQL database")
	}
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	run := func(statement string) {
		t.Helper()
		if _, err := db.Exec(statement); err != nil {
			t.Fatal(err)
		}
	}
	schema := fmt.Sprintf("assurance_test_%d", time.Now().UnixNano())
	run("CREATE SCHEMA " + schema)
	defer db.Exec("DROP SCHEMA " + schema + " CASCADE")
	run("SET search_path TO " + schema)
	migration, err := os.ReadFile("../../db/migrations/assurance_governance.sql")
	if err != nil {
		t.Fatal(err)
	}
	run(string(migration))
	migration, err = os.ReadFile("../../db/migrations/engagement_reports.sql")
	if err != nil {
		t.Fatal(err)
	}
	run(string(migration))
	run(`CREATE TABLE findings(id bigint PRIMARY KEY, severity text, verification_status text,evidence text,confidence_rationale text,counterevidence text,report text,
    evidence_version bigint,report_evidence_version bigint,status text);
 CREATE TABLE finding_traffic_bindings(id bigserial,finding_id bigint,snapshot_id text,role text,note text,position int);
 INSERT INTO findings SELECT i,'high','verified','private-data','private-data','','private-data',1,1,'pending' FROM generate_series(1,25) i;
 INSERT INTO finding_traffic_bindings(finding_id,snapshot_id,role,note,position) VALUES(25,'a','supporting','private-data',1);
 UPDATE findings SET severity='private-data',report_evidence_version=0 WHERE id=24;`)
	s := Service{db: db, cfg: config(), https: func(r *http.Request) bool { return true }}
	ctx := context.Background()
	if err = s.bind(ctx); err != nil {
		t.Fatal(err)
	}
	other := s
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
	request := func(p actor, method, path, body string, status int) string {
		t.Helper()
		r := httptest.NewRequest(method, origin+"/api/"+path, strings.NewReader(body))
		r.Header.Set("Origin", origin)
		w := httptest.NewRecorder()
		if p.Role != "" {
			p.Expires = time.Now().Add(time.Minute)
			if err := s.createSession(w, r, p); err != nil {
				t.Fatal(err)
			}
			r.AddCookie(w.Result().Cookies()[0])
		}
		w = httptest.NewRecorder()
		s.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(202) })).ServeHTTP(w, r)
		if w.Code != status || strings.Contains(w.Body.String(), "private-data") {
			t.Fatalf("unexpected response %d for %s (want %d)", w.Code, path, status)
		}
		return w.Body.String()
	}
	a := actor{Role: reviewer, Key: digest("a")}
	b := actor{Role: publisher, Key: digest("b")}
	e := actor{Role: executive, Key: digest("e")}
	adminActor := actor{Role: admin, Key: digest("admin")}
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
	if err = s.prune(ctx); err != nil {
		t.Fatal(err)
	}
	var retained int
	if err = db.QueryRow("SELECT count(*) FROM assurance_engagements").Scan(&retained); err != nil || retained != 0 {
		t.Fatal("expired engagement retained", err)
	}
	var count int
	if err = db.QueryRow("SELECT (SELECT count(*) FROM assurance_decisions)+(SELECT count(*) FROM assurance_events)+(SELECT count(*) FROM assurance_sessions)").Scan(&count); err != nil || count != 0 {
		t.Fatal("retention", err, count)
	}
	if get().Counts.Total != 25 {
		t.Fatal("source data affected")
	}
	request(a, "POST", "assurance/logout", "", 204)
	r := httptest.NewRequest("GET", origin+prefix+"summary", nil)
	a.Expires = time.Now().Add(time.Minute)
	w = httptest.NewRecorder()
	if err := s.createSession(w, r, a); err != nil {
		t.Fatal(err)
	}
	r.AddCookie(w.Result().Cookies()[0])
	if _, err := s.session(ctx, r); err != nil {
		t.Fatal(err)
	}
	run("UPDATE assurance_sessions SET expires_at=now()-interval '1 minute'")
	if _, err := s.session(ctx, r); err != errDenied {
		t.Fatal("expired session accepted")
	}
}
