package assurance

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

func sampleEngagement() engagement {
	return engagement{
		brief: brief{Name: "Example exercise", Objective: "Check review requirements", Scope: "Tabletop", Outcome: "met", Acknowledge: 10, Notify: 15,
			Events: []observation{{ID: 1, Time: "2025-05-01T08:00", Team: "control", Kind: "alert", Source: "Example A", Summary: "Exercise notification"}}},
		Authority: "internal-authority", Safety: "internal-safety", Assigned: "internal-role", Handover: "internal-note",
		Findings: []findingReview{{conclusion: conclusion{Title: "Exercise review", Statement: "Reviewed text", Impact: "Potential delay", Limits: "Synthetic exercise", Owner: "Duty lead", Due: "2026-06-01", Retest: "Check the timestamps", Evidence: []int{1}},
			Draft: "internal-ai", Attribution: "internal-model", Explanation: "internal-reason"}},
	}
}

func TestEngagementValidation(t *testing.T) {
	d := sampleEngagement()
	if !d.valid(true) {
		t.Fatal("complete record rejected")
	}
	for i, damage := range []func(*engagement){
		func(d *engagement) { d.Events[0].ID = -1 },
		func(d *engagement) { d.Events[0].Time = "2999-01-01T00:00" },
		func(d *engagement) { d.Events[0].Time = "2025-02-30T12:30" },
		func(d *engagement) { d.Events[0].Team = "other" },
		func(d *engagement) { d.Events = append(d.Events, d.Events[0]) },
		func(d *engagement) { e := d.Events[0]; e.ID = 2; d.Events = append(d.Events, e) },
		func(d *engagement) {
			d.Events = append(d.Events, observation{ID: 2, Time: "2025-05-01T07:59", Team: "soc", Kind: "ack", Source: "receipt", Summary: "timing"})
		},
		func(d *engagement) { d.Notify = 0 },
		func(d *engagement) { d.Name = "\u202ebidi" },
		func(d *engagement) { d.Findings[0].Evidence = []int{2} },
		func(d *engagement) { d.Findings[0].Evidence = []int{1, 1} },
		func(d *engagement) { d.Findings[0].Explanation = " " },
		func(d *engagement) { d.Findings[0].Attribution = "" },
		func(d *engagement) { d.Findings[0].Limits = "" },
		func(d *engagement) { d.Findings[0].Due = "bad" },
		func(d *engagement) { d.Findings[0].Owner = strings.Repeat("a", 121) },
		func(d *engagement) { d.Authority = "" },
		func(d *engagement) { d.Assigned = "" },
	} {
		bad := sampleEngagement()
		damage(&bad)
		if bad.valid(true) {
			t.Fatalf("invalid case %d accepted", i)
		}
	}
	raw, _ := json.Marshal(d.release(3, time.Now()))
	if strings.Contains(string(raw), "internal-") || !strings.Contains(string(raw), "Reviewed text") {
		t.Fatal("invalid client projection")
	}
}

func testEngagements(t *testing.T, request func(actor, string, string, string, int) string, run func(string), author, peer, exec, administrator actor) {
	const path = "assurance/engagements"
	for _, p := range []actor{exec, administrator, {Role: auditor, Key: digest("audit")}} {
		request(p, "GET", path, "", 403)
	}
	request(actor{}, "GET", path, "", 401)
	request(author, "POST", path, `{"action":"save","workspace":"other"}`, 400)
	request(author, "POST", path, `{"action":"save","data":{}}{}`, 400)
	request(author, "GET", path+"/42", "", 404)
	request(author, "GET", path+"?before=-2", "", 400)
	saved := sampleEngagement()
	var c engagementChange
	call := func(p actor, action string, status int) string {
		t.Helper()
		change := c
		change.Action = action
		if action == "save" {
			change.Data = &saved
		}
		if action == "return" {
			change.Reason = "wording"
		}
		body, _ := json.Marshal(change)
		out := request(p, "POST", path, string(body), status)
		if status == 200 && action != "export" {
			var view engagementView
			if json.Unmarshal([]byte(out), &view) != nil || view.ID <= 0 || view.Revision != c.Revision+1 {
				t.Fatal("bad version")
			}
			c.ID, c.Revision = view.ID, view.Revision
		}
		return out
	}
	call(peer, "save", 403)
	call(author, "save", 200)
	if !strings.Contains(request(author, "GET", path, "", 200), "Example exercise") {
		t.Fatal("list empty")
	}
	request(peer, "GET", path+"/1", "", 200)
	call(peer, "export", 403)
	call(author, "submit", 403)
	c.Attest = true
	call(author, "submit", 400)
	call(author, "accept", 403)
	call(peer, "accept", 200)
	call(peer, "accept", 403)
	call(author, "submit", 200)
	call(author, "save", 403)
	call(actor{Role: publisher, Key: author.Key}, "approve", 403)
	call(peer, "return", 200)
	saved.Handover, saved.Assigned = "", ""
	call(author, "save", 200)
	call(author, "submit", 200)
	c.Revision--
	call(peer, "approve", 409)
	c.Revision++
	c.Attest = false
	call(peer, "approve", 403)
	c.Attest = true
	run("ALTER TABLE assurance_events ADD CONSTRAINT test_release CHECK (outcome <> 'approve')")
	call(peer, "approve", 503)
	run("ALTER TABLE assurance_events DROP CONSTRAINT test_release")
	call(peer, "approve", 200)
	if strings.Contains(request(administrator, "GET", "assurance/audit", "", 200), "internal-") {
		t.Fatal("private fields reached the audit history")
	}
	call(author, "export", 403)
	call(actor{Role: publisher, Key: author.Key}, "export", 403)
	out := call(peer, "export", 200)
	if strings.Contains(out, "internal-") || !strings.Contains(out, "Reviewed text") {
		t.Fatal("release projection")
	}
	call(author, "reopen", 200)
	call(peer, "export", 403)
	// Upgrade a reopened legacy draft in the same row. A stale editor
	// cannot revert it to the old publish-everything format.
	saved = reviewedEngagement()
	view := call(author, "save", 200)
	if !strings.Contains(view, "internal-account") || !strings.Contains(view, `"version":2`) {
		t.Fatal("managed review lost private evidence or version")
	}
	saved = sampleEngagement()
	call(author, "save", 400)
	call(author, "submit", 200)
	call(peer, "approve", 200)
	out = call(peer, "export", 200)
	if strings.Contains(out, "internal-") || strings.Contains(out, `"authority"`) ||
		!strings.Contains(out, `"confirmation":"Confirmation A"`) || !strings.Contains(out, `"evidence":[5]`) {
		t.Fatal("invalid managed release")
	}
	call(author, "reopen", 200)
	call(peer, "export", 403)
	run("UPDATE assurance_engagements SET recorded_at=now()-interval '90 days'")
	request(peer, "GET", path+"/1", "", 404)
}
