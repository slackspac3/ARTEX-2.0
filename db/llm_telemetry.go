package db

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// LLMCallTiming deliberately excludes profile names, request and response
// bodies, and connection details. Keep this projection independent of LLMUsage.
type LLMCallTiming struct {
	ID           int64     `json:"id"`
	TS           time.Time `json:"ts"`
	TaskID       string    `json:"task_id"`
	Model        string    `json:"model"`
	Status       string    `json:"status"`
	LatencyMs    *int      `json:"latency_ms"`
	TTFTMs       *int      `json:"ttft_ms"`
	InputTokens  int       `json:"input_tokens"`
	OutputTokens int       `json:"output_tokens"`
}

const LLMTimingSampleLimit = 200

// $1 is the configured panel workspace. Empty means a database with no
// reporting binding. Check in the same snapshot as the data being projected.
const timingWorkspaceAllowed = `CASE WHEN $1::text = '' THEN
        NOT EXISTS (SELECT FROM assurance_workspace)
        ELSE EXISTS (SELECT FROM assurance_workspace WHERE singleton AND workspace=$1
            AND tenant='local' AND client='password' AND audience='v1') END`

func timingSnapshot(ctx context.Context, tx *sql.Tx, workspace string) (time.Time, error) {
	var at time.Time
	var allowed bool
	if err := tx.QueryRowContext(ctx, "SELECT now(), "+timingWorkspaceAllowed, workspace).Scan(&at, &allowed); err != nil {
		return at, err
	}
	if !allowed {
		return at, errors.New("model timing workspace not available")
	}
	return at.UTC(), nil
}

func (d *DB) RecentLLMTimings(ctx context.Context, hours int, taskID, workspace string) ([]LLMCallTiming, time.Time, error) {
	// Use the same clock as llm_usage.ts, including for empty samples.
	var at time.Time
	// Read binding, timestamp and sample from one snapshot. A stale replica
	// cannot see a rebound database, and a managed caller cannot see old
	// unbound rows, even when task IDs match.
	tx, err := d.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return nil, at, err
	}
	defer tx.Rollback()
	at, err = timingSnapshot(ctx, tx, workspace)
	if err != nil {
		return nil, at, err
	}
	args := []any{at.Add(-time.Duration(hours) * time.Hour), at, LLMTimingSampleLimit, workspace}
	query := `SELECT id, ts, COALESCE(task_id,''), COALESCE(model,''), COALESCE(status,''),
       latency_ms, ttft_ms, input_tokens, output_tokens
FROM llm_usage WHERE ts >= $1 AND ts <= $2
      AND timing_workspace IS NOT DISTINCT FROM NULLIF($4::text, '')`
	if taskID != "" {
		query += " AND task_id=$5"
		args = append(args, taskID)
	}
	items, err := queryListContext(ctx, tx, func(rows *sql.Rows) (LLMCallTiming, error) {
		var v LLMCallTiming
		err := rows.Scan(&v.ID, &v.TS, &v.TaskID, &v.Model, &v.Status, &v.LatencyMs, &v.TTFTMs, &v.InputTokens, &v.OutputTokens)
		return v, err
	}, query+" ORDER BY ts DESC, id DESC LIMIT $3", args...)
	if err != nil {
		return nil, at, err
	}
	if err = tx.Commit(); err != nil {
		return nil, at, err
	}
	return items, at.UTC(), nil
}
