package assurance

import (
	"fmt"
	"net/http"
)

// Inspect only the typed request after authorisation and validation. Field
// names come from this allowlist, never from the payload or a prior revision.
func invalidEngagement(w http.ResponseWriter, req engagementChange) {
	if req.Data != nil {
		if field, detail := reportTextProblem(req.Data); field != "" {
			reply(w, http.StatusBadRequest, map[string]string{
				"error": "invalid_report_text", "field": field, "message": detail,
			})
			return
		}
	}
	reply(w, http.StatusBadRequest, map[string]string{
		"error": "invalid_report", "message": "Check the required report fields, dates, evidence links and handover before trying again.",
	})
}

func reportTextProblem(d *engagement) (string, string) {
	var field, message string
	check := func(path, label, value string, limit int) {
		if field != "" {
			return
		}
		if problem := textIssue(value, limit); problem != "" {
			field, message = path, "In "+label+", "+problem
		}
	}
	check("name", "Engagement Name", d.Name, 120)
	check("assigned", "Incoming Role", d.Assigned, 120)
	check("scope", "Scope and Exclusions", d.Scope, 1600)
	check("authority", "Authorization Reference", d.Authority, 1600)
	check("safety", "Safety and Deconfliction Record", d.Safety, 1600)
	check("handover", "Open Questions and Ownership", d.Handover, 1600)
	check("objective", "Primary Objective", d.Objective, 1600)
	for i, v := range d.Responses {
		check(fmt.Sprintf("responses[%d].name", i), fmt.Sprintf("Response %d Name", i+1), v.Name, 120)
	}
	for i, v := range d.Events {
		path, label := fmt.Sprintf("events[%d].", i), fmt.Sprintf("Event %d ", i+1)
		check(path+"source", label+"Source", v.Source, 120)
		check(path+"custodian", label+"Evidence Custodian", v.Custodian, 120)
		check(path+"summary", label+"Summary", v.Summary, 1600)
		check(path+"note", label+"Note", v.Note, 1600)
		check(path+"corroboration", label+"Corroborating or Contrary Account", v.Corroboration, 1600)
	}
	for i, v := range d.Objectives {
		path, label := fmt.Sprintf("objectives[%d].", i), fmt.Sprintf("Objective %d ", i+1)
		check(path+"service", label+"Service", v.Service, 120)
		check(path+"owner", label+"Owner", v.Owner, 120)
		check(path+"objective", label+"Objective", v.Objective, 1600)
		check(path+"reason", label+"Reason", v.Reason, 1600)
	}
	if v := d.Operations; v != nil {
		check("operations.process", "Process", v.Process, 120)
		check("operations.owner", "Process Owner", v.Owner, 120)
		check("operations.zone", "Zone", v.Zone, 120)
		check("operations.authority", "Operations Authority", v.Authority, 120)
		check("operations.confirmation", "Confirmation", v.Confirmation, 120)
	}
	for i, v := range d.Findings {
		path, label := fmt.Sprintf("findings[%d].", i), fmt.Sprintf("Finding %d ", i+1)
		check(path+"title", label+"Title", v.Title, 120)
		check(path+"owner", label+"Owner", v.Owner, 120)
		check(path+"attribution", label+"Attribution", v.Attribution, 120)
		check(path+"statement", label+"Statement", v.Statement, 1600)
		check(path+"impact", label+"Impact", v.Impact, 1600)
		check(path+"limits", label+"Limits", v.Limits, 1600)
		check(path+"draft", label+"Draft", v.Draft, 1600)
		check(path+"explanation", label+"Explanation", v.Explanation, 1600)
		check(path+"retest", label+"Retest", v.Retest, 1600)
		if v.Followup != nil {
			check(path+"followup.baseline", label+"Baseline", v.Followup.Baseline, 1600)
			check(path+"followup.decision", label+"Decision", v.Followup.Decision, 1600)
		}
	}
	return field, message
}
