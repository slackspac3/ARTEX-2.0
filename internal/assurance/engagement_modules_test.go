package assurance

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"
	"time"
)

// Both responses overlap and the internal alert precedes the public one.
// Input order deliberately differs from chronological order.
func reviewedEngagement() engagement {
	d := sampleEngagement()
	d.Version = reviewedFormat
	d.Handover, d.Assigned = "", ""
	d.Responses = []responseTrack{
		{ID: 8, Name: "Facilities", Acknowledge: 10, Notify: 20},
		{ID: 3, Name: "internal-response", Acknowledge: 5, Notify: 30},
	}
	show, hide := true, false
	d.Events[0].Response = 8
	d.Events[0].Publish = &show
	d.Events[0].Note = "internal-note"
	d.Events[0].Custodian = "internal-custodian"
	d.Events[0].Corroboration = "internal-account"
	d.Events = append(d.Events,
		observation{ID: 2, Time: "2025-05-01T08:10", Team: "soc", Kind: "ack", Response: 8, Uncertainty: 1, Source: "Receipt", Summary: "Response acknowledged", Publish: &show},
		observation{ID: 3, Time: "2025-05-01T07:59", Team: "soc", Kind: "ack", Response: 3, Source: "internal-receipt", Summary: "internal-record", Publish: &hide},
		observation{ID: 4, Time: "2025-05-01T07:50", Team: "control", Kind: "alert", Response: 3, Source: "internal-original", Summary: "internal-alert"},
		observation{ID: 5, Time: "2025-05-01T09:00", Team: "red", Kind: "observation", Source: "Follow-up record", Summary: "Outcome confirmed", Publish: &show},
	)
	d.Objectives = []serviceObjective{
		{ID: 12, Profile: "facilities", Service: "Cooling", Owner: "Shift lead", Objective: "Confirm handover", Basis: "observed", Outcome: "gap", Layers: []int{1, 2, 3, 4, 5, 6, 7}, Evidence: []int{2, 4}},
		{ID: 19, Profile: "infra", Service: "Campus", Owner: "Service owner", Objective: "Notification receipt", Basis: "review", Outcome: "unverified", Reason: "Receipt unavailable", Layers: []int{3, 4}, Evidence: []int{3}},
	}
	d.Operations = &operations{
		Process: "Campus facility", Owner: "Duty officer", Authority: "internal-approver", Zone: "North",
		Continuity: "unaffected", Safety: "unknown", Confirmation: "Confirmation A",
	}
	f := &d.Findings[0]
	f.ObjectiveID = 12
	f.Evidence = []int{1, 3}
	f.Contrary = []int{4}
	f.Disposition = "revised"
	f.Followup = &followup{Baseline: "Prior report r3, handover within ten minutes", Scope: "same", Status: "closed", Evidence: []int{4, 5}, Decision: "Follow-up met the original criterion"}
	return d
}

func TestEngagementReviewValidation(t *testing.T) {
	d := reviewedEngagement()
	if !d.valid(true) || !d.valid(false) {
		t.Fatal("valid multi-response exercise rejected")
	}
	for _, tt := range []struct {
		name    string
		draftOK bool
		change  func(*engagement)
	}{
		{"future format", false, func(d *engagement) { d.Version = 3 }},
		{"duplicate track", false, func(d *engagement) { d.Responses[0].ID = 3 }},
		{"track name", true, func(d *engagement) { d.Responses[0].Name = "" }},
		{"target", false, func(d *engagement) { d.Responses[0].Notify = 1441 }},
		{"unassigned milestone", false, func(d *engagement) { d.Events[0].Response = 0 }},
		{"unknown track", false, func(d *engagement) { d.Events[4].Response = 222 }},
		{"duplicate milestone", false, func(d *engagement) { d.Events[0].Response = 3 }},
		{"before own alert", false, func(d *engagement) { d.Events[1].Time = "2025-05-01T07:59" }},
		{"uncertainty", false, func(d *engagement) { d.Events[1].Uncertainty = -1 }},
		{"custodian", false, func(d *engagement) { d.Events[1].Custodian = strings.Repeat("x", 121) }},
		{"duplicate objective", false, func(d *engagement) { d.Objectives[0].ID = 19 }},
		{"unknown profile", false, func(d *engagement) { d.Objectives[0].Profile = "other" }},
		{"missing layers", true, func(d *engagement) { d.Objectives[0].Layers = []int{} }},
		{"duplicate layers", false, func(d *engagement) { d.Objectives[0].Layers = []int{1, 1} }},
		{"invalid layer", false, func(d *engagement) { d.Objectives[0].Layers = []int{8} }},
		{"objective owner", true, func(d *engagement) { d.Objectives[0].Owner = "" }},
		{"unverified reason", true, func(d *engagement) { d.Objectives[1].Reason = "" }},
		{"excluded reason", true, func(d *engagement) { d.Objectives[1].Reason = ""; d.Objectives[1].Outcome = "excluded" }},
		{"private objective", true, func(d *engagement) { d.Objectives[0].Evidence = []int{4} }},
		{"objective duplicate evidence", false, func(d *engagement) { d.Objectives[0].Evidence = []int{1, 1} }},
		{"missing operations", true, func(d *engagement) { d.Operations = nil }},
		{"orphan operations", false, func(d *engagement) { d.Objectives[0].Profile = "infra" }},
		{"unknown impact", false, func(d *engagement) { d.Operations.Safety = "safe" }},
		{"missing confirmation", true, func(d *engagement) { d.Operations.Confirmation = "" }},
		{"missing stop authority", true, func(d *engagement) { d.Operations.Authority = "" }},
		{"mixed OT basis", true, func(d *engagement) { d.Objectives[1].Profile = "ot" }},
		{"simulated safety claim", true, func(d *engagement) {
			d.Objectives[0].Basis = "simulated"
			d.Operations.Safety = "affected"
			d.Operations.Continuity = "unknown"
		}},
		{"missing finding objective", true, func(d *engagement) { d.Findings[0].ObjectiveID = 0 }},
		{"stale objective", false, func(d *engagement) { d.Findings[0].ObjectiveID = 88 }},
		{"private finding", true, func(d *engagement) { d.Findings[0].Evidence = []int{3} }},
		{"contrary unknown", false, func(d *engagement) { d.Findings[0].Contrary = []int{12} }},
		{"conflicting roles", false, func(d *engagement) { d.Findings[0].Contrary = []int{1} }},
		{"pending AI", true, func(d *engagement) { d.Findings[0].Disposition = "pending" }},
		{"missing AI decision", true, func(d *engagement) { d.Findings[0].Disposition = "" }},
		{"bad disposition", false, func(d *engagement) { d.Findings[0].Disposition = "auto" }},
		{"missing baseline", true, func(d *engagement) { d.Findings[0].Followup.Baseline = "" }},
		{"missing decision", true, func(d *engagement) { d.Findings[0].Followup.Decision = "" }},
		{"unknown followup record", false, func(d *engagement) { d.Findings[0].Followup.Evidence = []int{111} }},
		{"noncomparable closure", true, func(d *engagement) { d.Findings[0].Followup.Scope = "narrower" }},
		{"no new public evidence", true, func(d *engagement) { d.Findings[0].Followup.Evidence = []int{1, 4} }},
	} {
		t.Run(tt.name, func(t *testing.T) {
			bad := reviewedEngagement()
			tt.change(&bad)
			if bad.valid(true) || bad.valid(false) != tt.draftOK {
				t.Fatal("incorrect draft or submission decision")
			}
		})
	}

	// A tabletop may leave physical outcomes unresolved. Missing alerts
	// must remain possible without borrowing timestamps from another track.
	d.Objectives[0].Basis = "simulated"
	d.Operations.Safety, d.Operations.Continuity, d.Operations.Confirmation = "unknown", "excluded", ""
	d.Events[0].Kind = "observation"
	d.Findings[0].Followup.Scope, d.Findings[0].Followup.Status = "narrower", "pending"
	d.Findings[0].Draft, d.Findings[0].Attribution, d.Findings[0].Explanation, d.Findings[0].Disposition = "", "", "", ""
	if !d.valid(true) {
		t.Fatal("unresolved exercise rejected")
	}
}

func TestEngagementRelease(t *testing.T) {
	d := reviewedEngagement()
	original, _ := json.Marshal(d)
	released := d.release(12, time.Now())
	b, err := json.Marshal(released)
	if err != nil {
		t.Fatal(err)
	}
	for _, needle := range []string{"internal-", `"publish"`, `"custodian"`, `"note"`, `"authority"`, `"corroboration"`, `"contrary"`, `"draft"`, `"attribution"`, `"explanation"`, `"disposition"`} {
		if strings.Contains(string(b), needle) {
			t.Fatalf("unexpected release field %s", needle)
		}
	}
	if len(released.Responses) != 1 || released.Responses[0].ID != 8 || len(released.Events) != 3 || released.Events[1].Uncertainty != 1 ||
		!slices.Equal(released.Objectives[0].Evidence, []int{2}) || released.Objectives[1].Evidence == nil || len(released.Objectives[1].Evidence) != 0 ||
		!slices.Equal(released.Findings[0].Evidence, []int{1}) || !slices.Equal(released.Findings[0].Followup.Evidence, []int{5}) ||
		released.Operations.Confirmation != "Confirmation A" {
		t.Fatal("incorrect public projection")
	}
	after, _ := json.Marshal(d)
	if string(after) != string(original) {
		t.Fatal("projection changed the approved record")
	}
	for i := range d.Events {
		d.Events[i].Kind = "observation"
		d.Events[i].Response = 0
	}
	d.Responses = []responseTrack{}
	b, _ = json.Marshal(d.release(12, time.Now()))
	if !d.valid(true) || !strings.Contains(string(b), `"responses":[]`) {
		t.Fatal("empty track list did not round-trip")
	}
}

func TestEngagementFormatBoundary(t *testing.T) {
	old := sampleEngagement()
	b, _ := json.Marshal(old.release(1, time.Now()))
	for _, key := range []string{"version", "responses", "objectives", "operations", "objectiveId", "followup", "publish", "uncertainty"} {
		if strings.Contains(string(b), `"`+key+`"`) {
			t.Fatalf("unexpected legacy field %s", key)
		}
	}
	no := false
	old.Events[0].Publish = &no
	if old.valid(false) {
		t.Fatal("legacy record accepted publication metadata")
	}
	v := engagementView{engagementHeader: engagementHeader{Stage: "draft"}, Data: sampleEngagement()}
	next := reviewedEngagement()
	user := actor{Role: reviewer}
	if err := v.transition(user, engagementChange{Action: "save", Data: &next}); err != nil {
		t.Fatal("upgrade failed", err)
	}
	old = sampleEngagement()
	if err := v.transition(user, engagementChange{Action: "save", Data: &old}); err != errInvalid {
		t.Fatal("downgrade accepted", err)
	}
}
