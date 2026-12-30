package server

import (
	"encoding/hex"
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

func TestSetupWindow(t *testing.T) {
	start := time.Now()
	expiry := start.Add(setupWindow)
	if !validSetupToken("ok", "ok", expiry, start.Add(time.Hour-time.Second)) ||
		validSetupToken("ok", "ok", expiry, start.Add(time.Hour)) ||
		validSetupToken("ok", "ok", time.Time{}, start) ||
		validSetupToken("no", "ok", expiry, start) || validSetupToken("", "", expiry, start) {
		t.Fatal("setup must require a matching, active credential for one hour only")
	}
}

func TestPrivateSetupFile(t *testing.T) {
	dir := t.TempDir()
	first, path, err := writeSetupToken(dir)
	if err != nil {
		t.Fatal(err)
	}
	if raw, err := hex.DecodeString(first); err != nil || len(raw) != 16 {
		t.Fatal("invalid setup credential format")
	}
	if path != filepath.Join(dir, "setup.token") {
		t.Fatal("unexpected location")
	}
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if runtime.GOOS != "windows" && info.Mode().Perm() != 0600 {
		t.Fatalf("unsafe setup permissions %v", info.Mode())
	}
	next, newPath, err := writeSetupToken(dir)
	if err != nil || next == first || newPath != path {
		t.Fatal("restart did not renew setup credential", err)
	}
	if contents, err := os.ReadFile(path); err != nil || string(contents) != next+"\n" {
		t.Fatal("incorrect file contents")
	}
	if files, err := os.ReadDir(dir); err != nil || len(files) != 1 {
		t.Fatal("unexpected credential artifacts")
	}
	if token, _, err := writeSetupToken(filepath.Join(dir, "missing")); err == nil || token != "" {
		t.Fatal("credential issued without a private file")
	}
}
