package db

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// AccountSession is a snapshot for the account owner. The HTTP layer reduces
// the untrusted user agent to a browser family before sending a response.
type AccountSession struct {
	Ref                              string
	Current                          bool
	UserAgent                        string
	CreatedAt, LastSeenAt, ExpiresAt time.Time
}

var ErrInactiveCaller = errors.New("inactive account session")
var ErrSessionNotFound = errors.New("no matching active session")

// AccountSessions keeps the original first-page API.
func (d *DB) AccountSessions(ctx context.Context, uid int64, current string) ([]AccountSession, int, error) {
	page, err := d.AccountSessionPage(ctx, uid, current, "")
	return page.Sessions, page.Total, err
}

// Like ARTEX #2653, derive a stable reference from a random session ID.
// References identify rows for the owner only. They never authenticate a user.
const sessionRefSQL = `encode(sha256(convert_to(s.id, 'UTF8')), 'hex')`
const accountPageSize = 20

type SessionPage struct {
	Sessions []AccountSession
	Total    int
	Next     string
}

// AccountSessionPage pins the caller on every page and rechecks its status
// even after a cached middleware check. The window count includes earlier pages.
// An immutable order prevents touches and sign-outs from shifting the cursor.
func (d *DB) AccountSessionPage(ctx context.Context, uid int64, current, after string) (SessionPage, error) {
	if current == "" {
		return SessionPage{}, ErrInactiveCaller
	}
	rows, err := d.QueryContext(ctx, `SELECT * FROM (
        SELECT s.id=$2 AS is_current, `+sessionRefSQL+` AS ref, s.user_agent,
        s.created_at, s.last_seen_at, s.expires_at, count(*) OVER ()
        FROM user_sessions s JOIN users u ON u.id=s.user_id
        WHERE s.user_id=$1 AND u.disabled_at IS NULL
          AND s.revoked_at IS NULL AND s.expires_at > now()
        ) AS active WHERE is_current OR ref > $3
        ORDER BY is_current DESC, ref LIMIT $4`, uid, current, after, accountPageSize+1)
	if err != nil {
		return SessionPage{}, err
	}
	defer rows.Close()
	var page SessionPage
	for rows.Next() {
		var s AccountSession
		if err := rows.Scan(&s.Current, &s.Ref, &s.UserAgent, &s.CreatedAt, &s.LastSeenAt, &s.ExpiresAt, &page.Total); err != nil {
			return SessionPage{}, err
		}
		if len(page.Sessions) == 0 && !s.Current {
			return SessionPage{}, ErrInactiveCaller
		}
		if len(page.Sessions) == accountPageSize {
			page.Next = page.Sessions[accountPageSize-1].Ref
			continue
		}
		page.Sessions = append(page.Sessions, s)
	}
	if err := rows.Err(); err != nil {
		return SessionPage{}, err
	}
	if len(page.Sessions) == 0 {
		return SessionPage{}, ErrInactiveCaller
	}
	return page, nil
}

// RevokeOtherSessions serializes concurrent revocations on the user, then
// locks the caller's session. A password change or logout that wins the race
// invalidates the request. A new sign-in after the UPDATE is a new session.
func (d *DB) RevokeOtherSessions(ctx context.Context, uid int64, current, checkedHash string) (int64, error) {
	return d.revokeAccountSessions(ctx, uid, current, checkedHash, nil)
}

// RevokeSessionByRef never interprets an empty or missing reference as a
// bulk request. Missing, expired, current and foreign IDs look the same.
func (d *DB) RevokeSessionByRef(ctx context.Context, uid int64, current, checkedHash, ref string) (int64, error) {
	return d.revokeAccountSessions(ctx, uid, current, checkedHash, &ref)
}

func (d *DB) revokeAccountSessions(ctx context.Context, uid int64, current, checkedHash string, ref *string) (int64, error) {
	if current == "" || checkedHash == "" {
		return 0, ErrInactiveCaller
	}
	tx, err := d.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	var ok bool
	err = tx.QueryRowContext(ctx, `SELECT true FROM users
        WHERE id=$1 AND disabled_at IS NULL AND password_hash=$2 FOR UPDATE`, uid, checkedHash).Scan(&ok)
	if err == nil {
		err = tx.QueryRowContext(ctx, `SELECT true FROM user_sessions WHERE user_id=$1 AND id=$2
            AND revoked_at IS NULL AND expires_at > clock_timestamp() FOR UPDATE`, uid, current).Scan(&ok)
	}
	if errors.Is(err, sql.ErrNoRows) {
		return 0, ErrInactiveCaller
	}
	if err != nil {
		return 0, err
	}
	query := `UPDATE user_sessions s SET revoked_at=statement_timestamp()
        WHERE user_id=$1 AND id<>$2 AND revoked_at IS NULL AND expires_at > statement_timestamp()`
	args := []any{uid, current}
	if ref != nil {
		query += ` AND ` + sessionRefSQL + `=$3`
		args = append(args, *ref)
	}
	result, err := tx.ExecContext(ctx, query, args...)
	if err != nil {
		return 0, err
	}
	count, err := result.RowsAffected()
	if err != nil {
		return 0, err
	}
	if ref != nil && count != 1 {
		return 0, ErrSessionNotFound
	}
	if err = tx.Commit(); err != nil {
		return 0, err
	}
	return count, nil
}
