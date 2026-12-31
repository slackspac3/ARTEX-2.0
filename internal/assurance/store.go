package assurance

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

type writer interface {
	ExecContext(context.Context, string, ...any) (sql.Result, error)
}

func (s *Service) event(ctx context.Context, db writer, p actor, action, outcome string, id any) error {
	_, err := db.ExecContext(ctx, `INSERT INTO assurance_events(workspace,actor,role,action,outcome,finding_id)
 VALUES ($1,$2,$3,$4,$5,$6)`, s.space(), p.Key, p.Role, action, outcome, id)
	return err
}

// No free-form fields cross the reporting boundary. The revision binds a
// decision to the finding (including report and disposition) and ordered
// source references. The database never sends those texts to this service.
const reviewSQL = `WITH records AS (
 SELECT f.id,
   CASE WHEN f.severity IN ('critical','high','medium','low') THEN f.severity ELSE 'unknown' END severity,
   f.verification_status='verified' AS verified,
   f.evidence ~ '[^[:space:]]' AS evidence, f.confidence_rationale ~ '[^[:space:]]' AS rationale,
   f.counterevidence ~ '[^[:space:]]' AS contrary,
   CASE WHEN f.report !~ '[^[:space:]]' THEN 'missing' WHEN f.evidence_version<>f.report_evidence_version THEN 'outdated' ELSE 'current' END AS report,
   f.status IN ('pending','in_progress','confirmed') AS active,
   b.links,encode(sha256(convert_to(jsonb_build_array(to_jsonb(f)-'created_at',b.refs)::text,'UTF8')),'hex') AS revision
 FROM findings f
 CROSS JOIN LATERAL (SELECT count(*) links,jsonb_agg(jsonb_build_array(snapshot_id,role,note,position) ORDER BY position,id) refs
   FROM finding_traffic_bindings WHERE finding_id=f.id) b
 WHERE ($3::bigint=0 OR f.id=$3)
), results AS (
 SELECT r.*,coalesce(d.id,0) previous, coalesce(d.actor,'') signer,
   CASE WHEN d.id IS NULL THEN 'pending' WHEN r.revision<>d.revision THEN 'changed' ELSE d.outcome END stage,
   CASE WHEN r.revision=d.revision THEN d.reason ELSE '' END reason, d.recorded_at
 FROM records r LEFT JOIN LATERAL (
   SELECT id,actor,revision,outcome,reason,recorded_at FROM assurance_decisions
   WHERE workspace=$1 AND finding_id=r.id AND recorded_at>=now()-make_interval(days=>$2)
   ORDER BY id DESC LIMIT 1
 ) d ON true
)`

type item struct {
	ID         int64      `json:"id,string"`
	Severity   string     `json:"severity"`
	Verified   bool       `json:"verified"`
	Evidence   bool       `json:"evidence"`
	Rationale  bool       `json:"rationale"`
	Contrary   bool       `json:"contrary"`
	Report     string     `json:"report"`
	Active     bool       `json:"active"`
	Links      int        `json:"links"`
	Revision   string     `json:"revision"`
	Previous   int64      `json:"previous,string"`
	Stage      string     `json:"stage"`
	Reason     string     `json:"reason"`
	Recorded   *time.Time `json:"recorded,omitempty"`
	SameSigner bool       `json:"sameSigner"`
	Eligible   bool       `json:"eligible"`
}
type counts struct {
	Total       int `json:"total"`
	Pending     int `json:"pending"`
	Recommended int `json:"recommended"`
	Approved    int `json:"approved"`
	Returned    int `json:"returned"`
	Changed     int `json:"changed"`
	Unlinked    int `json:"unlinked"`
	Outdated    int `json:"outdated"`
}
type snapshot struct {
	Workspace string    `json:"workspace"`
	AsOf      time.Time `json:"asOf"`
	Counts    counts    `json:"counts"`
	Items     []item    `json:"items,omitempty"`
	Next      int64     `json:"next,omitempty,string"`
}
type auditRow struct {
	Actor      string    `json:"actor"`
	Role       string    `json:"role"`
	Action     string    `json:"action"`
	Outcome    string    `json:"outcome"`
	ID         int64     `json:"id,string"`
	Finding    int64     `json:"finding,string"`
	At         time.Time `json:"at"`
	RequestID  int64     `json:"requestId,string,omitempty"`
	HTTPStatus int       `json:"httpStatus,omitempty"`
}

const selectItems = ` SELECT id,severity,verified,evidence,rationale,contrary,report,active,links,revision,previous,stage,reason,recorded_at,signer FROM results`

func readItem(row interface{ Scan(...any) error }, p actor) (item, error) {
	var i item
	var signer string
	err := row.Scan(&i.ID, &i.Severity, &i.Verified, &i.Evidence, &i.Rationale, &i.Contrary, &i.Report, &i.Active, &i.Links, &i.Revision, &i.Previous, &i.Stage, &i.Reason, &i.Recorded, &signer)
	i.SameSigner = signer != "" && signer == p.Key
	i.Eligible = i.Active && i.Links > 0 && i.Evidence && i.Report == "current" && i.Verified && i.Rationale && !i.Contrary
	return i, err
}

const pageSize = 20

func (s *Service) summary(ctx context.Context, p actor, before int64, stage string, export bool) (snapshot, error) {
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead})
	if err != nil {
		return snapshot{}, err
	}
	defer tx.Rollback()
	out := snapshot{Workspace: s.space()}
	c := &out.Counts
	err = tx.QueryRowContext(ctx, reviewSQL+` SELECT now(),count(*),count(*) FILTER(WHERE stage='pending'),
 count(*) FILTER(WHERE stage='recommended'),count(*) FILTER(WHERE stage='approved'),count(*) FILTER(WHERE stage='returned'),
 count(*) FILTER(WHERE stage='changed'),count(*) FILTER(WHERE links=0),count(*) FILTER(WHERE report='outdated') FROM results`,
		s.space(), s.cfg.ReviewDays, 0).Scan(&out.AsOf, &c.Total, &c.Pending, &c.Recommended, &c.Approved, &c.Returned, &c.Changed, &c.Unlinked, &c.Outdated)
	if err != nil {
		return snapshot{}, err
	}
	if !export && p.Role != executive {
		rows, err := tx.QueryContext(ctx, reviewSQL+selectItems+`
    WHERE ($4::bigint=0 OR id<$4) AND ($5::text='' OR stage=$5) ORDER BY id DESC LIMIT $6`,
			s.space(), s.cfg.ReviewDays, 0, before, stage, pageSize+1)
		if err != nil {
			return snapshot{}, err
		}
		defer rows.Close()
		for rows.Next() {
			if len(out.Items) == pageSize {
				out.Next = out.Items[pageSize-1].ID
				break
			}
			i, err := readItem(rows, p)
			if err != nil {
				return snapshot{}, err
			}
			out.Items = append(out.Items, i)
		}
		rows.Close()
		if err = rows.Err(); err != nil {
			return snapshot{}, err
		}
	}
	if s.managed() {
		action := "summary"
		if export {
			action = "report"
		}
		if err = s.event(ctx, tx, p, action, "allowed", nil); err != nil {
			return snapshot{}, err
		}
	}
	return out, tx.Commit()
}

func (s *Service) history(ctx context.Context, p actor) ([]auditRow, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	if err = s.event(ctx, tx, p, "audit", "allowed", nil); err != nil {
		return nil, err
	}
	rows, err := tx.QueryContext(ctx, `SELECT id,left(actor,12),role,action,outcome,coalesce(finding_id,0),recorded_at
 FROM assurance_events WHERE workspace=$1 AND recorded_at>=now()-make_interval(days=>$2) ORDER BY id DESC LIMIT 100`, s.space(), s.cfg.AuditDays)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	events := []auditRow{}
	for rows.Next() {
		var e auditRow
		if err = rows.Scan(&e.ID, &e.Actor, &e.Role, &e.Action, &e.Outcome, &e.Finding, &e.At); err != nil {
			return nil, err
		}
		e.panelFields()
		events = append(events, e)
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	return events, tx.Commit()
}

type decision struct {
	ID       int64  `json:"id,string"`
	Revision string `json:"revision"`
	Previous int64  `json:"previous,string"`
	Outcome  string `json:"outcome"`
	Reason   string `json:"reason"`
	Attest   bool   `json:"attest"`
}

var errConflict = errors.New("review changed")

func allowed(p actor, i item, d decision) bool {
	if p.Key == "" || !d.Attest {
		return false
	}
	review := p.Role == reviewer && (i.Stage == "pending" || i.Stage == "changed" || i.Stage == "returned")
	publish := p.Role == publisher && i.Stage == "recommended" && !i.SameSigner
	switch d.Outcome {
	case "recommended":
		return review && i.Eligible && d.Reason == "supported"
	case "approved":
		return publish && i.Eligible && d.Reason == "independent"
	case "returned":
		return (review || publish) && (d.Reason == "insufficient" || d.Reason == "conflict" || d.Reason == "sensitive")
	}
	return false
}

func (s *Service) decide(ctx context.Context, p actor, d decision) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	// Source writes and competing decisions serialize on the same finding.
	// Read again after acquiring the lock, including the last decision ID.
	var id int64
	err = tx.QueryRowContext(ctx, "SELECT id FROM findings WHERE id=$1 FOR UPDATE", d.ID).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return errConflict
	}
	if err != nil {
		return err
	}
	row := tx.QueryRowContext(ctx, reviewSQL+selectItems, s.space(), s.cfg.ReviewDays, d.ID)
	i, err := readItem(row, p)
	if err != nil {
		return err
	}
	if d.Revision != i.Revision || d.Previous != i.Previous {
		return errConflict
	}
	if !allowed(p, i, d) {
		return errDenied
	}
	_, err = tx.ExecContext(ctx, `INSERT INTO assurance_decisions(workspace,finding_id,revision,actor,outcome,reason) VALUES($1,$2,$3,$4,$5,$6)`,
		s.space(), id, i.Revision, p.Key, d.Outcome, d.Reason)
	if err != nil {
		return err
	}
	if err = s.event(ctx, tx, p, "decision", d.Outcome, id); err != nil {
		return err
	}
	return tx.Commit()
}
