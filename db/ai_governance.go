package db

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// AIGovernance contains only aggregate activity. Keep session identifiers,
// content, profile/model names, task identifiers and workspace names out.
type AIGovernance struct {
	SampledAt time.Time        `json:"sampled_at"`
	Days      int              `json:"days"`
	Hours     int              `json:"hours"`
	Retention RetentionPreview `json:"retention"`
	Usage     ResourcePreview  `json:"usage"`
}

type RetentionPreview struct {
	Sessions    int64 `json:"sessions"`
	Requests    int64 `json:"requests"`
	Running     int64 `json:"running"`
	UnknownAge  int64 `json:"unknown_age"`
	Under7Days  int64 `json:"under_7d"`
	From7Days   int64 `json:"from_7d"`
	From30Days  int64 `json:"from_30d"`
	From90Days  int64 `json:"from_90d"`
	ReviewCount int64 `json:"review_count"`
	StoredBytes int64 `json:"stored_bytes"`
}

type ResourcePreview struct {
	Calls            int64    `json:"calls"`
	Errors           int64    `json:"errors"`
	InputTokens      int64    `json:"input_tokens"`
	OutputTokens     int64    `json:"output_tokens"`
	CacheRead        int64    `json:"cache_read"`
	CacheWrite       int64    `json:"cache_write"`
	LatencySamples   int64    `json:"latency_samples"`
	AverageLatencyMs *float64 `json:"average_latency_ms"`
	TTFTSamples      int64    `json:"ttft_samples"`
	AverageTTFTMs    *float64 `json:"average_ttft_ms"`
	Models           int64    `json:"models"`
}

// Measure the size of selected stored fields inside PostgreSQL. Counts describe
// whole sessions. A running request disqualifies that session from age review
// even if its last committed timestamp lies well outside the preview window.
const retentionPreviewSQL = `WITH activity AS (
    SELECT $2::timestamptz - a.last_write_at AS age,
           pg_column_size(s.snapshot)::bigint + pg_column_size(s.memory) + r.bytes AS bytes,
           r.requests, r.running
    FROM side_question_activity a
    JOIN side_question_sessions s ON s.session_key=a.session_key
    CROSS JOIN LATERAL (
        SELECT COUNT(*) AS requests, COALESCE(BOOL_OR(status='running'),false) AS running,
               COALESCE(SUM(pg_column_size(question)::bigint+pg_column_size(answer)),0) AS bytes
        FROM side_question_requests WHERE session_key=s.session_key
    ) r
    WHERE a.workspace=$1
)
SELECT COUNT(*), COALESCE(SUM(requests),0), COUNT(*) FILTER (WHERE running),
    COUNT(*) FILTER (WHERE age < interval '0'),
    COUNT(*) FILTER (WHERE age >= interval '0' AND age < interval '7 days'),
    COUNT(*) FILTER (WHERE age >= interval '7 days' AND age < interval '30 days'),
    COUNT(*) FILTER (WHERE age >= interval '30 days' AND age < interval '90 days'),
    COUNT(*) FILTER (WHERE age >= interval '90 days'),
    COUNT(*) FILTER (WHERE NOT running AND age >= make_interval(days => $3)),
    COALESCE(SUM(bytes),0)
FROM activity`

// Prices in mutable profiles are not historical invoices. Cache tokens are a
// subset of input tokens and must not be double-counted. Negative legacy values
// are not measurements. Real zero-millisecond measurements remain in averages.
const resourcePreviewSQL = `SELECT COUNT(*), COUNT(*) FILTER (WHERE status='error'),
    COALESCE(SUM(GREATEST(input_tokens,0)),0), COALESCE(SUM(GREATEST(output_tokens,0)),0),
    COALESCE(SUM(GREATEST(cache_read,0)),0), COALESCE(SUM(GREATEST(cache_write,0)),0),
    COUNT(*) FILTER (WHERE latency_ms>=0), AVG(latency_ms) FILTER (WHERE latency_ms>=0),
    COUNT(*) FILTER (WHERE ttft_ms>=0), AVG(ttft_ms) FILTER (WHERE ttft_ms>=0),
    COUNT(DISTINCT NULLIF(model,''))
FROM llm_usage WHERE timing_workspace IS NOT DISTINCT FROM NULLIF($1::text,'')
    AND ts >= $2 AND ts <= $3`

// AIGovernancePreview reads both projections and the configured binding in one
// consistent snapshot. A failed query must not be mistaken for zero activity.
func (d *DB) AIGovernancePreview(ctx context.Context, days, hours int, workspace string) (*AIGovernance, error) {
	if (days != 7 && days != 30 && days != 90) || (hours != 1 && hours != 6 && hours != 24) {
		return nil, errors.New("unsupported AI governance window")
	}
	tx, err := d.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	at, err := timingSnapshot(ctx, tx, workspace)
	if err != nil {
		return nil, err
	}
	out := &AIGovernance{SampledAt: at, Days: days, Hours: hours}
	r := &out.Retention
	err = tx.QueryRowContext(ctx, retentionPreviewSQL, workspace, at, days).Scan(
		&r.Sessions, &r.Requests, &r.Running, &r.UnknownAge, &r.Under7Days, &r.From7Days, &r.From30Days, &r.From90Days, &r.ReviewCount, &r.StoredBytes)
	if err != nil {
		return nil, err
	}
	u := &out.Usage
	err = tx.QueryRowContext(ctx, resourcePreviewSQL, workspace, at.Add(-time.Duration(hours)*time.Hour), at).Scan(
		&u.Calls, &u.Errors, &u.InputTokens, &u.OutputTokens, &u.CacheRead, &u.CacheWrite, &u.LatencySamples,
		&u.AverageLatencyMs, &u.TTFTSamples, &u.AverageTTFTMs, &u.Models)
	if err != nil {
		return nil, err
	}
	if err = tx.Commit(); err != nil {
		return nil, err
	}
	return out, nil
}
