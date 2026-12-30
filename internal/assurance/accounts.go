package assurance

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"strings"
)

type accountSummary struct {
	ID         string `json:"id"`
	Username   string `json:"username"`
	Role       string `json:"role"`
	Enabled    bool   `json:"enabled"`
	MustChange bool   `json:"mustChange"`
	Locked     bool   `json:"locked"`
}
type accountChange struct {
	ID       string `json:"id"`
	Action   string `json:"action"`
	Username string `json:"username"`
	Role     string `json:"role"`
	Password string `json:"password"`
}

func (s *Service) allowedRole(role string) bool {
	switch role {
	case admin, reviewer, publisher:
		return true
	case executive, auditor:
		return s.local != nil
	}
	return false
}

func (s *Service) accountsHTTP(ctx context.Context, w http.ResponseWriter, r *http.Request, p actor) {
	if r.Method == http.MethodGet {
		rows, err := s.db.QueryContext(ctx, `SELECT id,username,role,enabled,must_change,coalesce(locked_until>now(),false)
  FROM assurance_accounts WHERE workspace=$1 ORDER BY username`, s.space())
		if err != nil {
			unavailable(w)
			return
		}
		defer rows.Close()
		items := []accountSummary{}
		for rows.Next() {
			var item accountSummary
			if rows.Scan(&item.ID, &item.Username, &item.Role, &item.Enabled, &item.MustChange, &item.Locked) != nil {
				unavailable(w)
				return
			}
			items = append(items, item)
		}
		if rows.Err() != nil || s.event(ctx, s.db, p, "account_list", "allowed", nil) != nil {
			unavailable(w)
			return
		}
		reply(w, 200, items)
		return
	}
	if r.Method != http.MethodPost {
		deny(w, 405)
		return
	}
	var c accountChange
	if !parseAccountRequest(w, r, &c) {
		return
	}
	if c.Action == "create" || c.Action == "reset" {
		if !validPassword(c.Password) {
			deny(w, 400)
			return
		}
		if !passwordSlot(w) {
			return
		}
		defer func() { <-passwordWorkers }()
	} else if c.Password != "" {
		deny(w, 400)
		return
	}
	if c.Action == "create" {
		c.Username = strings.ToLower(strings.TrimSpace(c.Username))
		if c.ID != "" || !usernamePattern.MatchString(c.Username) || !s.allowedRole(c.Role) {
			deny(w, 400)
			return
		}
	} else if c.ID == p.Key {
		deny(w, 403)
		return
	} else if c.ID == "" || len(c.ID) > 64 || c.Username != "" || (c.Action != "role" && c.Role != "") {
		deny(w, 400)
		return
	}
	err := s.changeAccount(ctx, r, p, c)
	switch {
	case err == nil:
		w.WriteHeader(204)
	case errors.Is(err, errInvalid):
		deny(w, 400)
	case errors.Is(err, errConflict):
		deny(w, 409)
	case errors.Is(err, errDenied):
		deny(w, 403)
	case errors.Is(err, sql.ErrNoRows):
		deny(w, 404)
	default:
		unavailable(w)
	}
}

func (s *Service) changeAccount(ctx context.Context, r *http.Request, p actor, c accountChange) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	// Serialize administrator mutations, then re-check the calling session.
	// Two administrators cannot disable or demote one another concurrently.
	if _, err = tx.ExecContext(ctx, "SELECT pg_advisory_xact_lock(74162633)"); err != nil {
		return err
	}
	if p.Role != admin || !s.activeSession(ctx, tx, r, p) {
		return errDenied
	}
	id := c.ID
	if c.Action == "create" {
		id, err = newAccount(ctx, tx, s.space(), c.Username, c.Role, c.Password)
	} else {
		var currentRole string
		var enabled bool
		if err = tx.QueryRowContext(ctx, `SELECT role,enabled FROM assurance_accounts WHERE workspace=$1 AND id=$2 FOR UPDATE`, s.space(), id).Scan(&currentRole, &enabled); err != nil {
			return err
		}
		switch c.Action {
		case "reset":
			err = s.replacePassword(ctx, tx, id, c.Password, true)
		case "disable", "enable":
			value := c.Action == "enable"
			if value == enabled {
				return errConflict
			}
			_, err = tx.ExecContext(ctx, `UPDATE assurance_accounts SET enabled=$1 WHERE workspace=$2 AND id=$3`, value, s.space(), id)
		case "role":
			if !s.allowedRole(c.Role) {
				return errInvalid
			}
			if currentRole == c.Role {
				return errConflict
			}
			_, err = tx.ExecContext(ctx, `UPDATE assurance_accounts SET role=$1 WHERE workspace=$2 AND id=$3`, c.Role, s.space(), id)
		case "revoke":
		default:
			return errInvalid
		}
		if err == nil && c.Action != "reset" {
			err = s.revoke(ctx, tx, id)
		}
	}
	if err != nil {
		return err
	}
	if err = s.event(ctx, tx, p, "account_"+c.Action+":"+id[:12], "allowed", nil); err != nil {
		return err
	}
	return tx.Commit()
}
