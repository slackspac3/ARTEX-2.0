package db

import (
	"database/sql"
	"os"
	"testing"

	_ "github.com/jackc/pgx/v5/stdlib"
)

func TestPasswordHashUpgrade(t *testing.T) {
	dsn := os.Getenv("ARTEX_ASSURANCE_TEST_DSN")
	if dsn == "" {
		t.Skip("requires a disposable PostgreSQL database")
	}
	pool, err := sql.Open("pgx", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	pool.SetMaxOpenConns(1)
	d := DB{DB: pool}
	if _, err := pool.Exec(`CREATE TEMP TABLE users(id bigint, password_hash text, source text, disabled_at timestamptz, updated_at timestamptz);
	INSERT INTO users VALUES (1,'old','local',NULL,NULL),(2,'old','local',now(),NULL),(3,'old','external',NULL,NULL),(4,'changed','local',NULL,NULL)`); err != nil {
		t.Fatal(err)
	}
	for id, want := range map[int64]string{1: "new", 2: "old", 3: "old", 4: "changed"} {
		if err := d.UpgradePasswordHash(t.Context(), id, "old", "new"); err != nil {
			t.Fatal(err)
		}
		if err := d.UpgradePasswordHash(t.Context(), id, "old", "unexpected"); err != nil {
			t.Fatal(err)
		}
		var actual string
		if err := pool.QueryRow("SELECT password_hash FROM users WHERE id=$1", id).Scan(&actual); err != nil || actual != want {
			t.Fatal("concurrent change or account state was not preserved", err)
		}
	}
}
