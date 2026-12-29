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
	Current                          bool
	UserAgent                        string
	CreatedAt, LastSeenAt, ExpiresAt time.Time
}

var ErrInactiveCaller = errors.New("inactive account session")

// AccountSessions checks the current session again, even when the middleware
// recently cached a successful check. Count and rows share one snapshot.
func (d *DB) AccountSessions(ctx context.Context, uid int64, current string) ([]AccountSession, int, error) {
	rows, err := d.QueryContext(ctx, `SELECT s.id=$2 AS is_current, s.user_agent,
        s.created_at, s.last_seen_at, s.expires_at, count(*) OVER ()
        FROM user_sessions s JOIN users u ON u.id=s.user_id
        WHERE s.user_id=$1 AND u.disabled_at IS NULL
          AND s.revoked_at IS NULL AND s.expires_at > now()
        ORDER BY is_current DESC, s.last_seen_at DESC, s.id LIMIT 20`, uid, current)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	var sessions []AccountSession
	var total int
	for rows.Next() {
		var s AccountSession
		if err := rows.Scan(&s.Current, &s.UserAgent, &s.CreatedAt, &s.LastSeenAt, &s.ExpiresAt, &total); err != nil {
			return nil, 0, err
		}
		if len(sessions) == 0 && !s.Current {
			return nil, 0, ErrInactiveCaller
		}
		sessions = append(sessions, s)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	if len(sessions) == 0 {
		return nil, 0, ErrInactiveCaller
	}
	return sessions, total, nil
}

// RevokeOtherSessions serializes concurrent revocations on the user, then
// locks the caller's session. A password change or logout that wins the race
// invalidates the request. A new sign-in after the UPDATE is a new session.
func (d *DB) RevokeOtherSessions(ctx context.Context, uid int64, current, checkedHash string) (int64, error) {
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
	result, err := tx.ExecContext(ctx, `UPDATE user_sessions SET revoked_at=statement_timestamp()
        WHERE user_id=$1 AND id<>$2 AND revoked_at IS NULL AND expires_at > statement_timestamp()`, uid, current)
	if err != nil {
		return 0, err
	}
	count, err := result.RowsAffected()
	if err != nil {
		return 0, err
	}
	if err = tx.Commit(); err != nil {
		return 0, err
	}
	return count, nil
}
