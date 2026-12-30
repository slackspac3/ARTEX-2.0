package passwordstore

import (
	"encoding/base64"
	"strings"
	"testing"

	"golang.org/x/crypto/argon2"
	"golang.org/x/crypto/bcrypt"
)

func TestPasswordStorage(t *testing.T) {
	const text = "example password for storage tests"
	first, err := Hash(text)
	if err != nil {
		t.Fatal(err)
	}
	second, err := Hash(text)
	if err != nil || second == first {
		t.Fatal("distinct random salts required")
	}
	fields := strings.Split(first, "$")
	if len(fields) != 6 || fields[1] != "argon2id" || fields[2] != "v=19" || fields[3] != "m=65536,t=3,p=1" {
		t.Fatal("unexpected password profile")
	}
	salt, err := base64.RawStdEncoding.DecodeString(fields[4])
	if err != nil || len(salt) != 16 {
		t.Fatal("unexpected salt")
	}
	key := argon2.IDKey([]byte(text), salt, 3, 65536, 1, 32)
	if fields[5] != base64.RawStdEncoding.EncodeToString(key) {
		t.Fatal("PHC profile and stored key disagree")
	}
	if ok, upgrade := Verify(first, text); !ok || upgrade {
		t.Fatal("current verifier rejected")
	}
	if ok, upgrade := Verify(first, "wrong"); ok || upgrade {
		t.Fatal("incorrect password accepted")
	}
	if _, err := Hash("short"); err == nil {
		t.Fatal("short new password accepted")
	}
	if Derive(text, []byte{1}) != nil {
		t.Fatal("invalid salt accepted")
	}
	for _, invalid := range []string{"", first + "=", " " + first, strings.Replace(first, "65536", "99999", 1), strings.Replace(first, "v=19", "v=16", 1), strings.Replace(first, "p=1", "p=2", 1), strings.Replace(first, "t=3", "t=1", 1), first[:len(first)-1] + "!", prefix + strings.Repeat("A", 22) + "$" + strings.Repeat("A", 42) + "B"} {
		if ok, upgrade := Verify(invalid, text); ok || upgrade {
			t.Fatal("malformed PHC record accepted")
		}
	}
}

func TestPanelLegacyStorage(t *testing.T) {
	const text = "old-pass"
	hash, err := bcrypt.GenerateFromPassword([]byte(text), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	if ok, replacement := VerifyAndUpgrade(string(hash), "wrong"); ok || replacement != "" {
		t.Fatal("upgrade on failed authentication")
	}
	ok, replacement := VerifyAndUpgrade(string(hash), text)
	if !ok || !strings.HasPrefix(replacement, prefix) {
		t.Fatal("legacy upgrade missing")
	}
	if ok, renew := VerifyAndUpgrade(replacement, text); !ok || renew != "" {
		t.Fatal("upgraded verifier did not survive a second login")
	}
	if ok, _ := Verify(string(hash), strings.Repeat("a", 73)); ok {
		t.Fatal("oversized input accepted")
	}
}
