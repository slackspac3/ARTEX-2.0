//go:build linux && panelbrowser

package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// TestPanelBrowser uses only an empty, disposable database. The CI runner has
// loopback networking only. Do not expose any task or tool routes to the browser.
func TestPanelBrowser(t *testing.T) {
	if os.Getenv("ARTEX_TEST_DISPOSABLE_PANEL") != "1" || os.Getenv("ARTEX_PG_DSN") == "" {
		t.Fatal("requires the isolated panel test runner")
	}
	ctx, cancel := context.WithTimeout(t.Context(), 3*time.Minute)
	defer cancel()
	dir, keys := t.TempDir(), t.TempDir()
	m, err := NewManager(dir, "")
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	s := New(ctx, m, t.TempDir(), dir, keys)
	defer stopTestServer(t, s, cancel)
	token := filepath.Join(keys, "setup.token")
	if f, err := os.Stat(token); err != nil || f.Mode().Perm()&0077 != 0 {
		t.Fatal("missing or exposed first-use token")
	}
	api := s.Handler()
	mux := http.NewServeMux()
	for _, route := range []string{
		"GET /api/auth/status", "POST /api/auth/init", "POST /api/auth/login",
		"POST /api/auth/logout", "POST /api/auth/change-password", "GET /api/me",
		"GET /api/me/sessions", "POST /api/me/sessions/revoke", "POST /api/me/sessions/revoke-others",
	} {
		mux.Handle(route, api)
	}
	mux.Handle("/api/", http.NotFoundHandler())
	mux.Handle("/", http.FileServer(http.Dir("/src/web/out")))
	ts := httptest.NewServer(mux)
	defer ts.Close()
	// Pass the private filename, never the code, to the browser driver.
	cmd := exec.CommandContext(ctx, "node", "/src/web/scripts/verify-panel-account.mjs", ts.URL, token)
	cmd.Stdout, cmd.Stderr = os.Stdout, os.Stderr
	if err := cmd.Run(); err != nil {
		t.Fatalf("panel browser check failed: %v", err)
	}
	if _, err := os.Stat(token); !os.IsNotExist(err) {
		t.Fatal("setup token was not retired")
	}
	user, err := m.pg.GetUserByUsername(artexUsername)
	if err != nil || user == nil || !strings.HasPrefix(user.PasswordHash, "$argon2id$") {
		t.Fatal("expected an Argon2id panel password record")
	}
}
