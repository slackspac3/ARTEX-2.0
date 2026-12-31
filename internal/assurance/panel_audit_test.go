package assurance

import (
	"net/http"
	"testing"
)

// This exercises only the reporting gate. A synthetic panel can reject a
// request after the gate, so a receipt must never be read as proof of success.
func TestManagedPanelAuditBoundary(t *testing.T) {
	db, run := accountTestStore(t)
	h := openAccountTest(t, db, false)
	adminCookie := h.login("admin", firstPassword, adminPassword)
	adminID := h.find(adminCookie, "admin").ID
	reviewerID := h.create(adminCookie, "writer", reviewer)
	writerCookie := h.login("writer", firstPassword, reviewPassword)
	status, calls := http.StatusForbidden, 0
	h.handler = h.service.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.WriteHeader(status)
	}))
	const content = `{"note":"private-data"}`
	const path = "fixture?label=private-data"
	h.request(nil, "POST", path, content, 401)
	h.request(writerCookie, "POST", path, content, 401)
	h.request(writerCookie, "GET", "llm/governance?days=30&hours=24", "", 401)
	if calls != 0 {
		t.Fatal("non-administrator request reached the panel")
	}
	h.request(adminCookie, "POST", path, content, 403)
	status = http.StatusAccepted
	h.request(adminCookie, "POST", path, content, 202)
	h.request(adminCookie, "GET", path, "", 202)
	if calls != 3 {
		t.Fatal("unexpected dispatch count")
	}

	// A missing receipt must prevent dispatch, including on retry.
	run(`ALTER TABLE assurance_events ADD CONSTRAINT no_new_panel_receipts CHECK (action <> 'panel_write') NOT VALID`)
	h.request(adminCookie, "POST", path, content, 503)
	if calls != 3 {
		t.Fatal("dispatched a managed panel write without an audit receipt")
	}

	var total, receipts, denials, private int
	err := db.QueryRow(`SELECT count(*),
      count(*) FILTER (WHERE actor=$1 AND role=$2 AND action='panel_write' AND outcome='requested'),
      count(*) FILTER (WHERE actor=$3 AND role=$4 AND action='panel' AND outcome='denied'),
      count(*) FILTER (WHERE to_jsonb(e)::text LIKE '%private-data%')
      FROM assurance_events e WHERE workspace=$5 AND action IN ('panel','panel_write')`,
		adminID, admin, reviewerID, reviewer, h.service.space()).Scan(&total, &receipts, &denials, &private)
	if err != nil || total != 4 || receipts != 2 || denials != 2 || private != 0 {
		t.Fatalf("unexpected audit record counts: total=%d receipts=%d denials=%d private=%d err=%v", total, receipts, denials, private, err)
	}
}
