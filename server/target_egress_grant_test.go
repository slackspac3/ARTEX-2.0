package server

import (
	"fmt"
	"strconv"
	"strings"
	"testing"

	"github.com/Autumn-27/artex/db"
)

// A pending service decision and the task's permission set are separate.
// Exercise real authentication and database state, with no outbound traffic.
func TestServiceApprovalCannotGrantHost(t *testing.T) {
	g := newGateServer(t)
	on := true
	task := g.newTask(t, db.TaskCreateOptions{TargetGate: &on})
	scope := taskRef(t, task)
	taskID, _ := strconv.ParseInt(task.ID, 10, 64)
	a := openTargetRow(t, g.m.pg, scope, "first.example.test", "192.0.2.1")
	b := openTargetRow(t, g.m.pg, scope, "second.example.test", "192.0.2.2")
	path := fmt.Sprintf("/api/intercept/pending/%d/decide", a)
	for _, tt := range []struct {
		path, body string
		want       int
	}{
		{path, `{"decision":"allowed","allow_egress":true}`, 422},
		{path, `{"decision":"allowed","allow_egress":true,"host":"other.test"}`, 400},
		{path, `{"decision":"allowed","port":443}`, 400},
		{"/api/intercept/pending/batch-decide", fmt.Sprintf(`{"ids":[%d,%d],"decision":"allowed","allow_egress":true}`, a, b), 422},
	} {
		if code, _ := g.do(t, "POST", tt.path, tt.body); code != tt.want {
			t.Fatalf("status=%d want %d", code, tt.want)
		}
		for _, id := range []int64{a, b} {
			req, err := g.m.pg.GetInterceptPending(id)
			if err != nil || req == nil || req.Status != "pending" {
				t.Fatalf("decision changed after rejection: %v", err)
			}
		}
	}
	for _, body := range []string{
		`{"kind":"ip","value":"192.0.2.1","port":443}`,
		`{"kind":"subdomain","value":"first.example.test:443"}`,
		`{"kind":"ip","value":"192.0.2.1:443","Value":"192.0.2.1"}`,
		`{"kind":"subdomain","value":"first.example.test"}{"service":"HTTPS"}`,
	} {
		if code, _ := g.do(t, "POST", "/api/tasks/"+task.ID+"/scope", body); code != 400 {
			t.Fatalf("scope status=%d", code)
		}
	}
	if grants, err := g.m.pg.TaskEgressGrants(taskID); err != nil || len(grants) != 0 {
		t.Fatalf("unexpected host permissions: %v %v", grants, err)
	}
	// A denial is safe even when an old UI still sends the retired flag.
	code, body := g.do(t, "POST", "/api/intercept/pending/batch-decide", fmt.Sprintf(`{"ids":[%d,%d],"decision":"denied","allow_egress":true}`, a, b))
	if code != 200 || body["decided"] != float64(2) {
		t.Fatalf("batch denial failed: %v %v", code, body)
	}
}

func TestScopeRequestRejectsUnknownRestrictions(t *testing.T) {
	for _, s := range []string{
		`{"scope":[{"kind":"domain","value":"a.example","protocol":"tls"}]}`,
		`{"scope":[{"kind":"domain","value":"a.example","port":443}]}`,
		`{"scope":["a.example"],"service":"tls"}`,
		`{"scope":["a.example:443"],"Scope":["a.example"]}`,
		`{"scope":[{"value":"a.example:443","v\u0061lue":"a.example"}]}`,
		`{"scope":["a.example"]}{"port":443}`,
	} {
		var v struct {
			Scope companyScopeInputs `json:"scope"`
		}
		if err := decodePermissionJSON(strings.NewReader(s), &v); err == nil {
			t.Fatalf("accepted %s", s)
		}
	}
}

func TestTargetApprovalWithoutFlagLeavesEgressEmpty(t *testing.T) {
	g := newGateServer(t)
	on := true
	task := g.newTask(t, db.TaskCreateOptions{TargetGate: &on})
	scope := taskRef(t, task)
	id := openTargetRow(t, g.m.pg, scope, "app.example.com", "203.0.113.7")

	code, body := g.do(t, "POST", fmt.Sprintf("/api/intercept/pending/%d/decide", id), `{"decision":"allowed"}`)
	if code != 200 {
		t.Fatalf("decide: %d %v", code, body)
	}
	if _, ok := body["egress_granted"]; ok {
		t.Fatalf("plain approval returned egress_granted: %v", body["egress_granted"])
	}
	info := taskSandboxRunInfo(g.m.pg, t.TempDir(), task.ID)
	if len(info.ScopeDomains) != 0 || len(info.ScopeCIDRs) != 0 {
		t.Fatalf("runner scope = domains %v cidrs %v, want empty", info.ScopeDomains, info.ScopeCIDRs)
	}
}

func TestTargetApprovalDenyDoesNotGrantEgress(t *testing.T) {
	g := newGateServer(t)
	on := true
	task := g.newTask(t, db.TaskCreateOptions{TargetGate: &on})
	scope := taskRef(t, task)
	id := openTargetRow(t, g.m.pg, scope, "app.example.com", "203.0.113.7")

	code, body := g.do(t, "POST", fmt.Sprintf("/api/intercept/pending/%d/decide", id),
		`{"decision":"denied","allow_egress":true}`)
	if code != 200 {
		t.Fatalf("decide: %d %v", code, body)
	}
	if _, ok := body["egress_granted"]; ok {
		t.Fatalf("denial returned egress_granted: %v", body["egress_granted"])
	}
	info := taskSandboxRunInfo(g.m.pg, t.TempDir(), task.ID)
	if len(info.ScopeDomains) != 0 || len(info.ScopeCIDRs) != 0 {
		t.Fatalf("runner scope = domains %v cidrs %v, want empty", info.ScopeDomains, info.ScopeCIDRs)
	}
}
