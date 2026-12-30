package assurance

import (
	"bytes"
	"encoding/json"
	"os"
	"strings"
	"testing"
	"time"
)

func TestGeneratedSetupFile(t *testing.T) {
	s := Service{cfg: config(t)}
	path := s.cfg.BootstrapFile
	if _, err := GenerateSetup(path, "not valid"); err == nil {
		t.Fatal("invalid workspace")
	}
	if _, err := s.readSetup(); err == nil {
		t.Fatal("missing verifier accepted")
	}
	code, err := GenerateSetup(path, s.space())
	if err != nil || len(code) != 43 {
		t.Fatal("generate setup", err)
	}
	raw, err := os.ReadFile(path)
	if err != nil || bytes.Contains(raw, []byte(code)) {
		t.Fatal("setup code leaked or missing file", err)
	}
	if _, err := GenerateSetup(path, s.space()); err == nil {
		t.Fatal("overwrote existing verifier")
	}
	v, err := s.readSetup()
	if err != nil || !bytes.Equal(v.Verifier, passwordHash(code, v.Salt)) || time.Until(v.Expires) < 59*time.Minute {
		t.Fatal("verifier unusable", err)
	}
	s.cfg.Workspace = "different"
	if _, err := s.readSetup(); err == nil {
		t.Fatal("verifier for another workspace accepted")
	}
	s.cfg.Workspace = v.Workspace
	for _, expiry := range []time.Time{time.Now().Add(-time.Minute), time.Now().Add(2 * time.Hour)} {
		v.Expires = expiry
		raw, err := json.Marshal(v)
		if err != nil || os.WriteFile(path, raw, 0600) != nil {
			t.Fatal("bad test input")
		}
		if _, err := s.readSetup(); err == nil {
			t.Fatal("invalid window accepted")
		}
	}
}

func TestSetupExpiryAndReplay(t *testing.T) {
	db, run := accountTestStore(t)
	h := openAccountTest(t, db, true)
	initial := func() bool {
		w := h.request(nil, "GET", "assurance/access", "", 200)
		return strings.Contains(w.Body.String(), `"setupRequired":true`)
	}
	if !initial() {
		t.Fatal("missing first-use screen")
	}
	run("UPDATE assurance_accounts SET setup_expires_at=now()-interval '1 second'")
	h.post(nil, "login", map[string]string{"username": "admin", "password": firstPassword, "newPassword": adminPassword}, 401)
	replacement := makeVerifier(h.service.space(), changedPassword)
	raw, err := json.Marshal(replacement)
	if err != nil || os.WriteFile(h.service.cfg.BootstrapFile, raw, 0600) != nil {
		t.Fatal("replacement missing")
	}
	if err = h.service.bind(t.Context()); err != nil {
		t.Fatal(err)
	}
	h.post(nil, "login", map[string]string{"username": "admin", "password": firstPassword, "newPassword": adminPassword}, 401)
	h.login("admin", changedPassword, adminPassword)
	if initial() {
		t.Fatal("setup still advertised")
	}
	if err = h.service.bind(t.Context()); err != nil {
		t.Fatal(err)
	}
	h.post(nil, "login", map[string]string{"username": "admin", "password": changedPassword, "newPassword": firstPassword}, 401)
	var salt, verifier []byte
	err = db.QueryRow("SELECT salt,verifier FROM assurance_accounts WHERE username='admin' AND setup_expires_at IS NULL").Scan(&salt, &verifier)
	if err != nil || bytes.Equal(salt, replacement.Salt) || bytes.Equal(verifier, replacement.Verifier) || !bytes.Equal(verifier, passwordHash(adminPassword, salt)) {
		t.Fatal("setup verifier not replaced", err)
	}
}
