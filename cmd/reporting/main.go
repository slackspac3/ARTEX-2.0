// Command reporting serves only the retrospective report editor. The
// preview has no database. Managed mode requires a dedicated database and
// a same-host TLS reverse proxy with a trusted forwarded protocol header.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"errors"
	"flag"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/Autumn-27/artex/internal/assurance"
	_ "github.com/jackc/pgx/v5/stdlib"
)

const root = "/app/"
const conf = "/run/secrets/accounts.json"
const checkURL = "http://127.0.0.1:8080/ready"

func main() {
	mode := flag.String("mode", "preview", "preview or managed")
	check := flag.Bool("check", false, "check service readiness")
	setup := flag.String("setup-admin", "", "create a one-time first administrator verifier file and print the code once")
	workspace := flag.String("workspace", "", "workspace name for initial setup")
	flag.Parse()
	if *setup != "" {
		code, err := assurance.GenerateSetup(*setup, *workspace)
		if err != nil {
			log.Fatal("Setup failed. Use a valid workspace and a new file in a private writable directory.")
		}
		fmt.Println(code)
		return
	}
	if *check {
		client := http.Client{Timeout: 3 * time.Second}
		r, err := client.Get(checkURL)
		if err != nil || r.StatusCode != http.StatusNoContent {
			os.Exit(1)
		}
		r.Body.Close()
		return
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	var api http.Handler
	var ready func(context.Context) bool
	switch *mode {
	case "managed":
		db, err := database(ctx)
		if err != nil {
			log.Fatal("Reporting database unavailable. Check the database service, secret and schema version.")
		}
		defer db.Close()
		s, err := assurance.Open(ctx, db, conf, func(r *http.Request) bool { return r.Header.Get("X-Forwarded-Proto") == "https" }, nil)
		if err != nil {
			log.Fatal("Local account setup failed. Check accounts.json, the setup verifier and workspace binding.")
		}
		api = s.Wrap(http.NotFoundHandler())
		ready = s.ReportingReady
	case "preview":
		ready = func(context.Context) bool { return true }
	default:
		log.Fatal("Choose preview or managed mode.")
	}
	srv := &http.Server{Addr: ":8080", Handler: routes(api, ready), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 25 * time.Second, WriteTimeout: 35 * time.Second, IdleTimeout: time.Minute}
	go func() {
		<-ctx.Done()
		quit, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = srv.Shutdown(quit)
	}()
	log.Println("ARTEX 2.0 Reporting started in", *mode, "mode")
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal("Could not start reporting listener.")
	}
}

func routes(api http.Handler, ready func(context.Context) bool) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; img-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'")
		path := r.URL.Path
		if r.Method == http.MethodGet {
			switch path {
			case "/ready":
				if !ready(r.Context()) {
					w.WriteHeader(503)
					return
				}
				w.WriteHeader(204)
				return
			case "/", "/assurance/", "/assurance/engagements/":
				http.ServeFile(w, r, root+"index.html")
				return
			case "/app.css", "/app.js", "/logo.png", "/brand-mark.svg",
				"/help/assessment-review.html", "/help/assurance-center.html", "/help/installation.html", "/help/local-accounts.html", "/help/fork-differences.html",
				"/help/upstream-maintenance.html", "/help/package-maintenance.html", "/help/reporting-database-migration.html",
				"/help/red-team-workspaces.html", "/help/reporting-faq.html", "/help/reporting-verification.html":
				http.ServeFile(w, r, root+path[1:])
				return
			case "/api/assurance/access":
				if api == nil {
					w.Header().Set("Content-Type", "application/json")
					_, _ = w.Write([]byte(`{"authenticated":true,"role":"Local","managed":false,"workspace":"preview"}`))
					return
				}
			}
		}
		if api != nil {
			switch path {
			case "/api/assurance/access", "/api/assurance/login", "/api/assurance/accounts", "/api/assurance/password", "/api/assurance/logout", "/api/assurance/engagements":
				api.ServeHTTP(w, r)
				return
			}
			if strings.HasPrefix(path, "/api/assurance/engagements/") {
				api.ServeHTTP(w, r)
				return
			}
		}
		http.NotFound(w, r)
	})
}

// Only the accounts and approval migrations may be appended to an earlier fixture.
// Never replay old DDL or accept a checksum mismatch.
func database(parent context.Context) (*sql.DB, error) {
	pass, err := os.ReadFile("/run/secrets/database_password")
	if err != nil || strings.TrimSpace(string(pass)) == "" {
		return nil, errors.New("missing database secret")
	}
	dsn := url.URL{Scheme: "postgresql", Host: "database:5432", Path: "/reports", User: url.UserPassword("reports", strings.TrimSpace(string(pass))), RawQuery: "sslmode=disable"}
	db, err := sql.Open("pgx", dsn.String())
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(12)
	ctx, cancel := context.WithTimeout(parent, 15*time.Second)
	defer cancel()
	if err = install(ctx, db); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}

func install(ctx context.Context, db *sql.DB) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(ctx, "SELECT pg_advisory_xact_lock(74162631)"); err != nil {
		return err
	}
	var initialized bool
	if err = tx.QueryRowContext(ctx, "SELECT to_regclass('public.reporting_schema') IS NOT NULL").Scan(&initialized); err != nil {
		return err
	}
	if !initialized {
		if _, err = tx.ExecContext(ctx, "CREATE TABLE reporting_schema (filename text PRIMARY KEY, checksum text NOT NULL)"); err != nil {
			return err
		}
	}
	for _, filename := range []string{"assurance_governance.sql", "engagement_reports.sql", "assurance_accounts.sql", "engagement_approvals.sql"} {
		raw, e := os.ReadFile(root + filename)
		if e != nil {
			return e
		}
		// A checkout with Git's Windows line endings must restore on Linux.
		expected := fmt.Sprintf("%x", sha256.Sum256(bytes.ReplaceAll(raw, []byte("\r\n"), []byte("\n"))))
		if initialized {
			var actual string
			e = tx.QueryRowContext(ctx, "SELECT checksum FROM reporting_schema WHERE filename=$1", filename).Scan(&actual)
			if e == nil && actual == expected {
				continue
			}
			if !errors.Is(e, sql.ErrNoRows) || (filename != "assurance_accounts.sql" && filename != "engagement_approvals.sql") {
				return errors.New("unexpected schema")
			}
		}
		if _, e = tx.ExecContext(ctx, string(raw)); e != nil {
			return e
		}
		if _, e = tx.ExecContext(ctx, "INSERT INTO reporting_schema VALUES ($1,$2)", filename, expected); e != nil {
			return e
		}
	}
	return tx.Commit()
}
