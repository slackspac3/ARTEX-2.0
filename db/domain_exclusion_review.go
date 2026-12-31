package db

import (
	"errors"
	"fmt"

	"github.com/Autumn-27/artex/sandbox"
)

// ReviewStoredDomainExclusions checks each active domain block before the
// policy is used, including historical rows and restored data. Compare both
// original matching keys, not just the usual ASCII spelling. Never rewrite
// an exact rule as a suffix or fuzzy rule to satisfy today's validator.
//
// Report only known kind names and counts. Patterns, notes, identifiers and
// validation errors may contain private engagement information.
func ReviewStoredDomainExclusions(rules []AssetInterceptRule) error {
	var single, malformed, incompatible int
	var first string
	for _, r := range rules {
		if !r.Enabled || r.Action == "allow" {
			continue
		}
		var projected string
		var err error
		raw := r.Pattern
		switch r.Kind {
		case "exact_domain":
			projected, err = ValidInterceptDomain(raw)
		case "domain_suffix":
			projected, err = ValidDomainSuffixPattern(raw)
			raw = domainSuffixDomain(raw)
		case "fuzzy_domain":
			projected, err = ValidFuzzyDomainPattern(raw)
		default:
			continue
		}
		switch {
		case errors.Is(err, errSingleLabel):
			single++
		case err != nil:
			malformed++
		case !sandbox.PreservesDomainExclusion(sandbox.DenyRule{Kind: r.Kind, Pattern: projected},
			CanonicalInterceptDomain(raw), canonicalInterceptDomainPerLabel(raw)):
			incompatible++
		default:
			continue
		}
		if first == "" {
			first = r.Kind
		}
	}
	if first == "" {
		return nil
	}
	return fmt.Errorf("domain exclusion review required (first kind %s): %d single-label, %d malformed, %d incompatible", first, single, malformed, incompatible)
}
