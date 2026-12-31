package server

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"strings"
)

var errScopeRequest = errors.New("scope and approval requests require one JSON object with unique, supported fields")

// Only permission-changing requests use this stricter boundary. A client must
// never mistake a discarded service, protocol or port field for a restriction.
// The caller retains the existing endpoint-specific body size limit.
func decodePermissionJSON(body io.Reader, dst any) error {
	raw, err := io.ReadAll(body)
	if err != nil {
		return err
	}
	raw = bytes.TrimSpace(raw)
	if len(raw) == 0 || raw[0] != '{' {
		return errScopeRequest
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	if !uniquePermissionFields(dec, 0) {
		return errScopeRequest
	}
	if _, err := dec.Token(); err != io.EOF {
		return errScopeRequest
	}
	dec = json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return errScopeRequest
	}
	return nil
}

// encoding/json accepts duplicate fields, including case variants. Check
// nested scope arrays too, before any conversion to a host or a network.
func uniquePermissionFields(dec *json.Decoder, depth int) bool {
	if depth > 4 {
		return false
	}
	token, err := dec.Token()
	if err != nil {
		return false
	}
	delim, ok := token.(json.Delim)
	if !ok {
		return true
	}
	seen := map[string]bool{}
	for dec.More() {
		if delim == '{' {
			key, err := dec.Token()
			field, ok := key.(string)
			if err != nil || !ok {
				return false
			}
			keyLower := strings.ToLower(field)
			if seen[keyLower] {
				return false
			}
			seen[keyLower] = true
		}
		if !uniquePermissionFields(dec, depth+1) {
			return false
		}
	}
	_, err = dec.Token()
	return err == nil
}
