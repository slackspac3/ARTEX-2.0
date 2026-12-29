package assurance

import (
	"slices"
	"time"
)

// The first format had no version field and published every record. Version
// two keeps observations internal until explicitly marked for publication.
const reviewedFormat = 2

type responseTrack struct {
	ID          int    `json:"id"`
	Name        string `json:"name"`
	Acknowledge int    `json:"acknowledge"`
	Notify      int    `json:"notify"`
}

type serviceObjective struct {
	ID        int    `json:"id"`
	Service   string `json:"service"`
	Owner     string `json:"owner"`
	Objective string `json:"objective"`
	Profile   string `json:"profile"`
	Basis     string `json:"basis"`
	Outcome   string `json:"outcome"`
	Layers    []int  `json:"layers"`
	Reason    string `json:"reason"`
	Evidence  []int  `json:"evidence"`
}

type operations struct {
	Process      string `json:"process"`
	Owner        string `json:"owner"`
	Authority    string `json:"authority"`
	Zone         string `json:"zone"`
	Continuity   string `json:"continuity"`
	Safety       string `json:"safety"`
	Confirmation string `json:"confirmation"`
}

type followup struct {
	Baseline string `json:"baseline"`
	Scope    string `json:"scope"`
	Status   string `json:"status"`
	Evidence []int  `json:"evidence"`
	Decision string `json:"decision"`
}

// Each record is either present and private, or present and publishable.
// A missing key is an invalid reference.
type evidenceIndex map[int]bool

func (records evidenceIndex) valid(ids []int, requirePublic bool) bool {
	if len(ids) > len(records) {
		return false
	}
	seen := make(map[int]bool, len(ids))
	for _, id := range ids {
		public, exists := records[id]
		if !exists || seen[id] {
			return false
		}
		seen[id] = true
		if public {
			requirePublic = false
		}
	}
	return !requirePublic
}

func (records evidenceIndex) publicOnly(ids []int) []int {
	out := make([]int, 0, len(ids))
	for _, id := range ids {
		if records[id] {
			out = append(out, id)
		}
	}
	return out
}

func (d brief) published(e observation) bool {
	return d.Version == 0 || (d.Version == reviewedFormat && e.Publish != nil && *e.Publish)
}

func (d brief) validateEvents(final bool) evidenceIndex {
	// Index milestones by track before comparing times. Input order carries
	// no timing information. Missing alerts stay unresolved, never inferred.
	times := make(map[int]map[string]time.Time, len(d.Responses))
	if d.Version == 0 {
		times[0] = map[string]time.Time{}
	}
	for _, r := range d.Responses {
		if r.ID < 1 || r.ID > 9999999 || times[r.ID] != nil || !bounded(120, r.Name) || (final && !filled(r.Name)) ||
			r.Acknowledge < 1 || r.Acknowledge > 1440 || r.Notify < 1 || r.Notify > 1440 {
			return nil
		}
		times[r.ID] = map[string]time.Time{}
	}
	records := make(evidenceIndex, len(d.Events))
	now := time.Now()
	for _, e := range d.Events {
		if d.Version == 0 && (e.Response != 0 || e.Publish != nil || e.Note != "" || e.Corroboration != "" || e.Custodian != "" || e.Uncertainty != 0) {
			return nil
		}
		at, err := time.Parse("2006-01-02T15:04", e.Time)
		_, duplicate := records[e.ID]
		if err != nil || at.Year() < 1 || at.After(now) || (d.Version == reviewedFormat && len(e.Time) != len("2006-01-02T15:04")) ||
			e.ID <= 0 || e.ID > 999999 || duplicate ||
			!slices.Contains([]string{"control", "red", "soc"}, e.Team) || !slices.Contains([]string{"observation", "alert", "ack", "notice", "closure"}, e.Kind) ||
			!bounded(120, e.Source, e.Custodian) || !bounded(1600, e.Summary, e.Note, e.Corroboration) || (final && !filled(e.Source, e.Summary)) ||
			e.Uncertainty < 0 || e.Uncertainty > 1440 {
			return nil
		}
		records[e.ID] = d.published(e)
		if e.Kind == "observation" && e.Response == 0 {
			continue
		}
		track := times[e.Response]
		if track == nil {
			return nil
		}
		if e.Kind != "observation" {
			if _, exists := track[e.Kind]; exists {
				return nil
			}
			track[e.Kind] = at
		}
	}
	for _, track := range times {
		if start, ok := track["alert"]; ok {
			for _, at := range track {
				if at.Before(start) {
					return nil
				}
			}
		}
	}
	return records
}

func (d brief) validateObjectives(final bool, records evidenceIndex) map[int]bool {
	ids := make(map[int]bool, len(d.Objectives))
	if d.Version == reviewedFormat && final && len(d.Objectives) == 0 {
		return nil
	}
	hasOT, observed := false, true
	for _, o := range d.Objectives {
		if o.ID < 1 || o.ID > 9999999 || ids[o.ID] || !bounded(120, o.Service, o.Owner) || !bounded(1600, o.Objective, o.Reason) ||
			!slices.Contains([]string{"infra", "cloud", "identity", "ot", "facilities", "app"}, o.Profile) ||
			!slices.Contains([]string{"observed", "simulated", "review"}, o.Basis) ||
			!slices.Contains([]string{"met", "gap", "unverified", "pending", "excluded"}, o.Outcome) ||
			o.Layers == nil || len(o.Layers) > 7 || o.Evidence == nil ||
			!records.valid(o.Evidence, final && (o.Outcome == "met" || o.Outcome == "gap")) {
			return nil
		}
		if final && (!filled(o.Service, o.Owner, o.Objective) || len(o.Layers) == 0 ||
			((o.Outcome == "excluded" || o.Outcome == "unverified") && !filled(o.Reason))) {
			return nil
		}
		ids[o.ID] = true
		var seen [8]bool
		for _, layer := range o.Layers {
			if layer < 1 || layer > 7 || seen[layer] {
				return nil
			}
			seen[layer] = true
		}
		if o.Profile == "ot" || o.Profile == "facilities" {
			hasOT = true
			observed = observed && o.Basis == "observed"
		}
	}
	if d.Operations == nil {
		if hasOT && final {
			return nil
		}
	} else if !hasOT || !d.Operations.valid(final, observed) {
		return nil
	}
	return ids
}

func (o operations) valid(final, observed bool) bool {
	if !bounded(120, o.Process, o.Owner, o.Zone, o.Authority, o.Confirmation) ||
		(final && !filled(o.Process, o.Owner, o.Authority)) {
		return false
	}
	for _, impact := range []string{o.Safety, o.Continuity} {
		switch impact {
		case "unknown", "excluded":
		case "unaffected", "affected":
			if final && (!observed || !filled(o.Confirmation)) {
				return false
			}
		default:
			return false
		}
	}
	return true
}

func (f followup) valid(final bool, records evidenceIndex, initial []int) bool {
	if !bounded(1600, f.Baseline, f.Decision) || (final && !filled(f.Baseline, f.Decision)) ||
		!slices.Contains([]string{"same", "narrower", "broader", "unknown"}, f.Scope) ||
		!slices.Contains([]string{"pending", "open", "closed"}, f.Status) ||
		f.Evidence == nil || !records.valid(f.Evidence, false) {
		return false
	}
	if !final || f.Status != "closed" {
		return true
	}
	if f.Scope != "same" {
		return false
	}
	for _, id := range f.Evidence {
		if records[id] && !slices.Contains(initial, id) {
			return true
		}
	}
	return false
}
