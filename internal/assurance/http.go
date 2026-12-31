package assurance

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"
)

// The reporting account is an additional gate. It never grants panel access.
func (s *Service) Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path := r.URL.Path
		center := strings.HasPrefix(path, prefix)
		// Orchestrator probes must survive an unavailable database. Only the
		// constant liveness response can bypass binding and authentication.
		// Signed-in requests for build and isolation details stay gated.
		if path == "/api/health" && (r.Method == http.MethodGet || r.Method == http.MethodHead) && r.Header.Get("Authorization") == "" {
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Content-Type", "application/json")
			if r.Method == http.MethodHead {
				w.WriteHeader(http.StatusOK)
			} else {
				reply(w, http.StatusOK, map[string]bool{"ok": true})
			}
			return
		}
		if !s.managed() {
			// A running local replica must stop serving data if a different
			// replica subsequently enrolls this database.
			ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
			err := s.checkBinding(ctx)
			cancel()
			if err != nil {
				w.Header().Set("Cache-Control", "no-store")
				if path == "/api/ready" && r.Method == http.MethodGet {
					reply(w, http.StatusServiceUnavailable, map[string]bool{"ready": false})
					return
				}
				unavailable(w)
				return
			}
		}
		if !s.managed() && !center {
			next.ServeHTTP(w, r)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		if !s.managed() {
			p := actor{}
			if s.local(r) {
				p.Role = "Local"
			}
			s.center(w, r, p)
			return
		}
		if r.Method == "GET" && path == "/api/ready" {
			if !s.ready(r.Context()) {
				reply(w, 503, map[string]bool{"ready": false})
				return
			}
			reply(w, 200, map[string]bool{"ready": true})
			return
		}
		if r.Method == "GET" && path == "/api/health" {
			if _, e := r.Cookie(cookieName); e != nil {
				reply(w, 200, map[string]bool{"ok": true})
				return
			}
		}
		if !s.https(r) || "https://"+r.Host != s.cfg.Origin {
			deny(w, 403)
			return
		}
		if o := r.Header.Get("Origin"); o != s.cfg.Origin && (o != "" || (r.Method != "GET" && r.Method != "HEAD")) {
			deny(w, 403)
			return
		}
		if path == prefix+"callback" || path == prefix+"start" {
			deny(w, 404)
			return
		}
		if r.Method == "POST" && path == prefix+"login" {
			s.authenticateLocal(w, r, nil)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
		p, err := s.session(ctx, r)
		cancel()
		if err != nil && !errors.Is(err, errDenied) {
			unavailable(w)
			return
		}
		if err == nil {
			ctx, done := context.WithDeadline(r.Context(), p.Expires)
			defer done()
			r = r.WithContext(ctx)
		}
		if center {
			s.center(w, r, p)
			return
		}
		if p.Role != admin {
			if p.Role != "" {
				_ = s.event(r.Context(), s.db, p, "panel", "denied", nil)
			}
			w.Header().Set("X-ARTEX-Enterprise-Required", "1")
			deny(w, 401)
			return
		}
		if path == "/api/auth/logout" && r.Method == "POST" {
			if !s.signOut(w, r, p) {
				unavailable(w)
				return
			}
		}
		if r.Method != "GET" && r.Method != "HEAD" && r.Method != "OPTIONS" {
			s.panelWrite(w, r, p, next)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Service) center(w http.ResponseWriter, r *http.Request, p actor) {
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	action := strings.TrimPrefix(r.URL.Path, prefix)
	get := r.Method == "GET"
	if action == "access" && get {
		data := map[string]any{"managed": s.managed(), "authenticated": p.Role != ""}
		if s.managed() && p.Role == "" {
			if s.db == nil {
				unavailable(w)
				return
			}
			var setup bool
			if err := s.db.QueryRowContext(ctx, "SELECT EXISTS(SELECT FROM assurance_accounts WHERE workspace=$1 AND setup_expires_at IS NOT NULL)", s.space()).Scan(&setup); err != nil {
				unavailable(w)
				return
			}
			if setup {
				data["setupRequired"] = true
			}
		}
		if p.Role != "" {
			data["workspace"] = s.space()
			data["role"] = p.Role
			if s.managed() {
				data["expires"] = p.Expires
				data["reviewDays"] = s.cfg.ReviewDays
				data["auditDays"] = s.cfg.AuditDays
				data["username"] = p.Username
				data["accountId"] = p.Key
			}
		}
		reply(w, 200, data)
		return
	}
	if p.Role == "" {
		if s.managed() {
			w.Header().Set("X-ARTEX-Enterprise-Required", "1")
		}
		deny(w, 401)
		return
	}
	denied := func() {
		if s.managed() {
			_ = s.event(ctx, s.db, p, "assurance", "denied", nil)
		}
		deny(w, 403)
	}
	switch {
	case s.managed() && action == "accounts":
		if p.Role != admin {
			denied()
			return
		}
		s.accountsHTTP(ctx, w, r, p)
	case s.managed() && r.Method == "POST" && action == "password":
		s.authenticateLocal(w, r, &p)
	case s.managed() && (action == "engagements" || strings.HasPrefix(action, "engagements/")):
		if p.Role != reviewer && p.Role != publisher {
			denied()
			return
		}
		s.engagementHTTP(ctx, w, r, p, denied)
	case get && (action == "summary" || action == "report"):
		q := r.URL.Query()
		var before int64
		if raw := q.Get("before"); raw != "" {
			n, err := strconv.ParseInt(raw, 10, 64)
			if err != nil || n <= 0 {
				deny(w, 400)
				return
			}
			before = n
		}
		stage := q.Get("stage")
		if !slices.Contains([]string{"", "pending", "changed", "returned", "recommended", "approved"}, stage) {
			deny(w, 400)
			return
		}
		if action == "report" && p.Role != admin && p.Role != auditor && p.Role != executive {
			denied()
			return
		}
		out, err := s.summary(ctx, p, before, stage, action == "report")
		if err != nil {
			unavailable(w)
			return
		}
		reply(w, 200, out)
	case s.managed() && get && action == "audit":
		if p.Role != admin && p.Role != auditor {
			denied()
			return
		}
		events, err := s.history(ctx, p)
		if err != nil {
			unavailable(w)
			return
		}
		reply(w, 200, events)
	case s.managed() && r.Method == "POST" && action == "logout":
		if !s.signOut(w, r, p) {
			unavailable(w)
			return
		}
		w.WriteHeader(204)
	case s.managed() && r.Method == "POST" && action == "decisions":
		if p.Role != reviewer && p.Role != publisher {
			denied()
			return
		}
		var d decision
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
		dec.DisallowUnknownFields()
		if dec.Decode(&d) != nil || dec.Decode(new(any)) != io.EOF || d.ID < 1 || d.Previous < 0 || len(d.Revision) != 64 {
			deny(w, 400)
			return
		}
		switch err := s.decide(ctx, p, d); err {
		case errDenied:
			denied()
		case errConflict:
			reply(w, 409, map[string]string{"error": "The record changed. Review the current version."})
		case nil:
			w.WriteHeader(204)
		default:
			unavailable(w)
		}
	default:
		deny(w, 404)
	}
}
