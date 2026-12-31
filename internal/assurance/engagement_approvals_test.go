package assurance

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestApprovalHistoryAndOversight(t *testing.T) {
	db, run := accountTestStore(t)
	h := openAccountTest(t, db, false)
	administrator := h.login("admin", firstPassword, adminPassword)
	authorID := h.create(administrator, "author", reviewer)
	approverID := h.create(administrator, "approver", publisher)
	author := h.login("author", firstPassword, reviewPassword)
	approver := h.login("approver", firstPassword, reviewPassword)
	const path = "assurance/engagements"
	const history = path + "/1/approvals"
	get := func(user *http.Cookie, route string, code int) string {
		t.Helper()
		return strings.TrimSpace(h.request(user, "GET", route, "", code).Body.String())
	}
	var v engagementView
	data := sampleEngagement()
	data.Handover, data.Assigned = "", ""
	post := func(user *http.Cookie, action string, code int) string {
		t.Helper()
		c := engagementChange{ID: v.ID, Revision: v.Revision, Action: action, Attest: true}
		if action == "save" {
			c.Data = &data
		}
		raw, err := json.Marshal(c)
		if err != nil {
			t.Fatal(err)
		}
		body := h.request(user, "POST", path, string(raw), code).Body.String()
		if code == 200 && action != "export" {
			if json.Unmarshal([]byte(body), &v) != nil || v.Revision != c.Revision+1 {
				t.Fatal("unexpected revision")
			}
		}
		return strings.TrimSpace(body)
	}
	post(author, "save", 200)
	get(nil, history, 401)
	get(administrator, history, 403)
	for _, suffix := range []string{"/", "/0", "/2/3", "/1?before=2", "?before=-1", "?before=3&before=4"} {
		get(author, history+suffix, 400)
	}
	h.request(author, "POST", history, "{}", 404)
	post(author, "submit", 200)
	if !strings.Contains(get(approver, path+"/1", 200), `"sharedAdministrator":true`) {
		t.Fatal("shared administration not visible at sign-off")
	}
	// No snapshot or successful transition can survive a missing audit row.
	run("ALTER TABLE assurance_events ADD CONSTRAINT reject_oversight CHECK (action NOT LIKE 'engagement_oversight:%')")
	post(approver, "approve", 503)
	if get(author, history, 200) != "[]" {
		t.Fatal("failed approval persisted")
	}
	run("ALTER TABLE assurance_events DROP CONSTRAINT reject_oversight")
	post(approver, "approve", 200)
	raw := post(approver, "export", 200)
	if _, err := db.Exec("UPDATE assurance_approvals SET reviewer='changed'"); err == nil {
		t.Fatal("immutable record was updated")
	}
	if _, err := db.Exec("DELETE FROM assurance_approvals"); err == nil {
		t.Fatal("ordinary deletion bypassed retention")
	}
	if _, err := db.Exec("DELETE FROM assurance_engagements"); err == nil {
		t.Fatal("parent deletion bypassed retention")
	}
	first := get(approver, history+"/3", 200)
	get(author, history+"/3", 403)
	get(approver, history+"/2", 404)
	if strings.Contains(first, "internal-") || !strings.Contains(first, `"report":`+raw) {
		t.Fatal("archived public projection differs")
	}
	meta := get(author, history, 200)
	var entries []approvalHeader
	if json.Unmarshal([]byte(meta), &entries) != nil || len(entries) != 1 || entries[0].Revision != 3 ||
		entries[0].Reviewer != alias(authorID) || entries[0].Publisher != alias(approverID) || entries[0].SHA256 != digest(raw) ||
		entries[0].SharedAdministrator == nil || !*entries[0].SharedAdministrator || strings.Contains(meta, "report") ||
		strings.Contains(meta, authorID) || strings.Contains(meta, approverID) {
		t.Fatal("incorrect or excessive approval metadata")
	}
	if audit := get(administrator, "assurance/audit", 200); !strings.Contains(audit, "shared_administrator") || strings.Contains(audit, data.Name) {
		t.Fatal("oversight evidence missing or excessive")
	}
	post(author, "reopen", 200)
	post(approver, "export", 403)
	data.Name = "A later report"
	post(author, "save", 200)
	post(author, "submit", 200)
	// Simulate only the synthetic accounts' retained provisioning evidence.
	run("UPDATE assurance_events SET actor='another-admin' WHERE action='account_create:" + alias(approverID) + "'")
	if !strings.Contains(get(approver, path+"/1", 200), `"sharedAdministrator":false`) {
		t.Fatal("distinct retained administrators")
	}
	run("UPDATE assurance_events SET recorded_at=now()-interval '45 days' WHERE action='account_create:" + alias(approverID) + "'")
	if !strings.Contains(get(approver, path+"/1", 200), `"sharedAdministrator":null`) {
		t.Fatal("expired evidence implied independence")
	}
	post(approver, "approve", 200)
	if get(approver, history+"/3", 200) != first || get(author, history+"?before=7", 200) != meta ||
		!strings.Contains(post(approver, "export", 200), data.Name) {
		t.Fatal("later revision changed earlier approval")
	}
	if json.Unmarshal([]byte(get(approver, history, 200)), &entries) != nil || len(entries) != 2 || entries[0].Revision != 7 || entries[0].SharedAdministrator != nil {
		t.Fatal("incorrect ordering or attribution")
	}
	h.change(administrator, "role", authorID, publisher, "", 204)
	promoted := h.login("author", reviewPassword, "")
	get(promoted, history+"/3", 403)
	post(promoted, "export", 403)
	// Missing new evidence must not be reconstructed as legacy.
	run("UPDATE assurance_engagements SET revision=8")
	v.Revision = 8
	post(approver, "export", 404)
}

func TestApprovalMigrationPreservesCurrentRevision(t *testing.T) {
	db, run := accountTestSchema(t, false)
	raw, err := storeEngagement(sampleEngagement())
	if err != nil {
		t.Fatal(err)
	}
	for _, stage := range []string{"approved", "approved", "draft"} {
		if _, err = db.Exec(`INSERT INTO assurance_engagements(workspace,revision,stage,editor,contributors,payload)
          VALUES ('team',9,$1,'original-editor',ARRAY['original-editor'],$2)`, stage, string(raw)); err != nil {
			t.Fatal(err)
		}
	}
	run(`INSERT INTO assurance_events(workspace,actor,role,action,outcome)
        VALUES('team','old-publisher','Publisher','engagement:1:9','approve')`)
	ddl, err := os.ReadFile(filepath.Join("..", "..", "db", "migrations", "engagement_approvals.sql"))
	if err != nil {
		t.Fatal(err)
	}
	run(string(ddl))
	h := openAccountTest(t, db, false)
	administrator := h.login("admin", firstPassword, adminPassword)
	h.create(administrator, "editor", reviewer)
	editor := h.login("editor", firstPassword, reviewPassword)
	// Reopening as the first operation must preserve the approved version.
	h.request(editor, "POST", "assurance/engagements", `{"id":"1","revision":9,"action":"reopen"}`, 200)
	for i, signer := range []string{alias("old-publisher"), "", ""} {
		path := fmt.Sprintf("assurance/engagements/%d/approvals", i+1)
		for read := 0; read < 2; read++ {
			var list []approvalHeader
			res := h.request(editor, "GET", path, "", 200)
			if json.Unmarshal(res.Body.Bytes(), &list) != nil {
				t.Fatal("invalid history")
			}
			if i == 2 {
				if len(list) != 0 {
					t.Fatal("draft treated as approved")
				}
				continue
			}
			if len(list) != 1 || list[0].Revision != 9 || list[0].Publisher != signer || list[0].SharedAdministrator != nil {
				t.Fatal("legacy history fabricated or discarded")
			}
		}
	}
}

func TestApprovalHistoryRetention(t *testing.T) {
	db, run := accountTestStore(t)
	run(`INSERT INTO assurance_engagements(workspace,editor,contributors,payload)
        SELECT w,'author',ARRAY['author'],'{}' FROM (VALUES ('team'),('other')) AS workspaces(w);
        INSERT INTO assurance_approvals(workspace,engagement_id,revision,recorded_at,reviewer,publisher,report,sha256)
        SELECT workspace,id,1,now()-interval '16 days','author','signer','{}',encode(sha256(convert_to('{}','UTF8')),'hex')
        FROM assurance_engagements`)
	s := Service{db: db, cfg: config(t)}
	ctx := t.Context()
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	if _, err = s.approval(ctx, tx, 1, 1); err != sql.ErrNoRows {
		t.Fatal("expired approval returned before pruning")
	}
	if err = tx.Rollback(); err != nil {
		t.Fatal(err)
	}
	if err = s.prune(ctx); err != nil {
		t.Fatal(err)
	}
	var kept bool
	if err = db.QueryRow(`SELECT (SELECT count(*) FROM assurance_engagements)=2
        AND NOT EXISTS(SELECT FROM assurance_approvals WHERE workspace='team')
        AND EXISTS(SELECT FROM assurance_approvals WHERE workspace='other')`).Scan(&kept); err != nil || !kept {
		t.Fatal("retention affected current reports or other workspace", err)
	}
}
