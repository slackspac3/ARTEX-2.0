package db

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/Autumn-27/artex/sidequestion"
)

func TestAIGovernanceWorkspaceAndRetention(t *testing.T) {
	d, err := Open(scratchDSN(t, "governance_preview"))
	if err != nil {
		t.Fatal(err)
	}
	defer d.Close()
	ctx := t.Context()
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := d.ExecContext(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	session := func(space string) sidequestion.Snapshot {
		t.Helper()
		c, err := d.CreateConversation("fixture", "private-caption", nil)
		if err != nil {
			t.Fatal(err)
		}
		s := sidequestion.Snapshot{Parent: sidequestion.Parent{ConversationID: c.ID}, RunID: 1, Version: 1, CapturedAt: time.Now().UTC(), Model: sidequestion.Model{Model: "private-name"}}
		if err = d.SaveSideSnapshotInWorkspace(ctx, s, space); err != nil {
			t.Fatal(err)
		}
		return s
	}
	read := func(space string, days, hours int) *AIGovernance {
		t.Helper()
		g, err := d.AIGovernancePreview(ctx, days, hours, space)
		if err != nil {
			t.Fatal(err)
		}
		if g.SampledAt.IsZero() || g.Days != days || g.Hours != hours {
			t.Fatal("missing window information")
		}
		b, err := json.Marshal(g)
		if err != nil {
			t.Fatal(err)
		}
		for _, secret := range []string{"private-", "session_key", "profile_name", "task_id", "workspace", "blue", "green"} {
			if strings.Contains(string(b), secret) {
				t.Fatalf("private result property %q", secret)
			}
		}
		return g
	}
	deny := func(space string) {
		t.Helper()
		if g, err := d.AIGovernancePreview(ctx, 30, 24, space); err == nil || g != nil {
			t.Fatal("accepted wrong or incomplete workspace")
		}
	}
	if g := read("", 30, 24); g.Usage != (ResourcePreview{}) || g.Retention != (RetentionPreview{}) {
		t.Fatal("new store must be empty")
	}
	legacy := session("")
	// Restored and pre-upgrade sessions have content but no provenance.
	exec("DELETE FROM side_question_activity WHERE session_key=$1", legacy.Parent.Key())
	local := session("")
	exec(`INSERT INTO llm_usage(model,task_id,profile_name,timing_workspace,input_tokens,output_tokens,status,ts,latency_ms,ttft_ms,cache_read,cache_write) VALUES
('private-A','42','private-p','blue',30,5,'ok',now(),100,0,8,2),
('private-B','42','private-p','blue',15,7,'error',now(),0,NULL,0,1),
('private-A','42','private-p','blue',2,3,'ok',now()-interval '2 hours',NULL,-1,0,0),
('private-A','42','private-p','blue',999,999,'ok',now()-interval '2 days',15,10,0,0),
('private-A','42','private-p','blue',999,999,'ok',now()+interval '1 day',15,10,0,0),
('private-A','42','private-p','green',700,700,'ok',now(),15,10,0,0),
('private-A','42','private-p',NULL,600,600,'ok',now(),15,10,0,0)`)
	if g := read("", 30, 24); g.Retention.Sessions != 1 || g.Usage.InputTokens != 600 {
		t.Fatal("local scope mismatch")
	}
	deny("blue")
	exec(`INSERT INTO assurance_workspace(workspace,tenant,client,audience) VALUES ('blue','local','password','v1')`)
	deny("")
	deny("green")
	for _, s := range []sidequestion.Snapshot{legacy, local, session("green")} {
		s.Version++
		if err := d.SaveSideSnapshotInWorkspace(ctx, s, "blue"); err != nil {
			t.Fatal(err)
		}
		if _, _, err := d.StartSideRequest(ctx, s, "private-client", "private-old-question"); err != nil {
			t.Fatal(err)
		}
	}
	mixed := session("blue")
	mixed.Version++
	if err := d.SaveSideSnapshotInWorkspace(ctx, mixed, "green"); err != nil {
		t.Fatal(err)
	}
	mixed.Version++
	if err := d.SaveSideSnapshotInWorkspace(ctx, mixed, "blue"); err != nil {
		t.Fatal(err)
	}
	if got := read("blue", 7, 1).Retention; got != (RetentionPreview{}) {
		t.Fatalf("adopted mixed, stale or legacy history %+v", got)
	}
	age := func(s sidequestion.Snapshot, days int) {
		exec("UPDATE side_question_activity SET last_write_at=now()-make_interval(days => $2) WHERE session_key=$1", s.Parent.Key(), days)
	}
	for _, days := range []int{6, 7, 30, 90, -1} {
		age(session("blue"), days)
	}
	running := session("blue")
	req, created, err := d.StartSideRequest(ctx, running, "private-client", "private-question")
	if err != nil || !created {
		t.Fatal("could not create request", err)
	}
	age(running, 120)
	g := read("blue", 30, 1)
	r := g.Retention
	if r.Sessions != 6 || r.Requests != 1 || r.Running != 1 || r.UnknownAge != 1 || r.Under7Days != 1 ||
		r.From7Days != 1 || r.From30Days != 1 || r.From90Days != 2 || r.ReviewCount != 2 || r.StoredBytes <= 0 {
		t.Fatalf("age bands %+v", r)
	}
	u := g.Usage
	if u.Calls != 2 || u.Errors != 1 || u.Models != 2 || u.InputTokens != 45 || u.OutputTokens != 12 || u.CacheRead != 8 || u.CacheWrite != 3 ||
		u.LatencySamples != 2 || u.AverageLatencyMs == nil || *u.AverageLatencyMs != 50 || u.TTFTSamples != 1 || u.AverageTTFTMs == nil || *u.AverageTTFTMs != 0 {
		t.Fatalf("usage %+v", u)
	}
	if g := read("blue", 7, 6); g.Retention.ReviewCount != 3 || g.Usage.Calls != 3 || g.Usage.InputTokens != 47 || g.Usage.TTFTSamples != 1 || g.Usage.LatencySamples != 2 {
		t.Fatalf("6h window %+v", g)
	}
	if g := read("blue", 90, 24); g.Retention.ReviewCount != 1 || g.Usage.Calls != 3 {
		t.Fatalf("90-day window %+v", g)
	}
	// Preview requests above cannot touch the timestamp or run cleanup.
	if got := read("blue", 30, 1).Retention; got != r {
		t.Fatal("reading changed stored activity")
	}
	req.Sequence, req.Status, req.Answer = 1, "completed", "private-answer"
	if ok, err := d.UpdateSideRequest(ctx, *req); err != nil || !ok {
		t.Fatal("completion failed", err)
	}
	if got := read("blue", 30, 1).Retention; got.Under7Days != 2 || got.Running != 0 || got.ReviewCount != 2 {
		t.Fatalf("completion activity %+v", got)
	}
	age(running, 120)
	if err := d.ClearSideHistory(ctx, running.Parent.Key()); err != nil {
		t.Fatal(err)
	}
	if got := read("blue", 30, 1).Retention; got.Under7Days != 2 || got.Requests != 0 || got.ReviewCount != 2 {
		t.Fatalf("cleared activity %+v", got)
	}
	if err := d.DeleteConversation(running.Parent.ConversationID); err != nil {
		t.Fatal(err)
	}
	if got := read("blue", 30, 1).Retention; got.Sessions != 5 {
		t.Fatal("orphan metadata retained")
	}
	exec("UPDATE assurance_workspace SET client='enrolling'")
	deny("blue")
	deny("")
	exec("UPDATE assurance_workspace SET workspace='green',client='password'")
	if g := read("green", 7, 24); g.Retention.Sessions != 0 || g.Usage.InputTokens != 700 {
		t.Fatal("crossed managed workspace")
	}
}
