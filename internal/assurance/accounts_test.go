package assurance

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

// Disposable test data only. None of these strings are application defaults.
const (
	firstPassword   = "synthetic-credential-first"
	adminPassword   = "synthetic-credential-admin"
	reviewPassword  = "synthetic-credential-review"
	changedPassword = "synthetic-credential-rotated"
)

func accountTestStore(t *testing.T) (*sql.DB, func(string)) {
	t.Helper()
	dsn := os.Getenv("ARTEX_ASSURANCE_TEST_DSN")
	if dsn == "" {
		t.Skip("requires a disposable PostgreSQL database")
	}
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	// Keep all test statements, including the application's queries, on
	// the connection with this test's isolated schema search path.
	db.SetMaxOpenConns(1)
	run := func(statement string) {
		t.Helper()
		if _, err := db.Exec(statement); err != nil {
			t.Fatal(err)
		}
	}
	schema := fmt.Sprintf("assurance_test_%d", time.Now().UnixNano())
	run("CREATE SCHEMA " + schema)
	t.Cleanup(func() { run("DROP SCHEMA " + schema + " CASCADE") })
	run("SET search_path TO " + schema)
	for _, name := range []string{"assurance_governance.sql", "engagement_reports.sql", "assurance_accounts.sql"} {
		data, err := os.ReadFile(filepath.Join("..", "..", "db", "migrations", name))
		if err != nil {
			t.Fatal(err)
		}
		run(string(data))
	}
	return db, run
}

type accountTest struct {
	t       *testing.T
	service *Service
	handler http.Handler
	path    string
}

func openAccountTest(t *testing.T, db *sql.DB, standalone bool) *accountTest {
	t.Helper()
	c := config(t)
	bootstrap, err := json.Marshal(makeVerifier(c.Workspace, firstPassword))
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(c.BootstrapFile, bootstrap, 0600); err != nil {
		t.Fatal(err)
	}
	raw, err := json.Marshal(c)
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(t.TempDir(), "accounts.json")
	if err = os.WriteFile(path, raw, 0600); err != nil {
		t.Fatal(err)
	}
	local := func(*http.Request) bool { return false }
	if standalone {
		local = nil
	}
	s, err := Open(t.Context(), db, path, func(r *http.Request) bool { return r.TLS != nil }, local)
	if err != nil {
		t.Fatal(err)
	}
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(202) })
	return &accountTest{t: t, service: s, handler: s.Wrap(next), path: path}
}

func (h *accountTest) request(cookie *http.Cookie, method, path, body string, want int) *httptest.ResponseRecorder {
	h.t.Helper()
	req := httptest.NewRequest(method, origin+"/api/"+path, strings.NewReader(body))
	req.Header.Set("Origin", origin)
	if method == "POST" {
		req.Header.Set("Content-Type", "application/json")
	}
	if cookie != nil {
		req.AddCookie(cookie)
	}
	w := httptest.NewRecorder()
	h.handler.ServeHTTP(w, req)
	if w.Code != want {
		h.t.Fatalf("%s %s returned %d, want %d", method, path, w.Code, want)
	}
	if w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("Location") != "" {
		h.t.Fatal("account or review response allowed storage or redirection")
	}
	if strings.Contains(w.Body.String(), "private-data") || strings.Contains(w.Body.String(), "synthetic-credential-") {
		h.t.Fatal("response included private source or account content")
	}
	return w
}

func (h *accountTest) post(cookie *http.Cookie, action string, body map[string]string, want int) *httptest.ResponseRecorder {
	h.t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		h.t.Fatal(err)
	}
	w := h.request(cookie, "POST", "assurance/"+action, string(raw), want)
	if action == "login" && want != 204 {
		for _, c := range w.Result().Cookies() {
			if c.Value != "" {
				h.t.Fatal("denied login set a session")
			}
		}
	}
	return w
}

func (h *accountTest) login(user, password, next string) *http.Cookie {
	h.t.Helper()
	data := map[string]string{"username": user, "password": password}
	if next != "" {
		data["newPassword"] = next
	}
	w := h.post(nil, "login", data, 204)
	for _, c := range w.Result().Cookies() {
		if c.Name != cookieName {
			continue
		}
		if c.Value == "" || !c.Secure || !c.HttpOnly || c.Path != "/" || c.Domain != "" ||
			(c.SameSite != http.SameSiteStrictMode && c.SameSite != http.SameSiteLaxMode) {
			h.t.Fatal("unsafe session cookie")
		}
		return c
	}
	h.t.Fatal("successful login did not set a session")
	return nil
}

type testAccountView struct {
	ID         string `json:"id"`
	Username   string `json:"username"`
	Role       string `json:"role"`
	Enabled    bool   `json:"enabled"`
	MustChange bool   `json:"mustChange"`
	Locked     bool   `json:"locked"`
}

func (h *accountTest) find(cookie *http.Cookie, user string) testAccountView {
	h.t.Helper()
	w := h.request(cookie, "GET", "assurance/accounts", "", 200)
	var list []testAccountView
	dec := json.NewDecoder(w.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&list); err != nil {
		h.t.Fatal(err)
	}
	for _, row := range list {
		if row.Username == user {
			return row
		}
	}
	h.t.Fatal("missing created account")
	return testAccountView{}
}

func (h *accountTest) create(cookie *http.Cookie, username, role string) string {
	h.t.Helper()
	h.post(cookie, "accounts", map[string]string{"action": "create", "username": username, "password": firstPassword, "role": role}, 204)
	row := h.find(cookie, strings.ToLower(username))
	if row.ID == "" || !row.Enabled || !row.MustChange || row.Locked || row.Role != role {
		h.t.Fatal("incorrect new account state")
	}
	return row.ID
}

func (h *accountTest) change(cookie *http.Cookie, action, id, role, password string, want int) {
	h.t.Helper()
	body := map[string]string{"action": action, "id": id}
	if role != "" {
		body["role"] = role
	}
	if password != "" {
		body["password"] = password
	}
	h.post(cookie, "accounts", body, want)
}

func (h *accountTest) access(cookie *http.Cookie, username, role, id string) {
	h.t.Helper()
	var view struct {
		Managed, Authenticated    bool
		Username, Role, AccountID string
		Expires                   time.Time
	}
	w := h.request(cookie, "GET", "assurance/access", "", 200)
	if err := json.Unmarshal(w.Body.Bytes(), &view); err != nil {
		h.t.Fatal(err)
	}
	if !view.Managed || view.Authenticated != (username != "") || view.Username != username || view.Role != role || view.AccountID != id {
		h.t.Fatal("session identity mismatch")
	}
	if view.Authenticated && (time.Until(view.Expires) <= 0 || time.Until(view.Expires) > 30*time.Minute) {
		h.t.Fatal("invalid session lifetime")
	}
}

func TestAccountPasswordPolicy(t *testing.T) {
	for _, tc := range []struct {
		password string
		valid    bool
	}{
		{strings.Repeat("a", 14), false},
		{strings.Repeat("a", 15), true},
		{strings.Repeat("猫", 14), false},
		{strings.Repeat("猫", 15), true},
		{strings.Repeat("猫", 24), true},
		{strings.Repeat("猫", 25), false},
		{strings.Repeat(" ", 18), false},
		{"first line\nsecond line", false},
		{firstPassword + "\x00", false},
	} {
		if validPassword(tc.password) != tc.valid {
			t.Fatalf("unexpected password policy result at %d bytes", len(tc.password))
		}
	}
}

func TestAccountCapacity(t *testing.T) {
	// Reserve the available verification slots without running any hashes.
	// An additional sign-in must return a retryable error without hitting SQL.
	for i := 0; i < cap(passwordWorkers); i++ {
		select {
		case passwordWorkers <- struct{}{}:
			defer func() { <-passwordWorkers }()
		default:
			t.Fatal("previous request leaked a password worker")
		}
	}
	s := Service{cfg: config(t), https: func(*http.Request) bool { return true }}
	h := accountTest{t: t, handler: s.Wrap(http.NotFoundHandler())}
	w := h.post(nil, "login", map[string]string{"username": "admin", "password": firstPassword}, 429)
	if w.Header().Get("Retry-After") == "" {
		t.Fatal("missing sign-in retry interval")
	}
}

func TestAccountProvisioning(t *testing.T) {
	db, run := accountTestStore(t)
	ctx := t.Context()
	s := Service{db: db, cfg: config(t)}
	writeBootstrap := func(text string) {
		t.Helper()
		if err := os.WriteFile(s.cfg.BootstrapFile, []byte(text), 0600); err != nil {
			t.Fatal(err)
		}
	}
	writeBootstrap("short")
	if s.bind(ctx) == nil {
		t.Fatal("weak bootstrap accepted")
	}
	var n int
	if err := db.QueryRow("SELECT count(*) FROM assurance_workspace").Scan(&n); err != nil || n != 0 {
		t.Fatal("failed bootstrap enrolled a half-configured installation", err)
	}
	setup, err := json.Marshal(makeVerifier(s.space(), firstPassword))
	if err != nil {
		t.Fatal(err)
	}
	writeBootstrap(string(setup))
	run("INSERT INTO assurance_workspace(workspace,tenant,client,audience) VALUES ('team','external','other','old')")
	if s.bind(ctx) == nil {
		t.Fatal("existing identity switched implicitly")
	}
	if err := db.QueryRow("SELECT count(*) FROM assurance_accounts").Scan(&n); err != nil || n != 0 {
		t.Fatal("failed enrollment left an account", err)
	}
	run("UPDATE assurance_workspace SET tenant='local',client='enrolling',audience='v1'")
	if err := s.bind(ctx); err != nil {
		t.Fatal("explicit enrollment failed", err)
	}
	writeBootstrap("")
	if err := s.bind(ctx); err != nil {
		t.Fatal("enrolled service still requires a bootstrap secret", err)
	}
	if err := db.QueryRow("SELECT count(*) FROM assurance_accounts WHERE username='admin' AND role='Administrator' AND must_change").Scan(&n); err != nil || n != 1 {
		t.Fatal("incorrect bootstrap user", err)
	}
	if !s.ReportingReady(ctx) {
		t.Fatal("complete standalone schema not ready")
	}
	run("ALTER TABLE assurance_accounts RENAME TO offline_accounts")
	if s.ReportingReady(ctx) {
		t.Fatal("account table missing but service ready")
	}
	run("ALTER TABLE offline_accounts RENAME TO assurance_accounts")
	run("UPDATE assurance_accounts SET enabled=false")
	writeBootstrap(firstPassword)
	if s.bind(ctx) == nil {
		t.Fatal("bootstrap replaced a disabled administrator")
	}
}

func TestManualAccounts(t *testing.T) {
	db, run := accountTestStore(t)
	h := openAccountTest(t, db, true)
	h.access(nil, "", "", "")
	h.request(nil, "GET", "assurance/accounts", "", 401)
	h.post(nil, "login", map[string]string{"username": "nobody", "password": firstPassword}, 401)
	h.request(nil, "POST", "assurance/login", `{"username":"admin","role":"Administrator"}`, 400)
	h.request(nil, "POST", "assurance/login", "{}{}", 400)
	h.request(nil, "POST", "assurance/login", strings.Repeat(" ", 4097)+"{}", 400)
	h.post(nil, "accounts", map[string]string{"action": "create"}, 401)
	h.post(nil, "password", map[string]string{"password": firstPassword, "newPassword": adminPassword}, 401)
	h.post(nil, "login", map[string]string{"username": "admin", "password": firstPassword}, 428)
	h.post(nil, "login", map[string]string{"username": "admin", "password": firstPassword, "newPassword": "short"}, 400)
	h.post(nil, "login", map[string]string{"username": "admin", "password": firstPassword, "newPassword": firstPassword}, 400)
	root := h.login("admin", firstPassword, adminPassword)
	owner := h.find(root, "admin")
	if owner.MustChange || owner.Role != admin {
		t.Fatal("admin rotation did not finish")
	}
	h.access(root, "admin", admin, owner.ID)
	h.post(nil, "login", map[string]string{"username": "admin", "password": firstPassword}, 401)
	// The bootstrap file remains mounted after first use. A restart must
	// preserve the chosen password even when the file is empty.
	if err := os.WriteFile(h.service.cfg.BootstrapFile, nil, 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := Open(t.Context(), db, h.path, h.service.https, nil); err != nil {
		t.Fatal(err)
	}
	root = h.login("admin", adminPassword, "")
	h.access(root, "admin", admin, owner.ID)
	h.change(root, "disable", owner.ID, "", "", 403)
	h.change(root, "role", owner.ID, reviewer, "", 403)
	h.change(root, "reset", owner.ID, "", reviewPassword, 403)
	h.change(root, "revoke", owner.ID, "", "", 403)
	h.change(root, "disable", strings.Repeat("a", 64), "", "", 404)
	h.request(root, "POST", "assurance/accounts", `{"action":"delete"}`, 400)
	h.request(root, "POST", "assurance/accounts", `{"action":"create","unknown":true}`, 400)
	for _, name := range []string{"ab", "3invalid", "forbidden space", strings.Repeat("a", 65)} {
		h.post(root, "accounts", map[string]string{"action": "create", "username": name, "password": firstPassword, "role": reviewer}, 400)
	}
	for _, role := range []string{executive, auditor, "Unknown"} {
		h.post(root, "accounts", map[string]string{"action": "create", "username": "forbidden", "password": firstPassword, "role": role}, 400)
	}
	user := "review.user_1"
	id := h.create(root, strings.ToUpper(user), reviewer)
	h.post(root, "accounts", map[string]string{"action": "create", "username": user, "password": firstPassword, "role": reviewer}, 409)
	h.post(nil, "login", map[string]string{"username": user, "password": firstPassword}, 428)
	review := h.login(user, firstPassword, reviewPassword)
	h.access(review, user, reviewer, id)
	h.request(review, "GET", "assurance/accounts", "", 403)
	h.post(review, "accounts", map[string]string{"action": "create", "username": "other", "password": reviewPassword, "role": admin}, 403)
	h.change(review, "role", owner.ID, reviewer, "", 403)
	h.request(review, "GET", "assurance/engagements", "", 200)
	second := h.login(user, reviewPassword, "")
	h.post(review, "password", map[string]string{"password": "incorrect", "newPassword": changedPassword}, 401)
	h.post(review, "password", map[string]string{"password": reviewPassword, "newPassword": "short"}, 400)
	h.post(review, "password", map[string]string{"password": reviewPassword, "newPassword": changedPassword}, 204)
	h.access(review, "", "", "")
	h.access(second, "", "", "")
	h.post(nil, "login", map[string]string{"username": user, "password": reviewPassword}, 401)
	review = h.login(user, changedPassword, "")
	h.change(root, "role", id, publisher, "", 204)
	h.access(review, "", "", "")
	peer := h.login(user, changedPassword, "")
	h.access(peer, user, publisher, id)
	h.request(peer, "GET", "assurance/accounts", "", 403)
	h.change(root, "role", id, publisher, "", 409)
	h.change(root, "revoke", id, "", "", 204)
	h.access(peer, "", "", "")
	peer = h.login(user, changedPassword, "")
	h.change(root, "disable", id, "", "", 204)
	h.change(root, "disable", id, "", "", 409)
	h.access(peer, "", "", "")
	h.post(nil, "login", map[string]string{"username": user, "password": changedPassword}, 401)
	if h.find(root, user).Enabled {
		t.Fatal("disabled user still marked enabled")
	}
	h.change(root, "enable", id, "", "", 204)
	peer = h.login(user, changedPassword, "")
	h.change(root, "reset", id, "", firstPassword, 204)
	h.access(peer, "", "", "")
	h.post(nil, "login", map[string]string{"username": user, "password": changedPassword}, 401)
	h.post(nil, "login", map[string]string{"username": user, "password": firstPassword}, 428)
	h.access(h.login(user, firstPassword, reviewPassword), user, publisher, id)

	// Only synthetic fixtures in the isolated schema are used. Check
	// the fifth failure boundary and that a password reset lifts the pause.
	for failures := 1; failures <= 5; failures++ {
		h.post(nil, "login", map[string]string{"username": user, "password": "incorrect"}, 401)
		if h.find(root, user).Locked != (failures == 5) {
			t.Fatalf("incorrect pause state after failure %d", failures)
		}
	}
	h.post(nil, "login", map[string]string{"username": user, "password": reviewPassword}, 401)
	var paused bool
	if err := db.QueryRow(`SELECT locked_until BETWEEN now()+interval '14 minutes' AND now()+interval '15 minutes' FROM assurance_accounts WHERE id=$1`, id).Scan(&paused); err != nil || !paused {
		t.Fatal("unexpected pause expiry", err)
	}
	h.change(root, "reset", id, "", changedPassword, 204)
	if state := h.find(root, user); state.Locked || !state.MustChange {
		t.Fatal("administrator reset did not restore access")
	}
	peer = h.login(user, changedPassword, reviewPassword)
	h.access(peer, user, publisher, id)
	h.access(root, "admin", admin, owner.ID)
	// Simulate a failed audit sink. Account and session state must roll back.
	run("ALTER TABLE assurance_events ADD CONSTRAINT reject_account_update CHECK (false) NOT VALID")
	h.change(root, "disable", id, "", "", 503)
	run("ALTER TABLE assurance_events DROP CONSTRAINT reject_account_update")
	h.access(peer, user, publisher, id)
	if !h.find(root, user).Enabled {
		t.Fatal("account update survived an audit failure")
	}
	var leaked bool
	if err := db.QueryRow(`SELECT EXISTS (SELECT FROM assurance_events e WHERE row_to_json(e)::text LIKE '%synthetic-credential-%')`).Scan(&leaked); err != nil || leaked {
		t.Fatal("secret in audit history", err)
	}
}
