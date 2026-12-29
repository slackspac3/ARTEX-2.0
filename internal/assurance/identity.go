package assurance

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"
)

const (
	prefix     = "/api/assurance/"
	cookieName = "__Host-art-assurance"
	flowName   = "__Host-art-flow"
	admin      = "Administrator"
	reviewer   = "Reviewer"
	publisher  = "Publisher"
	auditor    = "Auditor"
	executive  = "Executive"
)

type actor struct {
	Key     string    `json:"-"`
	Role    string    `json:"role"`
	Expires time.Time `json:"expires"`
}
type claims struct {
	Tenant    string   `json:"tid"`
	Object    string   `json:"oid"`
	Version   string   `json:"ver"`
	Client    string   `json:"azp"`
	Scope     string   `json:"scp"`
	Contexts  []string `json:"acrs"`
	Roles     []string `json:"roles"`
	NotBefore int64    `json:"nbf"`
}

var errDenied = errors.New("access denied")

func (s *Service) authorize(id, access claims) (actor, error) {
	c := s.cfg
	if id.Tenant != c.Tenant || access.Tenant != c.Tenant || id.Object != access.Object || !guid.MatchString(id.Object) ||
		id.Version != "2.0" || access.Version != "2.0" || access.Client != c.Client ||
		!slices.Contains(strings.Fields(access.Scope), "access_as_user") ||
		!slices.Contains(access.Contexts, c.Context) || access.NotBefore > time.Now().Unix() || id.NotBefore > time.Now().Unix() {
		return actor{}, errDenied
	}
	// One role per workspace, including for people with multiple assignments.
	var role string
	for _, v := range access.Roles {
		r, ok := strings.CutPrefix(v, "ARTEX."+c.Workspace+".")
		if !ok {
			continue
		}
		if role != "" || !slices.Contains([]string{reviewer, publisher, executive, auditor, admin}, r) {
			return actor{}, errDenied
		}
		role = r
	}
	if role == "" {
		return actor{}, errDenied
	}
	return actor{Key: digest(c.Tenant + "/" + c.Workspace + "/" + id.Object), Role: role}, nil
}

func (s *Service) start(w http.ResponseWriter, r *http.Request) {
	verifier := oauth2.GenerateVerifier()
	http.SetCookie(w, &http.Cookie{Name: flowName, Value: verifier, Secure: true, HttpOnly: true, Path: "/", MaxAge: 300, SameSite: http.SameSiteNoneMode})
	challenge := fmt.Sprintf(`{"access_token":{"acrs":{"essential":true,"value":%q}}}`, s.cfg.Context)
	uri := s.oauth.AuthCodeURL(digest("state/"+verifier), oauth2.S256ChallengeOption(verifier), oidc.Nonce(digest("nonce/"+verifier)),
		oauth2.SetAuthURLParam("claims", challenge), oauth2.SetAuthURLParam("response_mode", "form_post"))
	http.Redirect(w, r, uri, http.StatusSeeOther)
}

func (s *Service) verify(ctx context.Context, code, verifier string) (actor, error) {
	client := &http.Client{Timeout: 8 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	token, err := s.oauth.Exchange(oidc.ClientContext(ctx, client), code, oauth2.VerifierOption(verifier))
	if err != nil {
		return actor{}, errDenied
	}
	raw, _ := token.Extra("id_token").(string)
	id, err := s.id.Verify(ctx, raw)
	if err != nil || id.Nonce != digest("nonce/"+verifier) || len(id.Audience) != 1 || id.Subject == "" {
		return actor{}, errDenied
	}
	if id.AccessTokenHash != "" && id.VerifyAccessToken(token.AccessToken) != nil {
		return actor{}, errDenied
	}
	access, err := s.access.Verify(ctx, token.AccessToken)
	if err != nil || len(access.Audience) != 1 {
		return actor{}, errDenied
	}
	var a, b claims
	if id.Claims(&a) != nil || access.Claims(&b) != nil {
		return actor{}, errDenied
	}
	p, err := s.authorize(a, b)
	if err != nil {
		return actor{}, err
	}
	p.Expires = time.Now().Add(30 * time.Minute)
	for _, bound := range []time.Time{id.Expiry, access.Expiry} {
		if bound.Before(p.Expires) {
			p.Expires = bound
		}
	}
	if time.Until(p.Expires) < time.Second {
		return actor{}, errDenied
	}
	return p, nil
}

func (s *Service) callback(w http.ResponseWriter, r *http.Request) {
	http.SetCookie(w, &http.Cookie{Name: flowName, Secure: true, HttpOnly: true, Path: "/", MaxAge: -1, SameSite: http.SameSiteNoneMode})
	r.Body = http.MaxBytesReader(w, r.Body, 16384)
	verifier, err := r.Cookie(flowName)
	if err != nil || len(verifier.Value) != 43 || r.ParseForm() != nil || r.PostForm.Get("state") != digest("state/"+verifier.Value) || r.PostForm.Get("code") == "" {
		http.Redirect(w, r, "/assurance/?signin=denied", http.StatusSeeOther)
		return
	}
	p, err := s.verify(r.Context(), r.PostForm.Get("code"), verifier.Value)
	if err != nil {
		_ = s.event(r.Context(), s.db, actor{}, "sign_in", "denied", nil)
		http.Redirect(w, r, "/assurance/?signin=denied", http.StatusSeeOther)
		return
	}
	if s.createSession(w, r, p) != nil {
		unavailable(w)
		return
	}
	http.Redirect(w, r, "/assurance/", http.StatusSeeOther)
}

func (s *Service) createSession(w http.ResponseWriter, r *http.Request, p actor) error {
	ctx := r.Context()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if old, e := r.Cookie(cookieName); e == nil {
		if _, err = tx.ExecContext(ctx, "DELETE FROM assurance_sessions WHERE digest=$1 AND workspace=$2", digest(old.Value), s.space()); err != nil {
			return err
		}
	}
	raw := oauth2.GenerateVerifier()
	if _, err = tx.ExecContext(ctx, `INSERT INTO assurance_sessions(digest,workspace,actor,role,expires_at,context_id)
      VALUES ($1,$2,$3,$4,$5,$6)`, digest(raw), s.space(), p.Key, p.Role, p.Expires, s.cfg.Context); err != nil {
		return err
	}
	if err = s.event(ctx, tx, p, "sign_in", "allowed", nil); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	http.SetCookie(w, &http.Cookie{Name: cookieName, Value: raw, Secure: true, HttpOnly: true, SameSite: http.SameSiteLaxMode, Path: "/", Expires: p.Expires})
	return nil
}

func (s *Service) session(ctx context.Context, r *http.Request) (actor, error) {
	c, err := r.Cookie(cookieName)
	if err != nil || len(c.Value) != 43 {
		return actor{}, errDenied
	}
	var p actor
	err = s.db.QueryRowContext(ctx, `SELECT actor,role,expires_at FROM assurance_sessions
   JOIN assurance_workspace USING(workspace)
   WHERE digest=$1 AND workspace=$2 AND context_id=$3 AND expires_at>now()
   AND tenant=$4 AND client=$5 AND audience=$6`, digest(c.Value), s.space(), s.cfg.Context, s.cfg.Tenant, s.cfg.Client, s.cfg.Audience).Scan(&p.Key, &p.Role, &p.Expires)
	if errors.Is(err, sql.ErrNoRows) {
		return actor{}, errDenied
	}
	return p, err
}

func (s *Service) signOut(w http.ResponseWriter, r *http.Request, p actor) bool {
	c, err := r.Cookie(cookieName)
	if err != nil {
		return false
	}
	_, err = s.db.ExecContext(r.Context(), `DELETE FROM assurance_sessions WHERE workspace=$1 AND digest=$2`, s.space(), digest(c.Value))
	if err != nil {
		return false
	}
	http.SetCookie(w, &http.Cookie{Name: cookieName, Path: "/", Secure: true, HttpOnly: true, MaxAge: -1, SameSite: http.SameSiteLaxMode})
	return s.event(r.Context(), s.db, p, "sign_out", "success", nil) == nil
}

func reply(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
func unavailable(w http.ResponseWriter) {
	reply(w, 503, map[string]string{"error": "The review service is unavailable."})
}
func deny(w http.ResponseWriter, status int) {
	reply(w, status, map[string]string{"error": "Access is restricted."})
}
