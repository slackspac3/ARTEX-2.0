package db

import (
	"context"
	"database/sql"
	"errors"
	"strings"
)

// These errors can reach administrative logs. Never include driver errors,
// connection strings or database-supplied migration names and checksums.
var (
	ErrRotationUnavailable = errors.New("cannot read the rotation migration history")
	ErrRotationMismatch    = errors.New("migration history does not match this executable")
	ErrRotationPending     = errors.New("this executable has unapplied migrations")
)

// OpenForSecretRotation connects to an existing database and verifies its
// migration ledger read-only. Normal Open provisions, migrates and seeds a
// database, which would turn an emergency key change into an upgrade.
func OpenForSecretRotation(ctx context.Context, dsn string) (*DB, error) {
	if strings.TrimSpace(dsn) == "" {
		return nil, ErrRotationUnavailable
	}
	pool, err := sql.Open("pgx", withConnectTimeout(dsn, StartupConnectTimeout()))
	if err != nil {
		return nil, ErrRotationUnavailable
	}
	tx, err := pool.BeginTx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		pool.Close()
		return nil, ErrRotationUnavailable
	}
	err = checkRotationSchema(ctx, tx)
	if rollbackErr := tx.Rollback(); err != nil || rollbackErr != nil {
		pool.Close()
		if err != nil {
			return nil, err
		}
		return nil, ErrRotationUnavailable
	}
	return &DB{DB: pool}, nil
}

func checkRotationSchema(ctx context.Context, tx *sql.Tx) error {
	plan, err := loadEmbeddedMigrations()
	if err != nil {
		return ErrRotationUnavailable
	}
	history, err := readMigrationHistory(ctx, tx)
	if err != nil {
		return ErrRotationUnavailable
	}
	pending, err := pendingMigrations(plan, history)
	if err != nil {
		return ErrRotationMismatch
	}
	if len(pending) > 0 {
		return ErrRotationPending
	}
	return nil
}
