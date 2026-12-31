package server

import (
	"net"
	"net/url"
	"strconv"
	"strings"
	"unicode"

	"github.com/Autumn-27/artex/db"
)

func isDisallowedGoalHost(host string) bool {
	h := db.DomainKey(host)
	return h == "" ||
		h == "localhost" ||
		strings.HasSuffix(h, ".localhost") ||
		h == "localdomain" ||
		strings.HasSuffix(h, ".localdomain")
}

// extractURLPathSuffix extracts an optional contiguous /path?query suffix
// immediately following a bare host[:port] or ip[:port] token.
func extractURLPathSuffix(rest string) string {
	if !strings.HasPrefix(rest, "/") {
		return ""
	}
	end := len(rest)
	for i, r := range rest {
		if unicode.IsSpace(r) || r == '\'' || r == '"' || r == '`' {
			end = i
			break
		}
	}
	suffix := trimURLTail(rest[:end])
	if !strings.HasPrefix(suffix, "/") {
		return ""
	}
	return suffix
}

// isCIDRSuffix reports whether rest starts with a CIDR prefix length such as
// "/24" or "/128" (and not an endpoint path such as "/login" or "/2026/app").
func isCIDRSuffix(rest string, hasPort bool) bool {
	if hasPort || !strings.HasPrefix(rest, "/") {
		return false
	}
	after := rest[1:]
	n := 0
	for n < len(after) && after[n] >= '0' && after[n] <= '9' {
		n++
	}
	if n == 0 || n > 3 {
		return false
	}
	// If followed by another path segment or identifier rune, it is a path, not a CIDR.
	if n < len(after) {
		next := after[n]
		if next == '/' || next == '-' || next == '_' || (next >= 'a' && next <= 'z') || (next >= 'A' && next <= 'Z') {
			return false
		}
	}
	bits, err := strconv.Atoi(after[:n])
	return err == nil && bits >= 0 && bits <= 128
}

type goalTargetCandidate struct {
	start      int
	kind       string
	value      string
	targetURL  string
	disallowed bool
}

// Parsing goal text is descriptive. It must never create an approval.
// parseInitialGoalTarget extracts at most one primary exact-host target from
// an operator-submitted task Goal, selecting whichever target form appears
// earliest in the Goal text. It intentionally rejects wildcards, CIDR ranges,
// loopback aliases, and secondary targets in pasted text, and skips email
// addresses and Android package identifiers.
func parseInitialGoalTarget(goal string, appScopes map[string]bool, androidTask bool) (kind, value, targetURL string, ok bool) {
	goal = strings.TrimSpace(goal)
	if goal == "" {
		return "", "", "", false
	}

	var best *goalTargetCandidate
	consider := func(c goalTargetCandidate) {
		if best == nil || c.start < best.start {
			cp := c
			best = &cp
		}
	}

	urlRanges := reURL.FindAllStringIndex(goal, -1)
	overlapsURL := func(start, end int) bool {
		for _, r := range urlRanges {
			if start < r[1] && end > r[0] {
				return true
			}
		}
		return false
	}

	if len(urlRanges) > 0 {
		r := urlRanges[0]
		m := trimURLTail(goal[r[0]:r[1]])
		u, err := url.Parse(m)
		if err != nil || u.Host == "" {
			consider(goalTargetCandidate{start: r[0], disallowed: true})
		} else {
			scheme := strings.ToLower(u.Scheme)
			host := strings.ToLower(strings.TrimSuffix(u.Hostname(), "."))
			switch {
			case (scheme != "http" && scheme != "https") || strings.ContainsAny(u.Host, "* \t\r\n") || host == "":
				consider(goalTargetCandidate{start: r[0], disallowed: true})
			case net.ParseIP(host) != nil:
				consider(goalTargetCandidate{start: r[0], kind: "ip", value: host, targetURL: m})
			case strings.ContainsAny(host, ":%") || isDisallowedGoalHost(host) || appScopes[host]:
				consider(goalTargetCandidate{start: r[0], disallowed: true})
			default:
				consider(goalTargetCandidate{start: r[0], kind: "subdomain", value: host, targetURL: m})
			}
		}
	}

	for _, idx := range reIPPort.FindAllStringSubmatchIndex(maskIPv4PrefixedHosts(goal), -1) {
		if overlapsURL(idx[0], idx[1]) {
			continue
		}
		host := goal[idx[2]:idx[3]]
		if net.ParseIP(host) == nil {
			continue
		}
		portStr := ""
		if idx[4] >= 0 && idx[5] >= 0 {
			portStr = goal[idx[4]:idx[5]]
		}
		rest := goal[idx[1]:]
		if isCIDRSuffix(rest, portStr != "") {
			consider(goalTargetCandidate{start: idx[0], disallowed: true})
			break
		}
		port := portOr(portStr, 80)
		scheme := schemeForPort(port)
		u := scheme + "://" + host
		if !(scheme == "https" && port == 443) && !(scheme == "http" && port == 80) {
			u += ":" + strconv.Itoa(port)
		}
		u += extractURLPathSuffix(rest)
		consider(goalTargetCandidate{start: idx[0], kind: "ip", value: host, targetURL: u})
		break
	}

	for _, idx := range reDomain.FindAllStringSubmatchIndex(goal, -1) {
		if overlapsURL(idx[0], idx[1]) {
			continue
		}
		hostStart, hostEnd := idx[2], idx[3]
		before := goal[:hostStart]
		if strings.HasSuffix(before, "*.") {
			consider(goalTargetCandidate{start: hostStart - 2, disallowed: true})
			break
		}
		if strings.HasSuffix(before, "@") || strings.HasSuffix(before, ".") {
			continue
		}
		host := strings.ToLower(goal[hostStart:hostEnd])
		portStr := ""
		if idx[4] >= 0 && idx[5] >= 0 {
			portStr = goal[idx[4]:idx[5]]
		}
		if isExcludedDomainCandidate(goal, hostStart, hostEnd, host, portStr, appScopes, androidTask) {
			continue
		}
		if isDisallowedGoalHost(host) {
			consider(goalTargetCandidate{start: hostStart, disallowed: true})
			break
		}
		scheme := "https"
		port := 443
		if portStr != "" {
			port = portOr(portStr, 443)
			scheme = schemeForPort(port)
		}
		u := scheme + "://" + host
		if !(scheme == "https" && port == 443) && !(scheme == "http" && port == 80) {
			u += ":" + strconv.Itoa(port)
		}
		u += extractURLPathSuffix(goal[idx[1]:])
		consider(goalTargetCandidate{start: hostStart, kind: "subdomain", value: host, targetURL: u})
		break
	}

	if best == nil || best.disallowed {
		return "", "", "", false
	}
	return best.kind, best.value, best.targetURL, true
}
