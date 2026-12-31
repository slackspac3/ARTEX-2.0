package db

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
)

func openTimingUpgrade(t *testing.T, setup string) *DB {
	t.Helper()
	dsn := scratchDSN(t, "timing")
	old, err := openWithMigrations(dsn, numberedFiles(t))
	if err != nil {
		t.Fatal(err)
	}
	_, err = old.Exec(setup)
	old.Close()
	if err != nil {
		t.Fatal(err)
	}
	d, err := Open(dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = d.Close() })
	return d
}

func TestLLMTimingUpgradeWithActiveReader(t *testing.T) {
	dsn := scratchDSN(t, "timing_lock")
	d, err := openWithMigrations(dsn, numberedFiles(t))
	if err != nil {
		t.Fatal(err)
	}
	defer d.Close()
	upgrade := func() error {
		t.Helper()
		// Release the reader even if the migration loses its lock timeout.
		ctx, cancel := context.WithTimeout(t.Context(), 8*time.Second)
		defer cancel()
		reader, err := d.BeginTx(ctx, nil)
		if err != nil {
			t.Fatal(err)
		}
		defer reader.Rollback()
		if _, err := reader.Exec("SELECT 1 FROM llm_usage LIMIT 1"); err != nil {
			t.Fatal(err)
		}
		upgraded, err := Open(dsn)
		if err != nil {
			return err
		}
		upgraded.Close()
		return ctx.Err()
	}
	var pgErr *pgconn.PgError
	if err := upgrade(); !errors.As(err, &pgErr) || pgErr.Code != "55P03" {
		t.Fatalf("expected lock timeout adding the column, got %v", err)
	}
	var applied bool
	if err := d.QueryRow("SELECT EXISTS (SELECT FROM schema_migrations WHERE name='llm_usage_ttft.sql')").Scan(&applied); err != nil || applied {
		t.Fatalf("migration recorded after lock timeout: applied=%v err=%v", applied, err)
	}
	if _, err := d.Exec("ALTER TABLE llm_usage ADD COLUMN ttft_ms INTEGER, ADD COLUMN timing_workspace TEXT"); err != nil {
		t.Fatal(err)
	}
	if err := upgrade(); err != nil {
		t.Fatalf("prebuilt column must not wait for a reader: %v", err)
	}
}

func TestLLMTimingUpgradeMissingUsageTable(t *testing.T) {
	// The original table migration is already recorded and won't run again.
	d := openTimingUpgrade(t, "DROP TABLE llm_usage")
	if err := d.EnsureLLMUsageTable(); err != nil {
		t.Fatal(err)
	}
	ms := 23
	if err := d.InsertLLMUsage(&LLMUsage{Model: "restored", TTFTMs: &ms}); err != nil {
		t.Fatal(err)
	}
	var got int
	if err := d.QueryRow("SELECT ttft_ms FROM llm_usage WHERE model='restored'").Scan(&got); err != nil || got != 23 {
		t.Fatalf("first output after repair = %d ms, want 23 ms, err %v", got, err)
	}
}

func TestLLMTimingUpgradeAndRepair(t *testing.T) {
	d := openTimingUpgrade(t, `INSERT INTO llm_usage(model,latency_ms) VALUES ('old',400)`)
	for _, stage := range []string{"upgrade", "repair"} {
		if stage == "repair" {
			if _, err := d.Exec("ALTER TABLE llm_usage DROP COLUMN ttft_ms, DROP COLUMN timing_workspace"); err != nil {
				t.Fatal(err)
			}
			if err := d.EnsureLLMUsageTable(); err != nil {
				t.Fatal(err)
			}
		}
		ms := 0
		if err := d.InsertLLMUsage(&LLMUsage{Model: stage, TTFTMs: &ms}); err != nil {
			t.Fatal(err)
		}
		rows, _, err := d.RecentLLMTimings(t.Context(), 1, "", "")
		if err != nil {
			t.Fatal(err)
		}
		if len(rows) < 2 || rows[0].Model != stage || rows[0].TTFTMs == nil || *rows[0].TTFTMs != 0 {
			t.Fatalf("%s: missing measured zero", stage)
		}
		prior := rows[len(rows)-1]
		if prior.Model != "old" || prior.TTFTMs != nil || prior.LatencyMs == nil || *prior.LatencyMs != 400 {
			t.Fatalf("%s: prior row changed", stage)
		}
	}
}

func TestLLMTimingsWorkspaceBoundary(t *testing.T) {
	pg, err := Open(scratchDSN(t, "timing_scope"))
	if err != nil {
		t.Fatal(err)
	}
	defer pg.Close()
	for _, workspace := range []string{"", "blue", "green"} {
		if err := pg.InsertLLMUsage(&LLMUsage{TimingWorkspace: workspace, TaskID: "33", Model: "model-" + workspace}); err != nil {
			t.Fatal(err)
		}
	}
	check := func(space string, allowed bool) {
		t.Helper()
		for _, task := range []string{"", "33"} {
			got, _, err := pg.RecentLLMTimings(t.Context(), 1, task, space)
			if !allowed {
				if err == nil || got != nil {
					t.Fatal("access should fail when binding does not match")
				}
				continue
			}
			if err != nil || len(got) != 1 || got[0].Model != "model-"+space {
				t.Fatalf("unexpected timing sample for %q: rows %d, error %v", space, len(got), err)
			}
		}
	}
	check("", true)
	check("blue", false)
	if _, err = pg.Exec(`INSERT INTO assurance_workspace(workspace,tenant,client,audience) VALUES('blue','local','password','v1')`); err != nil {
		t.Fatal(err)
	}
	check("", false)
	check("green", false)
	check("blue", true)
	if _, err = pg.Exec(`UPDATE assurance_workspace SET client='enrolling'`); err != nil {
		t.Fatal(err)
	}
	check("blue", false)
	check("", false)
}
