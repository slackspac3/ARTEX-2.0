package assurance

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"
)

type approvalHeader struct {
	Revision            int       `json:"revision"`
	Approved            time.Time `json:"approved"`
	SHA256              string    `json:"sha256"`
	Reviewer            string    `json:"reviewer"`
	Publisher           string    `json:"publisher"`
	SharedAdministrator *bool     `json:"sharedAdministrator"`
}

type approvedReport struct {
	approvalHeader
	Report clientReport `json:"report"`
}

// Only GET routes can select archived revisions. A POST must always refer
// to the current revision, even if the caller knows an earlier digest.
func approvalPath(r *http.Request, suffix string, c *engagementChange) bool {
	path, value, detail := strings.Cut(suffix, "/")
	if path != "approvals" {
		return false
	}
	if detail {
		c.Action = "approval"
		if r.URL.RawQuery != "" {
			return false
		}
	} else {
		c.Action = "approvals"
		if r.URL.RawQuery == "" {
			return true
		}
		query := r.URL.Query()
		if len(query) != 1 || len(query["before"]) != 1 {
			return false
		}
		value = query.Get("before")
	}
	n, err := strconv.Atoi(value)
	if err != nil || n <= 0 {
		return false
	}
	c.Revision = n
	return true
}

// Account maintenance events use the same 12-character aliases as Audit
// History. Missing provisioning records are never evidence of independence.
// The stable full actor keys, not these aliases, enforce separate signers.
func (s *Service) sharedAdministrator(ctx context.Context, tx *sql.Tx, author, signer string, at *time.Time) (*bool, error) {
	if author == "" || signer == "" {
		return nil, nil
	}
	var shared *bool
	err := tx.QueryRowContext(ctx, `WITH activity AS (
      SELECT actor,action,split_part(action, ':', 2) AS subject FROM assurance_events
      WHERE workspace=$1 AND role='Administrator' AND outcome='allowed'
      AND recorded_at >= now()-make_interval(days=>$2) AND recorded_at<=coalesce($5::timestamptz,clock_timestamp())
      AND action IN ('account_create:'||$3, 'account_role:'||$3, 'account_reset:'||$3,
                     'account_create:'||$4, 'account_role:'||$4, 'account_reset:'||$4)
    ) SELECT CASE WHEN EXISTS(SELECT FROM activity a JOIN activity b USING(actor) WHERE a.subject=$3 AND b.subject=$4)
        THEN true WHEN count(DISTINCT subject) FILTER(WHERE action LIKE 'account_create:%')=2 THEN false ELSE NULL END
      FROM activity`, s.space(), s.cfg.AuditDays, alias(author), alias(signer), at).Scan(&shared)
	return shared, err
}

func alias(key string) string {
	return key[:min(len(key), 12)]
}

// The engagement row is locked and the snapshot, approval, role oversight
// and audit records are committed in one transaction. The bytes are the
// allowlisted client JSON, never the editor's draft or AI review fields.
func (s *Service) preserveApproval(ctx context.Context, tx *sql.Tx, v engagementView, p actor) error {
	signer := p.Key
	if v.legacyApproval {
		// Only rows marked by the migration qualify. Do not treat a missing
		// new snapshot as legacy or assign the current reader as approver.
		err := tx.QueryRowContext(ctx, `SELECT CASE WHEN count(DISTINCT actor)=1 THEN min(actor) ELSE '' END
            FROM assurance_events WHERE workspace=$1 AND action=$2 AND outcome='approve' AND role='Publisher'
            AND recorded_at>=now()-make_interval(days=>$3)`, s.space(), fmt.Sprintf("engagement:%d:%d", v.ID, v.Revision), s.cfg.AuditDays).Scan(&signer)
		if err != nil {
			return err
		}
		if _, err = tx.ExecContext(ctx, "UPDATE assurance_engagements SET legacy_approval=false WHERE workspace=$1 AND id=$2", s.space(), v.ID); err != nil {
			return err
		}
	}
	if !v.Data.valid(true) || (signer != "" && signer == v.editor) {
		return errDenied
	}
	shared, err := s.sharedAdministrator(ctx, tx, v.editor, signer, &v.Updated)
	if err != nil {
		return err
	}
	raw, err := json.Marshal(v.Data.release(v.Revision, v.Updated))
	if err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO assurance_approvals
        (workspace,engagement_id,revision,recorded_at,reviewer,publisher,shared_administrator,report,sha256)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, s.space(), v.ID, v.Revision, v.Updated, v.editor, signer, shared, string(raw), digest(string(raw))); err != nil {
		return err
	}
	action := "engagement_oversight"
	if v.legacyApproval {
		action = "engagement_preserved"
	}
	outcome := "unknown_administrator"
	if shared != nil {
		outcome = "distinct_administrators"
		if *shared {
			outcome = "shared_administrator"
		}
	}
	return s.event(ctx, tx, p, fmt.Sprintf("%s:%d:%d", action, v.ID, v.Revision), outcome, nil)
}

const approvalColumns = `revision,recorded_at,sha256,left(reviewer,12),left(publisher,12),shared_administrator`
const retainedApprovals = ` FROM assurance_approvals WHERE workspace=$1 AND engagement_id=$2
    AND recorded_at>=now()-make_interval(days=>$3)`

func (s *Service) approval(ctx context.Context, tx *sql.Tx, id int64, revision int) (approvedReport, error) {
	var a approvedReport
	var raw string
	err := tx.QueryRowContext(ctx, "SELECT "+approvalColumns+",report"+retainedApprovals+" AND revision=$4",
		s.space(), id, s.cfg.ReviewDays, revision).Scan(&a.Revision, &a.Approved, &a.SHA256, &a.Reviewer, &a.Publisher, &a.SharedAdministrator, &raw)
	if err != nil {
		return approvedReport{}, err
	}
	// Never forward raw stored JSON. Decode through the release allowlist.
	if digest(raw) != a.SHA256 || json.Unmarshal([]byte(raw), &a.Report) != nil ||
		a.Report.Revision != a.Revision || !a.Report.Approved.Equal(a.Approved) {
		return approvedReport{}, errors.New("approval integrity check failed")
	}
	return a, nil
}

func (s *Service) approvalHistory(ctx context.Context, tx *sql.Tx, p actor, c engagementChange, v engagementView) (any, error) {
	var result any
	ref := fmt.Sprintf("engagement:%d", v.ID)
	if c.Action == "approval" {
		if p.Role != publisher || v.Contributed {
			return nil, errDenied
		}
		a, err := s.approval(ctx, tx, v.ID, c.Revision)
		if err != nil {
			return nil, err
		}
		result = a
		ref += fmt.Sprintf(":%d", c.Revision)
	} else {
		rows, err := tx.QueryContext(ctx, "SELECT "+approvalColumns+retainedApprovals+
			" AND ($4::bigint=0 OR revision<$4) ORDER BY revision DESC LIMIT 51", s.space(), v.ID, s.cfg.ReviewDays, c.Revision)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		entries := []approvalHeader{}
		for rows.Next() {
			var a approvalHeader
			if err = rows.Scan(&a.Revision, &a.Approved, &a.SHA256, &a.Reviewer, &a.Publisher, &a.SharedAdministrator); err != nil {
				return nil, err
			}
			entries = append(entries, a)
		}
		if err = rows.Err(); err != nil {
			return nil, err
		}
		result = entries
	}
	if err := s.event(ctx, tx, p, ref, c.Action, nil); err != nil {
		return nil, err
	}
	return result, tx.Commit()
}
