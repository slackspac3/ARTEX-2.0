package assurance

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"
)

type engagementChange struct {
	Action   string      `json:"action"`
	ID       int64       `json:"id,string"`
	Revision int         `json:"revision"`
	Data     *engagement `json:"data,omitempty"`
	Reason   string      `json:"reason,omitempty"`
	Attest   bool        `json:"attest,omitempty"`
}
type engagementHeader struct {
	ID       int64     `json:"id,string"`
	Name     string    `json:"name"`
	Stage    string    `json:"stage"`
	Revision int       `json:"revision"`
	Updated  time.Time `json:"updated"`
}
type engagementView struct {
	engagementHeader
	Data        engagement `json:"data"`
	Reason      string     `json:"reason"`
	Accepted    bool       `json:"accepted"`
	IsEditor    bool       `json:"isEditor"`
	Contributed bool       `json:"contributed"`
}

func (s *Service) engagementHTTP(ctx context.Context, w http.ResponseWriter, r *http.Request, p actor, denied func()) {
	var req engagementChange
	path := strings.TrimPrefix(r.URL.Path, prefix+"engagements")
	switch {
	case r.Method == "GET" && path == "":
		req.Action = "list"
		if before := r.URL.Query().Get("before"); before != "" {
			id, err := strconv.ParseInt(before, 10, 64)
			if err != nil || id <= 0 {
				deny(w, 400)
				return
			}
			req.ID = id
		}
	case r.Method == "GET" && strings.HasPrefix(path, "/"):
		id, err := strconv.ParseInt(path[1:], 10, 64)
		if err != nil || id <= 0 {
			deny(w, 400)
			return
		}
		req.ID = id
		req.Action = "read"
	case r.Method == "POST" && path == "":
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2<<20))
		dec.DisallowUnknownFields()
		if dec.Decode(&req) != nil || dec.Decode(new(any)) != io.EOF ||
			!slices.Contains([]string{"save", "accept", "submit", "return", "approve", "reopen", "export"}, req.Action) ||
			req.ID < 0 || (req.ID == 0 && (req.Action != "save" || req.Revision != 0)) || (req.ID != 0 && req.Revision < 1) ||
			(req.Data != nil) != (req.Action == "save") || req.Reason != "" && req.Action != "return" {
			deny(w, 400)
			return
		}
	default:
		deny(w, 404)
		return
	}
	result, err := s.applyEngagement(ctx, p, req)
	switch err {
	case nil:
		reply(w, 200, result)
	case errDenied:
		denied()
	case errInvalid:
		deny(w, 400)
	case errConflict:
		deny(w, 409)
	case sql.ErrNoRows:
		deny(w, 404)
	default:
		unavailable(w)
	}
}

func (s *Service) applyEngagement(ctx context.Context, p actor, req engagementChange) (any, error) {
	if !s.managed() || p.Key == "" || (p.Role != reviewer && p.Role != publisher) {
		return nil, errDenied
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	var out any
	var ref string
	switch req.Action {
	case "list":
		rows, e := tx.QueryContext(ctx, `SELECT id,payload->>'name',stage,revision,recorded_at FROM assurance_engagements
   WHERE workspace=$1 AND recorded_at>=now()-make_interval(days=>$2) AND ($3::bigint=0 OR id<$3) ORDER BY id DESC LIMIT 51`, s.space(), s.cfg.ReviewDays, req.ID)
		if e != nil {
			return nil, e
		}
		defer rows.Close()
		entries := []engagementHeader{}
		for rows.Next() {
			var h engagementHeader
			if e = rows.Scan(&h.ID, &h.Name, &h.Stage, &h.Revision, &h.Updated); e != nil {
				return nil, e
			}
			entries = append(entries, h)
		}
		if e = rows.Err(); e != nil {
			return nil, e
		}
		out = entries
	default:
		if req.ID == 0 {
			if p.Role != reviewer {
				return nil, errDenied
			}
			if !req.Data.valid(false) {
				return nil, errInvalid
			}
			raw, e := json.Marshal(req.Data)
			if e != nil {
				return nil, e
			}
			err = tx.QueryRowContext(ctx, `INSERT INTO assurance_engagements(workspace,editor,contributors,payload)
     VALUES ($1,$2,ARRAY[$2]::text[],$3) RETURNING id`, s.space(), p.Key, string(raw)).Scan(&req.ID)
			if err != nil {
				return nil, err
			}
		}
		v, e := s.loadEngagement(ctx, tx, p, req.ID)
		if e != nil {
			return nil, e
		}
		if req.Action != "read" && req.Revision != 0 {
			if req.Revision != v.Revision {
				return nil, errConflict
			}
			if req.Action == "export" {
				if p.Role != publisher || v.Stage != "approved" || !v.Data.valid(true) {
					return nil, errDenied
				}
				out = v.Data.release(v.Revision, v.Updated)
			} else {
				if err = v.transition(p, req); err != nil {
					return nil, err
				}
				raw, e := json.Marshal(v.Data)
				if e != nil {
					return nil, e
				}
				_, err = tx.ExecContext(ctx, `UPDATE assurance_engagements SET payload=$1,stage=$2,reason=$3,
      editor=CASE WHEN $4='save' THEN $5 ELSE editor END,
      contributors=CASE WHEN $4='save' AND NOT ($5=ANY(contributors)) THEN array_append(contributors,$5) ELSE contributors END,
      accepted_by=CASE WHEN $4='save' THEN '' WHEN $4='accept' THEN $5 ELSE accepted_by END,
      revision=revision+1,recorded_at=clock_timestamp() WHERE workspace=$6 AND id=$7`,
					string(raw), v.Stage, v.Reason, req.Action, p.Key, s.space(), req.ID)
				if err != nil {
					return nil, err
				}
				v, err = s.loadEngagement(ctx, tx, p, req.ID)
				if err != nil {
					return nil, err
				}
			}
		}
		if out == nil {
			out = v
		}
		ref = fmt.Sprintf(":%d:%d", v.ID, v.Revision)
	}
	if err = s.event(ctx, tx, p, "engagement"+ref, req.Action, nil); err != nil {
		return nil, err
	}
	return out, tx.Commit()
}

func (s *Service) loadEngagement(ctx context.Context, tx *sql.Tx, p actor, id int64) (engagementView, error) {
	var v engagementView
	var raw []byte
	err := tx.QueryRowContext(ctx, `SELECT id,revision,stage,recorded_at,reason,payload,accepted_by<>'',editor=$4,$4=ANY(contributors)
   FROM assurance_engagements WHERE workspace=$1 AND id=$2 AND recorded_at>=now()-make_interval(days=>$3) FOR UPDATE`,
		s.space(), id, s.cfg.ReviewDays, p.Key).Scan(&v.ID, &v.Revision, &v.Stage, &v.Updated, &v.Reason, &raw, &v.Accepted, &v.IsEditor, &v.Contributed)
	if errors.Is(err, sql.ErrNoRows) {
		return v, sql.ErrNoRows
	}
	if err != nil {
		return v, err
	}
	if err = json.Unmarshal(raw, &v.Data); err != nil {
		return v, err
	}
	v.Name = v.Data.Name
	return v, nil
}

func (v *engagementView) transition(p actor, c engagementChange) error {
	draft := v.Stage == "draft" || v.Stage == "returned"
	peer := p.Role == publisher && !v.Contributed && v.Stage == "submitted"
	switch c.Action {
	case "save":
		if !draft || p.Role != reviewer {
			return errDenied
		}
		if !c.Data.valid(false) {
			return errInvalid
		}
		v.Data = *c.Data
		v.Stage = "draft"
		v.Reason = ""
	case "accept":
		if !draft || v.Accepted || v.IsEditor || !filled(v.Data.Handover, v.Data.Assigned) {
			return errDenied
		}
	case "submit":
		if !draft || p.Role != reviewer || !v.IsEditor || !c.Attest {
			return errDenied
		}
		if !v.Data.valid(true) || filled(v.Data.Handover) && !v.Accepted {
			return errInvalid
		}
		v.Stage = "submitted"
		v.Reason = ""
	case "return":
		if !peer || !slices.Contains([]string{"evidence", "wording", "sensitive", "timing"}, c.Reason) {
			return errDenied
		}
		v.Stage = "returned"
		v.Reason = c.Reason
	case "approve":
		if !peer || !c.Attest || !v.Data.valid(true) {
			return errDenied
		}
		v.Stage = "approved"
	case "reopen":
		if draft || p.Role != reviewer {
			return errDenied
		}
		v.Stage = "draft"
	default:
		return errInvalid
	}
	return nil
}
