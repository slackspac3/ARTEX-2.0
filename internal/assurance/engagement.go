package assurance

import (
	"errors"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// A report is a retrospective, independently authored record. No data is
// read from execution, source-finding, traffic, chat or model tables.
type observation struct {
	ID      int    `json:"id"`
	Time    string `json:"time"`
	Team    string `json:"team"`
	Kind    string `json:"kind"`
	Source  string `json:"source"`
	Summary string `json:"summary"`
}

type conclusion struct {
	Title     string `json:"title"`
	Statement string `json:"statement"`
	Impact    string `json:"impact"`
	Limits    string `json:"limits"`
	Owner     string `json:"owner"`
	Due       string `json:"due"`
	Retest    string `json:"retest"`
	Evidence  []int  `json:"evidence"`
}

type findingReview struct {
	conclusion
	Draft       string `json:"draft"`
	Attribution string `json:"attribution"`
	Explanation string `json:"explanation"`
}

type brief struct {
	Name        string        `json:"name"`
	Objective   string        `json:"objective"`
	Scope       string        `json:"scope"`
	Outcome     string        `json:"outcome"`
	Acknowledge int           `json:"acknowledge"`
	Notify      int           `json:"notify"`
	Events      []observation `json:"events"`
}

type engagement struct {
	brief
	Authority string          `json:"authority"`
	Safety    string          `json:"safety"`
	Handover  string          `json:"handover"`
	Assigned  string          `json:"assigned"`
	Findings  []findingReview `json:"findings"`
}

// Explicit release projection. Never marshal private notes, review text,
// identity or a model draft as part of a client deliverable.
type clientReport struct {
	Name        string        `json:"name"`
	Objective   string        `json:"objective"`
	Scope       string        `json:"scope"`
	Outcome     string        `json:"outcome"`
	Acknowledge int           `json:"acknowledge"`
	Notify      int           `json:"notify"`
	Events      []observation `json:"events"`
	Findings    []conclusion  `json:"findings"`
	Revision    int           `json:"revision"`
	Approved    time.Time     `json:"approved"`
}

func (d engagement) release(rev int, at time.Time) clientReport {
	out := clientReport{Name: d.Name, Objective: d.Objective, Scope: d.Scope, Outcome: d.Outcome, Acknowledge: d.Acknowledge, Notify: d.Notify, Events: d.Events, Revision: rev, Approved: at}
	for _, f := range d.Findings {
		out.Findings = append(out.Findings, f.conclusion)
	}
	return out
}

var errInvalid = errors.New("invalid engagement record")

func filled(fields ...string) bool {
	for _, f := range fields {
		if strings.TrimSpace(f) == "" {
			return false
		}
	}
	return true
}
func bounded(limit int, fields ...string) bool {
	for _, f := range fields {
		if utf8.RuneCountInString(f) > limit || strings.IndexFunc(f, func(r rune) bool {
			return (unicode.IsControl(r) && r != '\n' && r != '\t' && r != '\r') || unicode.Is(unicode.Cf, r)
		}) >= 0 {
			return false
		}
	}
	return true
}

func (d engagement) valid(final bool) bool {
	if !filled(d.Name) || !bounded(120, d.Name, d.Assigned) || !bounded(1600, d.Scope, d.Authority, d.Safety, d.Handover, d.Objective) ||
		!slices.Contains([]string{"unverified", "met", "partial", "unmet"}, d.Outcome) ||
		d.Acknowledge < 1 || d.Acknowledge > 1440 || d.Notify < 1 || d.Notify > 1440 ||
		d.Events == nil || d.Findings == nil || len(d.Events) > 100 || len(d.Findings) > 30 {
		return false
	}
	if final && (!filled(d.Scope, d.Authority, d.Safety, d.Objective) || len(d.Findings) == 0 || filled(d.Handover) != filled(d.Assigned)) {
		return false
	}
	times := map[string]time.Time{}
	records := map[int]bool{}
	for _, e := range d.Events {
		at, err := time.Parse("2006-01-02T15:04", e.Time)
		if err != nil || at.Year() < 1 || at.After(time.Now()) || e.ID <= 0 || e.ID > 999999 || records[e.ID] ||
			!slices.Contains([]string{"control", "red", "soc"}, e.Team) || !slices.Contains([]string{"observation", "alert", "ack", "notice", "closure"}, e.Kind) ||
			!bounded(120, e.Source) || !bounded(1600, e.Summary) || (final && !filled(e.Source, e.Summary)) {
			return false
		}
		records[e.ID] = true
		if e.Kind != "observation" {
			if _, ok := times[e.Kind]; ok {
				return false
			}
			times[e.Kind] = at
		}
	}
	if start, ok := times["alert"]; ok {
		for _, at := range times {
			if at.Before(start) {
				return false
			}
		}
	}
	for _, f := range d.Findings {
		if !bounded(120, f.Title, f.Owner, f.Attribution) || !bounded(1600, f.Statement, f.Impact, f.Limits, f.Draft, f.Explanation, f.Retest) || len(f.Evidence) > len(records) {
			return false
		}
		if f.Due != "" {
			if due, err := time.Parse("2006-01-02", f.Due); err != nil || due.Year() < 1 {
				return false
			}
		}
		if final && (!filled(f.Title, f.Statement, f.Impact, f.Limits, f.Owner, f.Due, f.Retest) || len(f.Evidence) == 0 ||
			((filled(f.Draft) || filled(f.Attribution) || filled(f.Explanation)) && !filled(f.Draft, f.Attribution, f.Explanation))) {
			return false
		}
		seen := map[int]bool{}
		for _, id := range f.Evidence {
			if !records[id] || seen[id] {
				return false
			}
			seen[id] = true
		}
	}
	return true
}
