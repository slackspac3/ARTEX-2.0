//go:build rotationfixture && linux

package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"github.com/Autumn-27/artex/db"
)

// This exact URL is created inside the detached CI container. The test
// package adds its own suffix before any fixture code runs.
var fixtureDB = regexp.MustCompile(`^postgres://postgres:[a-f0-9]{64}@127\.0\.0\.1:5432/artextest_cmd_artex\?sslmode=disable$`)

// Exercise the shell-to-Go maintenance boundary without starting the panel.
// The subprocess accepts only the two maintenance calls used by the script.
func TestRotationMaintenanceFixture(t *testing.T) {
	if os.Getenv("ROTATION_DISPOSABLE") != "yes" {
		t.Skip("synthetic test only")
	}
	if os.Getenv("ROTATION_CALLBACK") == "yes" {
		if !fixtureDB.MatchString(os.Getenv("ROTATION_CALLBACK_DSN")) {
			os.Exit(7)
		}
		t.Setenv("ARTEX_PG_DSN", os.Getenv("ROTATION_CALLBACK_DSN"))
		if len(os.Args) < 5 {
			os.Exit(7)
		}
		tail := os.Args[4:]
		if len(tail) == 1 && tail[0] == "-check-rotation" {
			os.Exit(runRotateSecrets("", "", true))
		}
		if len(tail) == 5 && tail[0] == "-rotate-secrets" && tail[1] == "-rotate-old-secret-file" && tail[3] == "-rotate-new-secret-file" {
			os.Exit(runRotateSecrets(tail[2], tail[4], false))
		}
		os.Exit(7)
	}
	dsn := os.Getenv("ARTEX_PG_DSN")
	if !fixtureDB.MatchString(dsn) {
		t.Fatal("refused nonfixture endpoint")
	}
	t.Setenv("ROTATION_CALLBACK_DSN", dsn)
	d, err := db.Open(dsn)
	if err != nil {
		t.Fatal("synthetic fixture init failed")
	}
	defer d.Close()
	temp := t.TempDir()
	dir := filepath.Join(temp, "keys")
	if err := os.Mkdir(dir, 0700); err != nil {
		t.Fatal(err)
	}
	if err := d.InitSecrets(dir); err != nil {
		t.Fatal("fixture key setup")
	}
	current := func() string {
		p, e := os.ReadFile(filepath.Join(dir, "secret.key"))
		if e != nil {
			t.Fatal("read key")
		}
		return string(p)
	}
	before := current()
	wrapper := filepath.Join(temp, "rota-helper")
	if err := os.WriteFile(wrapper, []byte("#!/bin/bash\nexport ROTATION_CALLBACK=yes\nexec /suite.test -test.run '^TestRotationMaintenanceFixture$' -- \"$@\"\n"), 0700); err != nil {
		t.Fatal(err)
	}
	action := func(check bool, expect int) {
		args := []string{"../../scripts/rotate-secrets.sh", "--artex-bin", wrapper, "--key-dir", dir}
		if check {
			args = append(args, "--check")
		}
		c := exec.Command("bash", args...)
		b, err := c.CombinedOutput()
		if c.ProcessState == nil || c.ProcessState.ExitCode() != expect || (err == nil) != (expect == 0) {
			t.Fatalf("rotation helper did not return expected status %d", expect)
		}
		if strings.Contains(string(b), dsn) || strings.Contains(string(b), strings.TrimSpace(before)) {
			t.Fatal("secret leaked")
		}
	}
	action(true, 0)
	if current() != before {
		t.Fatal("read-only changed file")
	}
	mutate := func(q string) {
		if _, e := d.Exec(q); e != nil {
			t.Fatal("fixture mutation")
		}
	}
	mutate("insert into schema_migrations(version,name,checksum) select max(version)+1,'future.sql','fixture' from schema_migrations")
	action(false, 3)
	if current() != before {
		t.Fatal("mismatch changed key")
	}
	mutate("delete from schema_migrations where name='future.sql'")
	action(false, 0)
	if current() == before {
		t.Fatal("new key missing")
	}
	if err := d.InitSecrets(dir); err != nil {
		t.Fatal("could not reopen")
	}
	after := current()
	mutate("delete from schema_migrations where version=(select max(version) from schema_migrations)")
	action(false, 4)
	if current() != after {
		t.Fatal("pending migration changed key")
	}
}
