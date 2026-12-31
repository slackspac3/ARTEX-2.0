package server

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/Autumn-27/artex/db"
	"github.com/Autumn-27/artex/internal/passwordstore"
)

// Only fixed event names, outcomes, numeric internal IDs and counts enter
// this stream. Never include a request, a session ID or an attempted username.
var accessAudit = slog.New(slog.NewJSONHandler(os.Stderr, nil))

func auditAccess(action, outcome string, userID, affected int64) {
	accessAudit.Info("account_access", "action", action, "outcome", outcome, "user_id", userID, "affected", affected)
}

type sessionView struct {
	Ref        string    `json:"ref"`
	Current    bool      `json:"current"`
	Browser    string    `json:"browser"`
	CreatedAt  time.Time `json:"created_at"`
	LastSeenAt time.Time `json:"last_seen_at"`
	ExpiresAt  time.Time `json:"expires_at"`
}

func validSessionRef(ref string) bool {
	return len(ref) == 64 && strings.Trim(ref, "0123456789abcdef") == ""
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
	q, err := url.ParseQuery(r.URL.RawQuery)
	after := q.Get("after")
	if err != nil || q.Has("after") && (len(q["after"]) != 1 || !validSessionRef(after)) {
		writeErr(w, 400, "Invalid session cursor.")
		return
	}
	pg := s.pg(w)
	if pg == nil {
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	page, err := pg.AccountSessionPage(ctx, p.UserID, p.SessionID, after)
	if err != nil {
		s.accountStoreError(w, p, err)
		return
	}
	items := make([]sessionView, 0, len(page.Sessions))
	for _, row := range page.Sessions {
		items = append(items, sessionView{
			Ref:     row.Ref,
			Current: row.Current, Browser: browserFamily(row.UserAgent), CreatedAt: row.CreatedAt.UTC(),
			LastSeenAt: row.LastSeenAt.UTC(), ExpiresAt: row.ExpiresAt.UTC(),
		})
	}
	writeJSON(w, 200, map[string]any{
		"username": p.Username, "sessions": items, "total": page.Total, "next": page.Next,
		"https": s.isHTTPS(r), "observed_at": time.Now().UTC(),
	})
}

func (s *Server) revokeOtherSessions(w http.ResponseWriter, r *http.Request) {
	s.revokeAccountSessions(w, r, false)
}

func (s *Server) revokeOneSession(w http.ResponseWriter, r *http.Request) {
	s.revokeAccountSessions(w, r, true)
}

// Separate routes make a missing target an invalid request, never a bulk sign-out.
func (s *Server) revokeAccountSessions(w http.ResponseWriter, r *http.Request, single bool) {
	p, ok := accountPrincipal(w, r)
	if !ok {
		return
	}
	outcome := "unavailable"
	var affected int64
	action := "revoke_other_sessions"
	if single {
		action = "revoke_session"
	}
	defer func() { auditAccess(action, outcome, p.UserID, affected) }()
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
		Ref      string `json:"ref"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	if err := decode(w, r, &req); err != nil || req.Password == "" || len(req.Password) > maxPasswordBytes {
		outcome = "invalid_request"
		writeErr(w, 400, "Enter your current password.")
		return
	}
	if (single && !validSessionRef(req.Ref)) || (!single && req.Ref != "") {
		outcome = "invalid_request"
		writeErr(w, 400, "Invalid session reference.")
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
	if match, _ := passwordstore.Verify(hash, req.Password); !match {
		outcome = "denied"
		writeErr(w, 403, "Current password is wrong")
		return
	}
	var count int64
	if single {
		count, err = pg.RevokeSessionByRef(ctx, p.UserID, p.SessionID, hash, req.Ref)
	} else {
		count, err = pg.RevokeOtherSessions(ctx, p.UserID, p.SessionID, hash)
	}
	if errors.Is(err, db.ErrSessionNotFound) {
		outcome = "not_found"
		writeErr(w, 404, "Session not found.")
		return
	}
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
