// Package assurance gates the panel API and supplies a separate, minimized
// reporting surface. It has no tool, worker, or execution dependencies.
package assurance

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"
)

type Config struct {
	Tenant     string `json:"tenant_id"`
	Client     string `json:"client_id"`
	Audience   string `json:"api_id"`
	Origin     string `json:"origin"`
	Workspace  string `json:"workspace"`
	Context    string `json:"authentication_context"`
	SecretFile string `json:"client_secret_file"`
	ReviewDays int    `json:"review_retention_days"`
	AuditDays  int    `json:"audit_retention_days"`
}

type Service struct {
	db         *sql.DB
	cfg        Config
	oauth      oauth2.Config
	id, access *oidc.IDTokenVerifier
	https      func(*http.Request) bool
	local      func(*http.Request) bool
}

var guid = regexp.MustCompile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
var slug = regexp.MustCompile("^[a-z][a-z0-9-]{1,39}$")
var contextID = regexp.MustCompile("^c([1-9]|[1-9][0-9])$")

func (c Config) validate() error {
	u, err := url.Parse(c.Origin)
	if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || c.Origin != "https://"+u.Host ||
		!guid.MatchString(c.Client) || !guid.MatchString(c.Tenant) || !guid.MatchString(c.Audience) || c.Client == c.Audience ||
		!slug.MatchString(c.Workspace) || !contextID.MatchString(c.Context) || c.SecretFile == "" ||
		c.ReviewDays < 1 || c.ReviewDays > 3650 || c.AuditDays < c.ReviewDays || c.AuditDays > 3650 {
		return errors.New("invalid enterprise identity, origin, workspace or retention configuration")
	}
	return nil
}

func parse(r io.Reader) (Config, error) {
	var c Config
	d := json.NewDecoder(r)
	d.DisallowUnknownFields()
	if d.Decode(&c) != nil || d.Decode(new(any)) != io.EOF {
		return c, errors.New("invalid enterprise configuration JSON")
	}
	return c, c.validate()
}

func (s *Service) managed() bool { return s.cfg.Workspace != "" }
func (s *Service) space() string {
	if s.managed() {
		return s.cfg.Workspace
	}
	return "local"
}
func digest(v string) string { return fmt.Sprintf("%x", sha256.Sum256([]byte(v))) }

// Bind compares the immutable deployment identity before accepting a request.
// After enrollment, a missing configuration never silently enables local mode.
func (s *Service) bind(ctx context.Context) error {
	if s.db == nil {
		return errors.New("assurance requires the application store")
	}
	c := s.cfg
	if s.managed() {
		if _, err := s.db.ExecContext(ctx, `INSERT INTO assurance_workspace(workspace,tenant,client,audience) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, c.Workspace, c.Tenant, c.Client, c.Audience); err != nil {
			return err
		}
	}
	return s.checkBinding(ctx)
}

func (s *Service) checkBinding(ctx context.Context) error {
	c := s.cfg
	var w, t, client, a string
	err := s.db.QueryRowContext(ctx, "SELECT workspace,tenant,client,audience FROM assurance_workspace WHERE singleton").Scan(&w, &t, &client, &a)
	if err == sql.ErrNoRows && !s.managed() {
		return nil
	}
	if err != nil {
		return err
	}
	if !s.managed() || w != c.Workspace || t != c.Tenant || client != c.Client || a != c.Audience {
		return errors.New("database is bound to another enterprise configuration")
	}
	return nil
}

// A reachable database alone is insufficient after a restore. Check that the
// expected workspace and reporting tables are available without reading data.
func (s *Service) ready(parent context.Context) bool {
	ctx, cancel := context.WithTimeout(parent, 2*time.Second)
	defer cancel()
	if s.checkBinding(ctx) != nil {
		return false
	}
	_, err := s.db.ExecContext(ctx, `SELECT s.digest,d.revision,e.recorded_at,f.evidence_version,b.snapshot_id
		FROM assurance_sessions s, assurance_decisions d, assurance_events e, findings f, finding_traffic_bindings b, assurance_engagements a
		WHERE false`)
	return err == nil
}

// ReportingReady checks just the tables present in the dedicated reporting image.
func (s *Service) ReportingReady(parent context.Context) bool {
	ctx, cancel := context.WithTimeout(parent, 2*time.Second)
	defer cancel()
	if !s.managed() || s.checkBinding(ctx) != nil {
		return false
	}
	_, err := s.db.ExecContext(ctx, `SELECT s.digest,e.recorded_at,a.revision,d.recorded_at
	 FROM assurance_sessions s,assurance_events e,assurance_engagements a,assurance_decisions d WHERE false`)
	return err == nil
}

func Open(ctx context.Context, db *sql.DB, path string, https, local func(*http.Request) bool) (*Service, error) {
	s := &Service{db: db, https: https, local: local}
	if path != "" {
		f, err := os.Open(path)
		if err != nil {
			return nil, errors.New("cannot open enterprise configuration")
		}
		defer f.Close()
		c, err := parse(f)
		if err != nil {
			return nil, err
		}
		secret, err := os.ReadFile(c.SecretFile)
		if err != nil || strings.TrimSpace(string(secret)) == "" {
			return nil, errors.New("cannot read enterprise client credential")
		}
		s.cfg = c
		base := "https://login.microsoftonline.com/" + c.Tenant
		s.oauth = oauth2.Config{
			ClientID: c.Client, ClientSecret: strings.TrimSpace(string(secret)), RedirectURL: c.Origin + prefix + "callback",
			Endpoint: oauth2.Endpoint{AuthURL: base + "/oauth2/v2.0/authorize", TokenURL: base + "/oauth2/v2.0/token", AuthStyle: oauth2.AuthStyleInParams},
			Scopes:   []string{"openid", "profile", "api://" + c.Audience + "/access_as_user"},
		}
		client := &http.Client{Timeout: 8 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
		keys := oidc.NewRemoteKeySet(oidc.ClientContext(ctx, client), base+"/discovery/v2.0/keys")
		verifier := func(audience string) *oidc.IDTokenVerifier {
			return oidc.NewVerifier(base+"/v2.0", keys, &oidc.Config{ClientID: audience, SupportedSigningAlgs: []string{oidc.RS256}})
		}
		s.id, s.access = verifier(c.Client), verifier(c.Audience)
	}
	timeout, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()
	if err := s.bind(timeout); err != nil {
		return nil, err
	}
	if s.managed() {
		go s.maintain(ctx)
	}
	return s, nil
}

func (s *Service) maintain(ctx context.Context) {
	tick := time.NewTicker(time.Hour)
	defer tick.Stop()
	for {
		run, cancel := context.WithTimeout(ctx, 30*time.Second)
		if err := s.prune(run); err != nil && ctx.Err() == nil {
			slog.Error("assurance retention failed")
		}
		cancel()
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
	}
}

func (s *Service) prune(ctx context.Context) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(ctx, "DELETE FROM assurance_sessions WHERE workspace=$1 AND expires_at<=now()", s.space()); err != nil {
		return err
	}
	for table, days := range map[string]int{"assurance_decisions": s.cfg.ReviewDays, "assurance_events": s.cfg.AuditDays, "assurance_engagements": s.cfg.ReviewDays} {
		if _, err = tx.ExecContext(ctx, "DELETE FROM "+table+" WHERE workspace=$1 AND recorded_at < now()-make_interval(days=>$2)", s.space(), days); err != nil {
			return err
		}
	}
	return tx.Commit()
}
