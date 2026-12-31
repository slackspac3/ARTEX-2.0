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
	"path/filepath"
	"regexp"
	"time"
)

type Config struct {
	Origin        string `json:"origin"`
	Workspace     string `json:"workspace"`
	BootstrapFile string `json:"bootstrap_verifier_file"`
	ReviewDays    int    `json:"review_retention_days"`
	AuditDays     int    `json:"audit_retention_days"`
}

type Service struct {
	db       *sql.DB
	cfg      Config
	https    func(*http.Request) bool
	local    func(*http.Request) bool
	clientIP func(*http.Request) string
	signIns  signInGuard
}

var slug = regexp.MustCompile("^[a-z][a-z0-9-]{1,39}$")

func (c Config) validate() error {
	u, err := url.Parse(c.Origin)
	if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || c.Origin != "https://"+u.Host ||
		!slug.MatchString(c.Workspace) || !filepath.IsAbs(c.BootstrapFile) ||
		c.ReviewDays < 1 || c.ReviewDays > 3650 || c.AuditDays < c.ReviewDays || c.AuditDays > 3650 {
		return errors.New("invalid local account origin, bootstrap path, workspace or retention configuration")
	}
	return nil
}

func parse(r io.Reader) (Config, error) {
	var c Config
	d := json.NewDecoder(r)
	d.DisallowUnknownFields()
	if d.Decode(&c) != nil || d.Decode(new(any)) != io.EOF {
		return c, errors.New("invalid local account configuration JSON")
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

// Keep the existing immutable binding table so an old or unconfigured binary
// fails closed. Provision the first administrator and binding atomically.
// The bootstrap file is never re-read for an enrolled workspace.
func (s *Service) bind(ctx context.Context) error {
	if s.db == nil {
		return errors.New("assurance requires the application store")
	}
	if !s.managed() {
		return s.checkBinding(ctx)
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(ctx, "SELECT pg_advisory_xact_lock(74162632)"); err != nil {
		return err
	}
	var workspace, mode, client, version string
	err = tx.QueryRowContext(ctx, "SELECT workspace,tenant,client,audience FROM assurance_workspace WHERE singleton FOR UPDATE").Scan(&workspace, &mode, &client, &version)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		if _, err = tx.ExecContext(ctx, `INSERT INTO assurance_workspace(workspace,tenant,client,audience) VALUES ($1,'local','password','v1')`, s.space()); err != nil {
			return err
		}
	case err != nil:
		return err
	case workspace != s.space() || mode != "local" || version != "v1":
		return errors.New("database is bound to a different identity or workspace")
	case client == "password":
		var administrator bool
		if err = tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT FROM assurance_accounts WHERE workspace=$1 AND role='Administrator' AND enabled)`, s.space()).Scan(&administrator); err != nil {
			return err
		}
		if !administrator {
			return errors.New("workspace requires administrator recovery")
		}
		var expired bool
		err = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT FROM assurance_accounts WHERE workspace=$1 AND setup_expires_at <= clock_timestamp())", s.space()).Scan(&expired)
		if err != nil {
			return err
		}
		if expired {
			if err = s.provision(ctx, tx, true); err != nil {
				return err
			}
		}
		return tx.Commit()
	case client == "enrolling":
		// Only an explicit offline database-owner transition can set this marker.
		if _, err = tx.ExecContext(ctx, `UPDATE assurance_workspace SET client='password' WHERE singleton`); err != nil {
			return err
		}
	default:
		return errors.New("incompatible workspace binding")
	}
	if err = s.provision(ctx, tx, false); err != nil {
		return err
	}
	return tx.Commit()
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
	if !s.managed() || w != c.Workspace || t != "local" || client != "password" || a != "v1" {
		return errors.New("database is bound to another workspace configuration")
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
	_, err := s.db.ExecContext(ctx, `SELECT s.digest,d.revision,e.recorded_at,f.evidence_version,b.snapshot_id,v.sha256
		FROM assurance_accounts accounts, assurance_sessions s, assurance_decisions d, assurance_events e, findings f, finding_traffic_bindings b, assurance_engagements a, assurance_approvals v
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
	_, err := s.db.ExecContext(ctx, `SELECT s.digest,e.recorded_at,a.revision,d.recorded_at,v.sha256
	 FROM assurance_accounts accounts, assurance_sessions s,assurance_events e,assurance_engagements a,assurance_decisions d,assurance_approvals v WHERE false`)
	return err == nil
}

func Open(ctx context.Context, db *sql.DB, path string, https, local func(*http.Request) bool) (*Service, error) {
	return OpenWithClientIP(ctx, db, path, https, local, nil)
}

// OpenWithClientIP uses the panel's trusted proxy policy. Without a resolver,
// use only the TCP peer and never interpret forwarding headers here.
func OpenWithClientIP(ctx context.Context, db *sql.DB, path string, https, local func(*http.Request) bool, clientIP func(*http.Request) string) (*Service, error) {
	s := &Service{db: db, https: https, local: local, clientIP: clientIP}
	if path != "" {
		f, err := os.Open(path)
		if err != nil {
			return nil, errors.New("cannot open local account configuration")
		}
		defer f.Close()
		c, err := parse(f)
		if err != nil {
			return nil, err
		}
		s.cfg = c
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
	// Scope the archive deletion guard to this transaction and workspace.
	// It also covers automatic cascades triggered by engagement expiry.
	if _, err = tx.ExecContext(ctx, "SELECT set_config('artex.approval_retention_workspace', $1, true)", s.space()); err != nil {
		return err
	}
	for table, days := range map[string]int{"assurance_decisions": s.cfg.ReviewDays, "assurance_events": s.cfg.AuditDays, "assurance_engagements": s.cfg.ReviewDays, "assurance_approvals": s.cfg.ReviewDays} {
		if _, err = tx.ExecContext(ctx, "DELETE FROM "+table+" WHERE workspace=$1 AND recorded_at < now()-make_interval(days=>$2)", s.space(), days); err != nil {
			return err
		}
	}
	return tx.Commit()
}
