package sandbox

// PreservesDomainExclusion compares the two stored matching keys with the
// keys SetDeny would actually install. It never changes a live policy. Do
// not return parser diagnostics here: they may contain a private pattern.
func PreservesDomainExclusion(rule DenyRule, whole, perLabel string) bool {
	var candidate EgressPolicy
	if whole == "" || perLabel == "" || candidate.SetDeny([]DenyRule{rule}) != nil || len(candidate.denyDomains) != 1 {
		return false
	}
	entry := candidate.denyDomains[0]
	return entry.rule.Kind == rule.Kind && entry.rule.Pattern == whole && entry.patternPerLabel == perLabel
}
