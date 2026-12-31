package assurance

import (
	"errors"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// A report is a retrospective, independently authored record. No data is
// read from execution, source-finding, traffic, chat or model tables.
type observation struct {
	ID          int    `json:"id"`
	Time        string `json:"time"`
	Team        string `json:"team"`
	Kind        string `json:"kind"`
	Source      string `json:"source"`
	Summary     string `json:"summary"`
	Response    int    `json:"response,omitempty"`
	Uncertainty int    `json:"uncertainty,omitempty"`
	// Keep explicit false distinct from a legacy event with no publication field.
	Publish       *bool  `json:"publish,omitempty"`
	Note          string `json:"note,omitempty"`
	Corroboration string `json:"corroboration,omitempty"`
	Custodian     string `json:"custodian,omitempty"`
}

type conclusion struct {
	Title       string    `json:"title"`
	Statement   string    `json:"statement"`
	Impact      string    `json:"impact"`
	Limits      string    `json:"limits"`
	Owner       string    `json:"owner"`
	Due         string    `json:"due"`
	Retest      string    `json:"retest"`
	Evidence    []int     `json:"evidence"`
	ObjectiveID int       `json:"objectiveId,omitempty"`
	Followup    *followup `json:"followup,omitempty"`
}

type findingReview struct {
	conclusion
	Draft       string `json:"draft"`
	Attribution string `json:"attribution"`
	Explanation string `json:"explanation"`
	Contrary    []int  `json:"contrary,omitempty"`
	Disposition string `json:"disposition,omitempty"`
}

type brief struct {
	Name        string             `json:"name"`
	Objective   string             `json:"objective"`
	Scope       string             `json:"scope"`
	Outcome     string             `json:"outcome"`
	Acknowledge int                `json:"acknowledge"`
	Notify      int                `json:"notify"`
	Events      []observation      `json:"events"`
	Version     int                `json:"version,omitempty"`
	Responses   []responseTrack    `json:"responses,omitzero"`
	Objectives  []serviceObjective `json:"objectives,omitzero"`
	Operations  *operations        `json:"operations,omitempty"`
}

type engagement struct {
	brief
	Authority string          `json:"authority"`
	Safety    string          `json:"safety"`
	Handover  string          `json:"handover"`
	Assigned  string          `json:"assigned"`
	Findings  []findingReview `json:"findings"`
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
		if textIssue(f, limit) != "" {
			return false
		}
	}
	return true
}

// Preserve joiners in natural language and compound emoji. A string made
// only of joiners and whitespace must not satisfy a required field.
func textIssue(s string, limit int) string {
	if utf8.RuneCountInString(s) > limit {
		return "shorten the text to " + strconv.Itoa(limit) + " characters or fewer."
	}
	joined, visible := false, false
	for _, r := range s {
		switch {
		case r == '\u200c' || r == '\u200d':
			joined = true
		case unicode.Is(unicode.Cf, r) || (unicode.IsControl(r) && r != '\n' && r != '\t' && r != '\r'):
			return "remove unsupported control or formatting characters."
		case !unicode.IsSpace(r):
			visible = true
		}
	}
	if joined && !visible {
		return "include visible text with the joiner."
	}
	return ""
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
	switch d.Version {
	case 0:
		if d.Responses != nil || d.Objectives != nil || d.Operations != nil {
			return false
		}
	case reviewedFormat:
		if len(d.Responses) > 30 || len(d.Objectives) > 30 {
			return false
		}
	default:
		return false
	}
	records := d.validateEvents(final)
	if records == nil {
		return false
	}
	objectives := d.validateObjectives(final, records)
	if objectives == nil {
		return false
	}
	for _, f := range d.Findings {
		if !bounded(120, f.Title, f.Owner, f.Attribution) || !bounded(1600, f.Statement, f.Impact, f.Limits, f.Draft, f.Explanation, f.Retest) || !records.valid(f.Evidence, final) {
			return false
		}
		if f.Due != "" {
			if due, err := time.Parse("2006-01-02", f.Due); err != nil || due.Year() < 1 {
				return false
			}
		}
		hasAI := filled(f.Draft) || filled(f.Attribution) || filled(f.Explanation)
		if final && (!filled(f.Title, f.Statement, f.Impact, f.Limits, f.Owner, f.Due, f.Retest) ||
			(hasAI && !filled(f.Draft, f.Attribution, f.Explanation))) {
			return false
		}
		if d.Version == 0 {
			if f.ObjectiveID != 0 || f.Followup != nil || f.Contrary != nil || f.Disposition != "" {
				return false
			}
			continue
		}
		if f.Evidence == nil || ((f.ObjectiveID != 0 || final) && !objectives[f.ObjectiveID]) ||
			!slices.Contains([]string{"", "pending", "accepted", "revised", "rejected"}, f.Disposition) ||
			(final && hasAI && (f.Disposition == "" || f.Disposition == "pending")) ||
			!records.valid(f.Contrary, false) ||
			(f.Followup != nil && !f.Followup.valid(final, records, f.Evidence)) {
			return false
		}
		for _, id := range f.Contrary {
			if slices.Contains(f.Evidence, id) {
				return false
			}
		}
	}
	return true
}
