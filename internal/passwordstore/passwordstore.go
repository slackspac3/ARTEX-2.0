// Package passwordstore provides the common local account password policy,
// fixed Argon2id profile and compatibility reader for panel accounts.
package passwordstore

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"strings"
	"unicode"
	"unicode/utf8"

	"golang.org/x/crypto/argon2"
	"golang.org/x/crypto/bcrypt"
)

const (
	MinCharacters = 15
	MaxBytes      = 72
	SaltBytes     = 16
	keyBytes      = 32
	prefix        = "$argon2id$v=19$m=65536,t=3,p=1$"
)

// Keep the two local account stores within one process-wide allocation
// budget. Each Argon2id derivation uses 64 MiB of working memory.
var workers = make(chan struct{}, 2)

// Valid applies only to newly chosen passwords. A successful legacy sign-in
// may upgrade storage before the person changes their password.
func Valid(password string) bool {
	return len(password) <= MaxBytes && utf8.ValidString(password) &&
		utf8.RuneCountInString(password) >= MinCharacters &&
		strings.TrimSpace(password) != "" && strings.IndexFunc(password, unicode.IsControl) < 0
}

// Derive is for stores with their own fixed-length salt and verifier columns.
// The only supported salt length is SaltBytes. A malformed salt returns nil.
func Derive(password string, salt []byte) []byte {
	if len(salt) != SaltBytes {
		return nil
	}
	workers <- struct{}{}
	defer func() { <-workers }()
	return argon2.IDKey([]byte(password), salt, 3, 64*1024, 1, keyBytes)
}

func encode(password string) string {
	var salt [SaltBytes]byte
	rand.Read(salt[:])
	key := Derive(password, salt[:])
	return prefix + base64.RawStdEncoding.EncodeToString(salt[:]) + "$" + base64.RawStdEncoding.EncodeToString(key)
}

// Hash stores a newly chosen password as a versioned PHC string.
func Hash(password string) (string, error) {
	if !Valid(password) {
		return "", errors.New("password does not meet local account requirements")
	}
	return encode(password), nil
}

// Verify accepts only the exact PHC profile above and previously supported
// bcrypt records. Stored parameters never control an Argon2 allocation.
func Verify(encoded, password string) (ok, needsUpgrade bool) {
	if len(password) == 0 || len(password) > MaxBytes {
		return false, false
	}
	if len(encoded) == 60 && (strings.HasPrefix(encoded, "$2a$") || strings.HasPrefix(encoded, "$2b$") || strings.HasPrefix(encoded, "$2y$")) {
		// The panel wrote cost 10. Bound CPU even for a malformed stored cost.
		cost, err := bcrypt.Cost([]byte(encoded))
		if err != nil || cost > 14 {
			return false, false
		}
		workers <- struct{}{}
		defer func() { <-workers }()
		match := bcrypt.CompareHashAndPassword([]byte(encoded), []byte(password)) == nil
		return match, match
	}
	if len(encoded) != len(prefix)+22+1+43 || !strings.HasPrefix(encoded, prefix) {
		return false, false
	}
	s, k, ok := strings.Cut(encoded[len(prefix):], "$")
	if !ok || len(s) != 22 || len(k) != 43 {
		return false, false
	}
	b64 := base64.RawStdEncoding.Strict()
	salt, err := b64.DecodeString(s)
	if err != nil || len(salt) != SaltBytes {
		return false, false
	}
	tag, err := b64.DecodeString(k)
	if err != nil || len(tag) != keyBytes {
		return false, false
	}
	return subtle.ConstantTimeCompare(Derive(password, salt), tag) == 1, false
}

// VerifyAndUpgrade returns a replacement only after a successful legacy
// verification. Persist it with a comparison against the exact old hash.
func VerifyAndUpgrade(encoded, password string) (bool, string) {
	ok, upgrade := Verify(encoded, password)
	if !upgrade {
		return ok, ""
	}
	return true, encode(password)
}

// CheckMissing charges an ordinary verification's work for unknown users.
// No comparison to a valid account or default password is possible.
func CheckMissing(password string) {
	if len(password) == 0 || len(password) > MaxBytes {
		return
	}
	Derive(password, make([]byte, SaltBytes))
}
