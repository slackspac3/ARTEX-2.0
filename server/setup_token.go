package server

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"os"
	"path/filepath"
	"time"
)

const setupWindow = time.Hour

func validSetupToken(got, expected string, expires, now time.Time) bool {
	return expected != "" && now.Before(expires) && subtle.ConstantTimeCompare([]byte(got), []byte(expected)) == 1
}

// Renew the setup credential only in the existing private key directory.
// A fresh file plus rename avoids following or truncating an existing link.
// Do not write the token to standard output, service logs or API responses.
func writeSetupToken(dir string) (token, path string, err error) {
	if dir == "" {
		return "", "", errors.New("missing key directory")
	}
	path = filepath.Join(dir, "setup.token")
	tmp := filepath.Join(dir, ".setup-"+rand.Text())
	file, err := newSetupFile(tmp)
	if err != nil {
		return "", "", err
	}
	defer os.Remove(tmp)
	var raw [16]byte
	rand.Read(raw[:])
	token = hex.EncodeToString(raw[:])
	_, err = file.WriteString(token + "\n")
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return "", "", err
	}
	if err = os.Rename(tmp, path); err != nil {
		return "", "", err
	}
	return token, path, nil
}
