package assurance

import "time"

// The Publisher's JSON and printed report share this allowlist. Do not
// serialize the editor's observation, operations or findingReview directly.
type clientReport struct {
	Name        string              `json:"name"`
	Objective   string              `json:"objective"`
	Scope       string              `json:"scope"`
	Outcome     string              `json:"outcome"`
	Acknowledge int                 `json:"acknowledge"`
	Notify      int                 `json:"notify"`
	Events      []publicObservation `json:"events"`
	Findings    []conclusion        `json:"findings"`
	Revision    int                 `json:"revision"`
	Approved    time.Time           `json:"approved"`
	Version     int                 `json:"version,omitempty"`
	Responses   []responseTrack     `json:"responses,omitzero"`
	Objectives  []serviceObjective  `json:"objectives,omitzero"`
	Operations  *publicOperations   `json:"operations,omitempty"`
}

type publicObservation struct {
	ID          int    `json:"id"`
	Time        string `json:"time"`
	Team        string `json:"team"`
	Kind        string `json:"kind"`
	Source      string `json:"source"`
	Summary     string `json:"summary"`
	Response    int    `json:"response,omitempty"`
	Uncertainty int    `json:"uncertainty,omitempty"`
}

type publicOperations struct {
	Process      string `json:"process"`
	Owner        string `json:"owner"`
	Zone         string `json:"zone"`
	Continuity   string `json:"continuity"`
	Safety       string `json:"safety"`
	Confirmation string `json:"confirmation"`
}

func (d engagement) release(rev int, at time.Time) clientReport {
	out := clientReport{
		Name: d.Name, Objective: d.Objective, Scope: d.Scope, Outcome: d.Outcome,
		Acknowledge: d.Acknowledge, Notify: d.Notify, Revision: rev, Approved: at, Version: d.Version,
		Events: []publicObservation{}, Findings: []conclusion{},
	}
	public := evidenceIndex{}
	tracks := map[int]bool{}
	for _, e := range d.Events {
		if !d.published(e) {
			continue
		}
		out.Events = append(out.Events, publicObservation{
			ID: e.ID, Time: e.Time, Team: e.Team, Kind: e.Kind, Source: e.Source,
			Summary: e.Summary, Response: e.Response, Uncertainty: e.Uncertainty,
		})
		public[e.ID] = true
		tracks[e.Response] = true
	}

	if d.Version == reviewedFormat {
		out.Responses = []responseTrack{}
		out.Objectives = []serviceObjective{}
		for _, r := range d.Responses {
			if tracks[r.ID] {
				out.Responses = append(out.Responses, r)
			}
		}
		for _, o := range d.Objectives {
			o.Evidence = public.publicOnly(o.Evidence)
			out.Objectives = append(out.Objectives, o)
		}
		if o := d.Operations; o != nil {
			out.Operations = &publicOperations{
				Process: o.Process, Owner: o.Owner, Zone: o.Zone,
				Continuity: o.Continuity, Safety: o.Safety, Confirmation: o.Confirmation,
			}
		}
	}
	for _, f := range d.Findings {
		released := f.conclusion
		released.Evidence = public.publicOnly(f.Evidence)
		if f.Followup != nil {
			retest := *f.Followup
			retest.Evidence = public.publicOnly(retest.Evidence)
			released.Followup = &retest
		}
		out.Findings = append(out.Findings, released)
	}
	return out
}
