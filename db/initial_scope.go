package db

import (
	"net"
	"strings"
	"unicode"

	"github.com/Autumn-27/artex/sandbox"
	"golang.org/x/net/publicsuffix"
)

// normalizeInitialGoalHost lower-cases host and drops every outer dot and space:
// later consumers strip some of them, so the guard strips all of them.
func normalizeInitialGoalHost(host string) string {
	return strings.TrimFunc(strings.ToLower(host), func(r rune) bool {
		return r == '.' || unicode.IsSpace(r)
	})
}

// IsPublicSuffixHost reports whether host is itself a public suffix (com,
// co.uk, github.io) or the parent of a wildcard rule (ck, kawasaki.jp): a scope
// row for it would cover every name under it. An IP address and an unlisted
// single label (a lab host name) are not suffixes; a single label that is a real
// TLD (app, dev) is one.
//
// This classifier does not grant permission for any host.
func IsPublicSuffixHost(host string) bool {
	h := normalizeInitialGoalHost(host)
	if h == "" || net.ParseIP(h) != nil {
		return false
	}
	// The list holds punycode names. The mapping can also turn a Unicode full
	// stop into an outer dot.
	h = strings.Trim(sandbox.ScopeDomainASCII(h), ".")
	suf, icann := publicsuffix.PublicSuffix(h)
	if suf == h && (icann || strings.Contains(suf, ".")) {
		return true
	}
	// A wildcard rule (*.ck, *.kawasaki.jp) makes every label under h a suffix.
	probe := "_." + h
	suf, _ = publicsuffix.PublicSuffix(probe)
	return suf == probe
}

func isDisallowedInitialGoalHost(host string) bool {
	h := normalizeInitialGoalHost(host)
	return h == "" ||
		h == "localhost" ||
		strings.HasSuffix(h, ".localhost") ||
		h == "localdomain" ||
		strings.HasSuffix(h, ".localdomain") ||
		IsPublicSuffixHost(h)
}

// SeedInitialGoalOperatorScope is retained for older callers. Goals can
// describe a service, a path or a reference outside the authorised scope.
// No free-text goal establishes permission for a whole host.
//
// Deprecated: Goal-derived operator approvals are disabled.
func (*AssetStore) SeedInitialGoalOperatorScope(_ int64, _, _, _, _ string) (bool, error) {
	return false, nil
}
