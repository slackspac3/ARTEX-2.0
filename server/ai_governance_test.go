package server

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/Autumn-27/artex/db"
)

func TestAIGovernanceAccess(t *testing.T) {
	s, login := sessionTestServer(t)
	h := s.Handler()
	const path = "/api/llm/governance"
	call := func(method, query, bearer string, want int) string {
		t.Helper()
		w := httptest.NewRecorder()
		h.ServeHTTP(w, requestWithToken(method, path+query, bearer))
		if w.Code != want || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%s %s: status %d, want %d and no-store", method, query, w.Code, want)
		}
		return w.Body.String()
	}
	token := login()
	call("GET", "", "", 401)
	for _, q := range []string{"workspace=blue", "expire=1", "prices=300", "days=07", "days=365", "hours=48", "days=7&days=7", "hours=1&hours=6", "days=%ZZ", "hours=", "task_id=1"} {
		call("GET", "?"+q, token, 400)
	}
	for _, method := range []string{"POST", "PUT", "PATCH", "DELETE"} {
		call(method, "", token, 405)
	}
	const private = "private-governance-test"
	if err := s.m.pg.InsertLLMUsage(&db.LLMUsage{Model: private, ProfileName: private, InputTokens: 11, Status: "ok"}); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = s.m.pg.Exec("DELETE FROM llm_usage WHERE profile_name=$1", private) })
	for _, tc := range []struct {
		q           string
		days, hours int
	}{{"", 30, 24}, {"?hours=1&days=7", 7, 1}, {"?days=90&hours=6", 90, 6}} {
		body := call("GET", tc.q, token, 200)
		var g db.AIGovernance
		if err := json.Unmarshal([]byte(body), &g); err != nil {
			t.Fatal(err)
		}
		if g.Days != tc.days || g.Hours != tc.hours || g.Usage.Calls < 1 || g.Usage.InputTokens < 11 || g.SampledAt.IsZero() {
			t.Fatal("missing metrics or wrong window")
		}
		if strings.Contains(body, private) || strings.Contains(body, "session_key") || strings.Contains(body, "workspace") || strings.Contains(body, "task_id") {
			t.Fatal("private value in aggregate")
		}
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	w := httptest.NewRecorder()
	s.aiGovernance(w, requestWithToken("GET", path, token).WithContext(ctx))
	if w.Code != 503 || strings.Contains(w.Body.String(), "context canceled") {
		t.Fatal("must report a generic error")
	}
	if logoutStatus(s, token) != 204 {
		t.Fatal("logout failed")
	}
	call("GET", "", token, 401)
}
