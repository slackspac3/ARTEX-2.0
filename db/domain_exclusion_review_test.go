package db

import (
	"reflect"
	"strings"
	"testing"

	"github.com/Autumn-27/artex/sandbox"
)

func TestStoredDomainExclusionReview(t *testing.T) {
	t.Parallel()
	// Exercise the two independent comparators without any DNS or transport.
	// A matching legacy example is not permission to convert the rule.
	for _, tc := range []struct {
		kind, pattern, hit, miss string
		review                   bool
	}{
		{"exact_domain", "Archive.", "archive", "sub.archive", true},
		{"domain_suffix", "*.Archive.", "sub.archive", "notarchive", true},
		{"domain_suffix", ".Archive", "archive", "archive.test", true},
		{"exact_domain", "BÜCHER", "xn--bcher-kva", "sub.xn--bcher-kva", true},
		{"domain_suffix", "*.BÜCHER.", "_audit.xn--bcher-kva", "notbücher", true},
		{"exact_domain", "BÜCHER.test.", "xn--bcher-kva.test", "sub.bücher.test", false},
		{"domain_suffix", "*.BÜCHER.test.", "_audit.xn--bcher-kva.test", "notbücher.test", false},
		{"domain_suffix", ".audit.test", "archive.audit.test", "notaudit.test", false},
		{"fuzzy_domain", "archive", "myarchive.test", "other.test", false},
		{"fuzzy_domain", ".audit", "one.audit", "one.notaudit", false},
	} {
		t.Run(tc.kind+"/"+tc.pattern, func(t *testing.T) {
			r := rule(tc.kind, tc.pattern, true)
			stored := []AssetInterceptRule{r}
			err := ReviewStoredDomainExclusions(stored)
			if (err != nil) != tc.review || (tc.review && !strings.Contains(err.Error(), "1 single-label")) {
				t.Fatalf("review=%v, want hold=%t", err, tc.review)
			}
			if stored[0] != r {
				t.Fatal("review changed a stored exclusion")
			}
			p, err := sandbox.NewEgressPolicy("comparison", []string{tc.hit, tc.miss}, nil, nil)
			if err != nil || !p.HostInScope(tc.hit) || !p.HostInScope(tc.miss) {
				t.Fatal("comparison fixture is invalid")
			}
			if err := p.SetDeny([]sandbox.DenyRule{{Kind: tc.kind, Pattern: tc.pattern}}); err != nil {
				t.Fatal(err)
			}
			for host, expected := range map[string]bool{tc.hit: true, tc.miss: false} {
				_, _, match := MatchAssetInterceptRules(stored, []string{host}, nil, nil)
				if match != expected || p.HostInScope(host) == expected {
					t.Fatalf("unexpected exclusion decision for %s", host)
				}
				if gate := EvaluateAssetGate(stored, nil, []string{host}, nil, nil); gate.Allowed == (expected || tc.review) {
					t.Fatalf("asset decision for %s did not preserve the exclusion or hold", host)
				}
			}
		})
	}

	rules := []AssetInterceptRule{
		rule("exact_domain", "confidential", true),
		rule("domain_suffix", "*.CONFIDENTIAL.", true),
		rule("domain_suffix", "confidential..test", true),
		rule("fuzzy_domain", "confidential/test", true),
		rule("exact_domain", "disabled", false),
		{Kind: "domain_suffix", Pattern: "unused", Action: "allow", Enabled: true},
	}
	rules[0].Note = "private note"
	err := ReviewStoredDomainExclusions(rules)
	if err == nil || !strings.Contains(err.Error(), "2 single-label, 1 malformed, 1 incompatible") ||
		strings.Contains(strings.ToLower(err.Error()), "confidential") || strings.Contains(err.Error(), "private note") {
		t.Fatal("review counts or error redaction are incorrect")
	}
	if err := ReviewStoredDomainExclusions(rules[4:]); err != nil {
		t.Fatal("a disabled rule or allow rule caused a hold")
	}
	// A second canonicalisation that loses either comparison form must fail.
	if sandbox.PreservesDomainExclusion(sandbox.DenyRule{Kind: "exact_domain", Pattern: "x.test"}, "x.test", "other.test") ||
		sandbox.PreservesDomainExclusion(sandbox.DenyRule{Kind: "exact_domain", Pattern: "x.test"}, "other.test", "x.test") {
		t.Fatal("changed domain matching key accepted")
	}
}

func TestStoredDomainExclusionsAcrossUpgrade(t *testing.T) {
	t.Parallel()
	dsn, old := openScratchWith(t, "old_exclusions", openBeforeReporting)
	task, err := old.CreateTaskWithOptions("exclusions", "fixture", TaskCreateOptions{})
	if err != nil {
		t.Fatal(err)
	}
	exact, err := old.CreateAssetInterceptRule("exact_domain", "Archive.", "private global", true)
	if err != nil {
		t.Fatal(err)
	}
	suffix, err := old.Assets().CreateTaskInterceptRule(task.ID, "block", "domain_suffix", "*.BÜCHER.", "private task", true)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := old.Assets().CreateTaskInterceptRule(task.ID, "block", "exact_domain", "disabled", "", false); err != nil {
		t.Fatal(err)
	}
	check := func(d *DB) []AssetInterceptRule {
		t.Helper()
		global, err := d.ListAssetInterceptRules()
		if err != nil {
			t.Fatal(err)
		}
		blocks, _, err := d.Assets().TaskInterceptRulesSplit(task.ID)
		if err != nil || len(blocks) != 2 {
			t.Fatal("expected both task exclusion rows")
		}
		rows := append(global, blocks...)
		if err := ReviewStoredDomainExclusions(rows); err == nil || !strings.Contains(err.Error(), "2 single-label, 0 malformed, 0 incompatible") {
			t.Fatal("unexpected exclusion review counts")
		}
		for host, want := range map[string]AssetInterceptRule{"archive": exact, "_audit.xn--bcher-kva": suffix} {
			found, _, hit := MatchAssetInterceptRules(rows, []string{host}, nil, nil)
			if !hit || !reflect.DeepEqual(found, want) {
				t.Fatal("stored exclusion changed or lost its original match")
			}
		}
		return rows
	}
	before := check(old)
	old.Close()
	for range 2 {
		d, err := Open(dsn)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { d.Close() })
		if !reflect.DeepEqual(before, check(d)) {
			t.Fatal("upgrade or reopen changed the source exclusion rows")
		}
		d.Close()
	}
}
