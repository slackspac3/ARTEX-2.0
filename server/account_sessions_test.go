package server

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestAccountAccessBrowserHints(t *testing.T) {
	for hint, want := range map[string]string{"Chrome/1 Safari/2 Edg/2": "Edge", "Firefox/25": "Firefox", "FxiOS/1": "Firefox", "Safari/1": "Safari", "Chrome/1 Safari/2": "Chrome", "OPR/12": "Opera", "private-device-name": ""} {
		if got := browserFamily(hint); got != want {
			t.Errorf("got %q, want %q", got, want)
		}
	}
}

func TestAccountAccessAnonymousAndLegacy(t *testing.T) {
	s := &Server{jwtKey: []byte("0123456789abcdef0123456789abcdef")}
	h := s.Handler()
	for _, route := range []struct{ method, path string }{
		{"GET", "/api/me/sessions"},
		{"POST", "/api/me/sessions/revoke-others"},
		{"GET", "/api/me"},
		{"POST", "/api/auth/logout"},
	} {
		method, path := route.method, route.path
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(method, path, nil))
		if w.Code != 401 || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%s got %d %s", path, w.Code, w.Header())
		}
	}
	w := httptest.NewRecorder()
	s.accountSessions(w, withPrincipal(httptest.NewRequest("GET", "/api/me/sessions", nil), Principal{UserID: 1, Method: AuthLegacyToken}))
	if w.Code != 403 {
		t.Fatalf("legacy got %d", w.Code)
	}
}

func TestAccountAccessEndToEnd(t *testing.T) {
	s, login := sessionTestServer(t)
	h := s.Handler()
	token, other := login(), login()
	if !s.sessionOK(t.Context(), other) {
		t.Fatal("expected active second session")
	}
	call := func(method, body string, want int) string {
		t.Helper()
		path := "/api/me/sessions"
		if method == "POST" {
			path += "/revoke-others"
		}
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		r.Header.Set("Authorization", "Bearer "+token)
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Forwarded-Proto", "https")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != want || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%s status=%d %s", path, w.Code, w.Body.String())
		}
		return w.Body.String()
	}
	view := call("GET", "", 200)
	for _, secret := range []string{token, tokenJTI(t, s, token), tokenJTI(t, s, other), "session-test", "192.0.2.7", "password_hash", "user_agent", "client_ip"} {
		if strings.Contains(view, secret) {
			t.Fatal("unexpected private session data")
		}
	}
	var snapshot struct {
		Sessions []sessionView
		Total    int
		HTTPS    bool
	}
	if err := json.Unmarshal([]byte(view), &snapshot); err != nil || snapshot.Total < 2 || !snapshot.Sessions[0].Current || snapshot.HTTPS {
		t.Fatalf("snapshot failed: %v", err)
	}
	call("POST", `{}`, 400)
	call("POST", `{"password":"wrong"}`, 403)
	if !s.sessionOK(t.Context(), other) {
		t.Fatal("rejected verification revoked a session")
	}
	call("POST", `{"password":"correct-horse-1"}`, 200)
	if s.sessionOK(t.Context(), other) {
		t.Fatal("cached session remained usable")
	}
	view = call("GET", "", 200)
	if err := json.Unmarshal([]byte(view), &snapshot); err != nil || snapshot.Total != 1 || !snapshot.Sessions[0].Current {
		t.Fatal("unexpected sessions after sign out")
	}
	// A revocation on a different process must override the short middleware cache.
	if _, err := s.m.pg.RevokeSession(tokenJTI(t, s, token)); err != nil {
		t.Fatal(err)
	}
	call("GET", "", 401)
}

func TestAccountAccessRateLimited(t *testing.T) {
	s, login := sessionTestServer(t)
	token := login()
	r := httptest.NewRequest("POST", "/api/me/sessions/revoke-others", nil)
	r.Header.Set("Authorization", "Bearer "+token)
	s.pwdLimit = newLoginLimiter(time.Now)
	for range 100 {
		if s.passwordChangeWait(r) > 0 {
			break
		}
	}
	w := httptest.NewRecorder()
	s.Handler().ServeHTTP(w, r)
	if w.Code != 429 || w.Header().Get("Retry-After") == "" {
		t.Fatalf("status %d", w.Code)
	}
}
