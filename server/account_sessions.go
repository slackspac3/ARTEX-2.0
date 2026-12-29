package server

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/Autumn-27/artex/db"
	"golang.org/x/crypto/bcrypt"
)

// Only fixed event names, outcomes, numeric internal IDs and counts enter
// this stream. Never include a request, a session ID or an attempted username.
var accessAudit = slog.New(slog.NewJSONHandler(os.Stderr, nil))

func auditAccess(action, outcome string, userID, affected int64) {
	accessAudit.Info("account_access", "action", action, "outcome", outcome, "user_id", userID, "affected", affected)
}

type sessionView struct {
	Current    bool      `json:"current"`
	Browser    string    `json:"browser"`
	CreatedAt  time.Time `json:"created_at"`
	LastSeenAt time.Time `json:"last_seen_at"`
	ExpiresAt  time.Time `json:"expires_at"`
}

func browserFamily(ua string) string {
	// These hints are self-reported. Never echo arbitrary header text.
	switch {
	case strings.Contains(ua, "Edg/"), strings.Contains(ua, "EdgiOS/"), strings.Contains(ua, "EdgA/"):
		return "Edge"
	case strings.Contains(ua, "Firefox/"), strings.Contains(ua, "FxiOS/"):
		return "Firefox"
	case strings.Contains(ua, "OPR/"):
		return "Opera"
	case strings.Contains(ua, "Chrome/"), strings.Contains(ua, "CriOS/"):
		return "Chrome"
	case strings.Contains(ua, "Safari/"):
		return "Safari"
	}
	return ""
}

func accountPrincipal(w http.ResponseWriter, r *http.Request) (Principal, bool) {
	p, ok := requestPrincipal(r)
	if !ok || p.UserID <= 0 {
		writeAuthError(w, errNoToken)
		return Principal{}, false
	}
	if p.Method != AuthPassword || p.SessionID == "" {
		writeErr(w, 403, "Sign in again to manage sessions.")
		return Principal{}, false
	}
	return p, true
}

func (s *Server) accountStoreError(w http.ResponseWriter, p Principal, err error) {
	if errors.Is(err, db.ErrInactiveCaller) {
		s.sessCache.revoked(p.SessionID)
		writeAuthError(w, errInvalidSession)
		return
	}
	writeErr(w, 503, errDataSourceUnavailable)
}

func (s *Server) accountSessions(w http.ResponseWriter, r *http.Request) {
	p, ok := accountPrincipal(w, r)
	if !ok {
		return
	}
	pg := s.pg(w)
	if pg == nil {
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	rows, total, err := pg.AccountSessions(ctx, p.UserID, p.SessionID)
	if err != nil {
		s.accountStoreError(w, p, err)
		return
	}
	items := make([]sessionView, 0, len(rows))
	for _, row := range rows {
		items = append(items, sessionView{
			Current: row.Current, Browser: browserFamily(row.UserAgent), CreatedAt: row.CreatedAt.UTC(),
			LastSeenAt: row.LastSeenAt.UTC(), ExpiresAt: row.ExpiresAt.UTC(),
		})
	}
	writeJSON(w, 200, map[string]any{
		"username": p.Username, "sessions": items, "total": total,
		"https": s.isHTTPS(r), "observed_at": time.Now().UTC(),
	})
}

func (s *Server) revokeOtherSessions(w http.ResponseWriter, r *http.Request) {
	p, ok := accountPrincipal(w, r)
	if !ok {
		return
	}
	outcome := "unavailable"
	var affected int64
	defer func() { auditAccess("revoke_other_sessions", outcome, p.UserID, affected) }()
	pg := s.pg(w)
	if pg == nil {
		return
	}
	if wait := s.passwordChangeWait(r); wait > 0 {
		outcome = "rate_limited"
		w.Header().Set("Retry-After", strconv.Itoa(int((wait+time.Second-1)/time.Second)))
		writeErr(w, 429, "Too many attempts. Try again later.")
		return
	}
	var req struct {
		Password string `json:"password"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	if err := decode(w, r, &req); err != nil || req.Password == "" || len(req.Password) > maxPasswordBytes {
		outcome = "invalid_request"
		writeErr(w, 400, "Enter your current password.")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()
	u, err := pg.GetUserByID(p.UserID)
	if err != nil {
		s.accountStoreError(w, p, err)
		return
	}
	if u == nil || u.DisabledAt != nil || u.Username != p.Username {
		outcome = "denied"
		s.accountStoreError(w, p, db.ErrInactiveCaller)
		return
	}
	hash := u.PasswordHash
	if hash == "" || bcrypt.CompareHashAndPassword([]byte(hash), []byte(req.Password)) != nil {
		outcome = "denied"
		writeErr(w, 403, "Current password is wrong")
		return
	}
	count, err := pg.RevokeOtherSessions(ctx, p.UserID, p.SessionID, hash)
	if err != nil {
		if errors.Is(err, db.ErrInactiveCaller) {
			outcome = "denied"
		}
		// On an ambiguous commit discard cached grants as well.
		s.sessCache.revokedAll()
		s.accountStoreError(w, p, err)
		return
	}
	s.sessCache.revokedAll()
	s.passwordChangeReset(r)
	outcome, affected = "success", count
	writeJSON(w, 200, map[string]int64{"revoked": count})
}
