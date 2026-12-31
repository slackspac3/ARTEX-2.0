package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestReportingRoutes(t *testing.T) {
	ready := true
	for _, preview := range []bool{true, false} {
		var service http.Handler = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(202) })
		if preview {
			service = nil
		}
		app := routes(service, func(context.Context) bool { return ready })
		for _, path := range []string{
			"/api/assurance/access", "/api/assurance/engagements", "/api/assurance/engagements/1/approvals",
			"/api/assurance/engagements/1/approvals/3", "/api/assurance/summary", "/api/assurance/audit",
			"/api/assurance/decisions", "/api/auth/login", "/api/tasks", "/assurance_governance.sql",
			"/engagement_approvals.sql", "/ready",
		} {
			w := httptest.NewRecorder()
			app.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
			want := 404
			if path == "/ready" {
				want = 204
			}
			if path == "/api/assurance/access" || strings.HasPrefix(path, "/api/assurance/engagements") {
				if !preview {
					want = 202
				} else if path == "/api/assurance/access" {
					want = 200
				}
			}
			if w.Code != want || w.Header().Get("Cache-Control") != "no-store" || (!preview && strings.Contains(w.Body.String(), "Local")) {
				t.Errorf("%s: got %d, want %d", path, w.Code, want)
			}
		}
	}
}
