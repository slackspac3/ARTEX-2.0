package assurance

import (
	"database/sql"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
	"time"
)

func TestAssuranceProbeSeparation(t *testing.T) {
	// A closed handle always fails queries, without needing a live database.
	db, err := sql.Open("pgx", "")
	if err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	for _, cfg := range []Config{{}, config(t)} {
		s := Service{db: db, cfg: cfg, https: func(*http.Request) bool { return true }}
		h := s.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			t.Fatal("unexpected downstream dispatch during outage")
		}))
		for _, tc := range []struct {
			method, path string
			auth         bool
			code         int
			body         string
		}{
			{"GET", "/api/health", false, 200, `{"ok":true}`},
			{"HEAD", "/api/health", false, 200, ""},
			{"GET", "/api/ready", false, 503, `{"ready":false}`},
			{"GET", "/api/health", true, 503, `{"error":"The review service is unavailable."}`},
			{"GET", "/api/health/more", true, 503, `{"error":"The review service is unavailable."}`},
			{"POST", "/api/health", true, 503, `{"error":"The review service is unavailable."}`},
			{"GET", "/api/me", true, 503, `{"error":"The review service is unavailable."}`},
		} {
			r := httptest.NewRequest(tc.method, origin+tc.path, nil)
			r.Header.Set("Origin", origin)
			if tc.auth {
				r.Header.Set("Authorization", "Bearer synthetic")
				r.AddCookie(&http.Cookie{Name: cookieName, Value: strings.Repeat("x", 43)})
			}
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			if w.Code != tc.code || strings.TrimSpace(w.Body.String()) != tc.body || w.Header().Get("Cache-Control") != "no-store" {
				t.Fatalf("managed=%v %s %s status=%d body=%q", s.managed(), tc.method, tc.path, w.Code, w.Body)
			}
		}
	}
}

func TestManagedSignInBackoff(t *testing.T) {
	var guard signInGuard
	now := time.Unix(100, 0)
	ip := netip.MustParseAddr("192.0.2.5")
	for _, seconds := range []int{0, 0, 1, 2, 4, 8, 16, 32, 60, 60} {
		c, wait := guard.begin(ip, now)
		if c == nil || wait != 0 {
			t.Fatalf("verification refused after wait %s", wait)
		}
		guard.finish(c, rejectedPassword, now)
		if seconds > 0 {
			delay := time.Duration(seconds) * time.Second
			if next, wait := guard.begin(ip, now); next != nil || wait != delay {
				t.Fatalf("got delay %s, want %s", wait, delay)
			}
			if next, wait := guard.begin(ip, now.Add(delay/2)); next != nil || wait != delay/2 {
				t.Fatal("early retry extended or bypassed pause")
			}
			now = now.Add(delay)
		}
	}
	c, wait := guard.begin(ip, now)
	if c == nil || wait != 0 {
		t.Fatal("timed pause did not end")
	}
	guard.finish(c, verifiedPassword, now)
	if c.failures != 0 || !c.retry.IsZero() {
		t.Fatal("successful sign-in did not clear the streak")
	}
	for range 4 {
		now = now.Add(time.Minute)
		c, _ = guard.begin(ip, now)
		guard.finish(c, rejectedPassword, now)
	}
	c, _ = guard.begin(ip, now.Add(signInIdle))
	if c == nil || c.failures != 0 {
		t.Fatal("stale failures survived expiry")
	}
}

func TestManagedSignInAdmission(t *testing.T) {
	s := Service{cfg: config(t), https: func(*http.Request) bool { return true }}
	h := accountTest{t: t, handler: s.Wrap(http.NotFoundHandler())}
	r := httptest.NewRequest(http.MethodPost, origin+prefix+"login", nil)
	r.Header.Set("X-Forwarded-For", "192.0.2.37")
	ip := s.signInSource(r)
	if ip.String() != "192.0.2.1" {
		t.Fatal("direct client selected its own identity")
	}
	s.clientIP = func(*http.Request) string { return "::ffff:192.0.2.1" }
	if s.signInSource(r) != ip {
		t.Fatal("trusted resolver returned a different bucket for a mapped IP")
	}
	now := time.Now()
	c, _ := s.signIns.begin(ip, now)
	// No account database. A second check must stop before SQL or hashing.
	w := h.post(nil, "login", map[string]string{"username": "private-data", "password": firstPassword}, 429)
	if w.Header().Get("Retry-After") != "1" || len(passwordWorkers) != 0 || len(verificationWorkers) != 0 {
		t.Fatal("unexpected admission or worker usage")
	}
	s.signIns.finish(c, unchanged, now)
	for range signInBurst - 1 {
		c, _ = s.signIns.begin(ip, now)
		s.signIns.finish(c, verifiedPassword, now)
	}
	if c, wait := s.signIns.begin(ip, now); c != nil || wait != time.Second {
		t.Fatal("source exceeded burst")
	}
	if c, wait := s.signIns.begin(ip, now.Add(time.Second)); c == nil || wait != 0 {
		t.Fatal("source budget did not replenish")
	}
	// A full map keeps existing entries and shares a bounded overflow budget.
	for i := range maxSignInClients {
		addr := netip.AddrFrom4([4]byte{198, 51, byte(i >> 8), byte(i)})
		client, _ := s.signIns.begin(addr, now)
		if client == nil {
			t.Fatal("unexpected refusal of a new source")
		}
		s.signIns.finish(client, verifiedPassword, now)
	}
	if len(s.signIns.clients) != maxSignInClients || s.signIns.clients[ip] == nil {
		t.Fatal("client memory bound or active client was lost")
	}
}

func TestManagedSignInRecovery(t *testing.T) {
	db, _ := accountTestStore(t)
	h := openAccountTest(t, db, true)
	adminSession := h.login("admin", firstPassword, adminPassword)
	id := h.create(adminSession, "reviewer", reviewer)
	// Model an existing source streak without repeated password work.
	source := netip.MustParseAddr("192.0.2.1")
	for range 2 {
		c, _ := h.service.signIns.begin(source, time.Now())
		h.service.signIns.finish(c, rejectedPassword, time.Now())
	}
	h.post(nil, "login", map[string]string{"username": "reviewer", "password": "incorrect"}, 401)
	w := h.post(nil, "login", map[string]string{"username": "admin", "password": adminPassword}, 429)
	if w.Header().Get("Retry-After") == "" || h.find(adminSession, "reviewer").Locked {
		t.Fatal("retry delay missing or account locked")
	}
	// Model busy sign-in verification slots. An authenticated administrator
	// still has capacity for recovery, even from a throttled source.
	func() {
		for range cap(verificationWorkers) {
			verificationWorkers <- struct{}{}
			passwordWorkers <- struct{}{}
			defer func() { <-passwordWorkers; <-verificationWorkers }()
		}
		h.change(adminSession, "reset", id, "", changedPassword, 204)
	}()
	h.service.clientIP = func(*http.Request) string { return "192.0.2.2" }
	h.access(h.login("reviewer", changedPassword, reviewPassword), "reviewer", reviewer, id)
}
