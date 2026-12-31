package db

import (
	"bytes"
	"context"
	"database/sql"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"
)

func TestRotationSchemaCompatibility(t *testing.T) {
	ctx, cancel := context.WithTimeout(t.Context(), 60*time.Second)
	defer cancel()
	dsn, d := openScratchMigratedDBWithDSN(t, "rotation_history")
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := d.Exec(query, args...); err != nil {
			t.Fatal(err)
		}
	}
	// In all three cases the preflight must leave the ledger byte-for-byte
	// unchanged. Simulate other executable versions by varying the cloned
	// database's history, never by editing an embedded migration.
	check := func(want error) {
		t.Helper()
		before := readApplied(t, d)
		pg, err := OpenForSecretRotation(ctx, dsn)
		if pg != nil {
			pg.Close()
		}
		if !errors.Is(err, want) || (pg == nil) != (want != nil) {
			t.Fatalf("preflight = %v, want %v", err, want)
		}
		if err != nil && strings.Contains(err.Error(), "private-fixture") {
			t.Fatal("migration details exposed")
		}
		if !slices.Equal(before, readApplied(t, d)) {
			t.Fatal("preflight changed migration history")
		}
	}
	check(nil)
	matched, err := OpenForSecretRotation(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer matched.Close()
	applied := readApplied(t, d)
	last := applied[len(applied)-1]
	exec("INSERT INTO schema_migrations(version,name,checksum) VALUES($1,'private-fixture.sql','private-fixture')", last.version+1)
	check(ErrRotationMismatch)
	exec("DELETE FROM schema_migrations WHERE version=$1", last.version+1)
	exec("UPDATE schema_migrations SET checksum='private-fixture' WHERE version=$1", last.version)
	check(ErrRotationMismatch)
	exec("DELETE FROM schema_migrations WHERE version=$1", last.version)
	check(ErrRotationPending)
	// The previously checked handle cannot proceed after the ledger changes.
	exec("INSERT INTO settings(key,value) VALUES('auth.password_version','29') ON CONFLICT(key) DO UPDATE SET value='29'")
	_, _, err = matched.RotateSecretKey(ctx, bytes.Repeat([]byte{1}, 32), bytes.Repeat([]byte{2}, 32), true)
	if !errors.Is(err, ErrRotationPending) {
		t.Fatalf("expected locked recheck, got %v", err)
	}
	var current string
	if err := d.QueryRow("SELECT value FROM settings WHERE key='auth.password_version'").Scan(&current); err != nil || current != "29" {
		t.Fatalf("password version changed after failed recheck, err=%v", err)
	}
	check(ErrRotationPending)
	// scratchDSN reserves a name and cleanup without provisioning it.
	empty := scratchDSN(t, "rotation_empty")
	unavailable := func() {
		t.Helper()
		pg, err := OpenForSecretRotation(ctx, empty)
		if pg != nil {
			pg.Close()
		}
		if !errors.Is(err, ErrRotationUnavailable) || pg != nil {
			t.Fatalf("missing schema preflight: %v", err)
		}
	}
	unavailable()
	raw, err := sql.Open("pgx", empty)
	if err != nil {
		t.Fatal(err)
	}
	defer raw.Close()
	if raw.PingContext(ctx) == nil {
		t.Fatal("preflight provisioned a missing database")
	}
	// Explicitly provision the isolated fixture without running schema.sql.
	if err := ensureDatabase(empty); err != nil {
		t.Fatal("could not prepare empty database fixture")
	}
	unavailable()
	var missing bool
	if err := raw.QueryRowContext(ctx, "SELECT to_regclass('schema_migrations') IS NULL").Scan(&missing); err != nil || !missing {
		t.Fatal("empty database initialized by preflight")
	}
}
