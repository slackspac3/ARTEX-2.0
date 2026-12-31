package assurance

import (
	"bufio"
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"
)

type panelReceiptKey struct{}

type panelReceipt struct {
	service *Service
	id      int64
	actor   actor
}

// Receipts are immutable. A request without a result is unresolved, including
// after a process crash. Never buffer, replay, or log the request or response.
func (s *Service) panelWrite(w http.ResponseWriter, r *http.Request, p actor, next http.Handler) {
	receipt := panelReceipt{service: s, actor: p}
	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	err := s.db.QueryRowContext(ctx, `INSERT INTO assurance_events(workspace,actor,role,action,outcome)
 VALUES ($1,$2,$3,'panel_write','requested') RETURNING id`, s.space(), p.Key, p.Role).Scan(&receipt.id)
	cancel()
	if err != nil || receipt.id <= 0 {
		unavailable(w)
		return
	}

	// Supply an opaque reference to the authenticated caller. Never trust an
	// inbound correlation header or copy a request path into the audit store.
	w.Header().Set("X-ARTEX-Audit-ID", strconv.FormatInt(receipt.id, 10))
	response := &panelResponse{ResponseWriter: w}
	returned := false
	defer func() {
		// A deadline, client disconnect or panic must not prevent recording
		// what was observed. Let the server's normal panic handling run.
		code, outcome := response.result(returned, r.Context().Err() != nil)
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		action := fmt.Sprintf("panel_result:%d:%d", receipt.id, code)
		if s.event(ctx, s.db, p, action, outcome, nil) != nil {
			// The downstream action may already be committed. Do not
			// overwrite a sent status or invite an unsafe client retry.
			slog.Error("panel result audit unavailable", "request_id", receipt.id)
		}
	}()
	next.ServeHTTP(response.writer(), r.WithContext(context.WithValue(r.Context(), panelReceiptKey{}, receipt)))
	returned = true
}

// RecordPanelCommit appends a confirmation in the same transaction as a
// verified database change. On error the caller must roll back the change.
// Outside a managed panel write there is no reporting receipt to confirm.
func RecordPanelCommit(ctx context.Context, db *sql.DB, tx *sql.Tx) error {
	receipt, ok := ctx.Value(panelReceiptKey{}).(panelReceipt)
	if !ok {
		return nil
	}
	if db != receipt.service.db || tx == nil {
		return errors.New("panel audit requires the managed database transaction")
	}
	return receipt.record(ctx, tx)
}

// ConfirmPanelCommit is for handlers whose database operation has already
// committed. Call once, only after verifying the change. An HTTP response,
// queued job or attempted operation cannot establish this fact.
func ConfirmPanelCommit(ctx context.Context) {
	receipt, ok := ctx.Value(panelReceiptKey{}).(panelReceipt)
	if !ok {
		return
	}
	logCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	if receipt.record(logCtx, receipt.service.db) != nil {
		slog.Error("panel commit audit unavailable", "request_id", receipt.id)
	}
}

func (r panelReceipt) record(ctx context.Context, db writer) error {
	result, err := db.ExecContext(ctx, `INSERT INTO assurance_events(workspace,actor,role,action,outcome)
 SELECT workspace,actor,role,$5,'committed' FROM assurance_events
 WHERE id=$1 AND workspace=$2 AND actor=$3 AND role=$4 AND action='panel_write' AND outcome='requested'`,
		r.id, r.service.space(), r.actor.Key, r.actor.Role, fmt.Sprintf("panel_commit:%d", r.id))
	if err != nil {
		return err
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		return errors.New("unconfirmed panel receipt")
	}
	return nil
}

// Decode the existing colon-delimited audit convention into typed API fields.
// No path, method parameters, account names or client correlation headers.
func (e *auditRow) panelFields() {
	if e.Action == "panel_write" && e.Outcome == "requested" {
		e.RequestID = e.ID
		return
	}
	kind, suffix, _ := strings.Cut(e.Action, ":")
	if kind != "panel_result" && kind != "panel_commit" {
		return
	}
	e.Action = kind
	key, rawCode, hasCode := strings.Cut(suffix, ":")
	id, err := strconv.ParseInt(key, 10, 64)
	if err != nil || id <= 0 || id >= e.ID || (kind == "panel_result") != hasCode {
		e.Outcome = "unknown"
		return
	}
	if hasCode {
		code, err := strconv.Atoi(rawCode)
		if err != nil || (code != 0 && (code < 100 || code > 999)) {
			e.Outcome = "unknown"
			return
		}
		e.HTTPStatus = code
	}
	e.RequestID = id
}

type panelResponse struct {
	http.ResponseWriter
	code             int
	failed, hijacked bool
}

func (w *panelResponse) Unwrap() http.ResponseWriter { return w.ResponseWriter }

func (w *panelResponse) WriteHeader(code int) {
	w.ResponseWriter.WriteHeader(code)
	if w.code == 0 && (code == http.StatusSwitchingProtocols || code >= 200) {
		w.code = code
	}
}

func (w *panelResponse) Write(b []byte) (int, error) {
	n, err := w.ResponseWriter.Write(b)
	w.wrote(n != len(b) || err != nil)
	return n, err
}

func (w *panelResponse) wrote(failed bool) {
	if w.code == 0 {
		w.code = http.StatusOK
	}
	w.failed = w.failed || failed
}

func (w *panelResponse) result(returned, cancelled bool) (int, string) {
	switch {
	case !returned:
		return w.code, "interrupted"
	case cancelled:
		return w.code, "cancelled"
	case w.failed:
		return w.code, "failed"
	case w.hijacked:
		return w.code, "unknown"
	case w.code == 0:
		// net/http implicitly sends 200 on a normal, empty return.
		return http.StatusOK, "accepted"
	case w.code/100 == 2:
		return w.code, "accepted"
	case w.code/100 == 4:
		return w.code, "rejected"
	case w.code/100 == 5:
		return w.code, "failed"
	default:
		return w.code, "unknown"
	}
}

// Preserve streaming and upgrade support only where it was available.
func (w *panelResponse) writer() http.ResponseWriter {
	_, stream := w.ResponseWriter.(http.Flusher)
	_, upgrade := w.ResponseWriter.(http.Hijacker)
	switch {
	case stream && upgrade:
		return struct {
			*panelResponse
			panelFlush
			panelHijack
		}{w, panelFlush{w}, panelHijack{w}}
	case stream:
		return struct {
			*panelResponse
			panelFlush
		}{w, panelFlush{w}}
	case upgrade:
		return struct {
			*panelResponse
			panelHijack
		}{w, panelHijack{w}}
	default:
		return w
	}
}

type panelFlush struct{ response *panelResponse }

func (f panelFlush) Flush() { _ = f.FlushError() }

func (f panelFlush) FlushError() error {
	err := http.NewResponseController(f.response.ResponseWriter).Flush()
	f.response.wrote(err != nil)
	return err
}

type panelHijack struct{ response *panelResponse }

func (h panelHijack) Hijack() (net.Conn, *bufio.ReadWriter, error) {
	conn, rw, err := http.NewResponseController(h.response.ResponseWriter).Hijack()
	if err == nil {
		h.response.hijacked = true
	}
	return conn, rw, err
}
