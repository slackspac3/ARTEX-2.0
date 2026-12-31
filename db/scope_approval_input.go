package db

import (
	"errors"
	"net/netip"
	"strings"
	"unicode"
)

var errServiceScope = errors.New("service restrictions cannot be applied to host-wide scope")

// Validate original input at the write boundary. Inventory parsers can extract
// hosts from URLs or host:port pairs, but doing that for a grant discards the
// service limit. A valid bare IPv6 address or IP prefix has its own syntax.
func serviceQualifiedScope(kind, raw string) bool {
	v := strings.TrimSpace(raw)
	switch strings.ToLower(strings.TrimSpace(kind)) {
	case "keyword", "icp", "app", "company":
		return false
	case "service", "endpoint", "url", "port", "protocol", "host_port":
		return true
	case "":
		// Untyped labels with ordinary spaces classify as keywords, never
		// as network entries. URLs are the exception in ParseAutoScopeLine.
		if strings.IndexFunc(v, unicode.IsSpace) >= 0 && !strings.Contains(v, "://") {
			return false
		}
	case "domain", "root_domain", "subdomain", "exact_host":
		return restrictedHostSyntax(v) || strings.IndexFunc(v, unicode.IsSpace) >= 0
	}
	if a, err := netip.ParseAddr(v); err == nil && a.Zone() == "" {
		return false
	}
	if _, err := netip.ParsePrefix(v); err == nil {
		return false
	}
	return restrictedHostSyntax(v)
}

func restrictedHostSyntax(v string) bool {
	return strings.ContainsAny(v, ":/?#@\\%[]：／？＃＠＼％［］")
}
