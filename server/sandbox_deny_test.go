package server

import (
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/Autumn-27/artex/agent"
	"github.com/Autumn-27/artex/db"
)

func runInfoHasDeny(info agent.SandboxRunInfo, kind, pattern string) bool {
	for _, r := range info.DenyRules {
		if r.Kind == kind && r.Pattern == pattern {
			return true
		}
	}
	return false
}

// Check only policy snapshots, with no tasks dispatched and no DNS queries.
func TestStoredDomainExclusionsFailClosed(t *testing.T) {
	dsn := strings.TrimSpace(os.Getenv("ARTEX_PG_DSN"))
	if dsn == "" {
		t.Skip("ARTEX_PG_DSN not set")
	}
	pg, err := db.Open(dsn)
	if err != nil {
		db.SkipPGUnavailable(t, err)
	}
	t.Cleanup(func() { _ = pg.Close() })
	task, err := pg.CreateTaskWithOptions("exclusion review", "fixture", db.TaskCreateOptions{})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = pg.DeleteTask(task.ID) })
	for _, r := range []struct {
		action, kind, value string
		enabled             bool
	}{
		{"allow", "exact_domain", "example.test", true},
		{"allow", "exact_ip", "192.0.2.1", true},
		{"block", "domain_suffix", "*.BÜCHER.test.", true},
		{"block", "exact_domain", "disabled", false},
	} {
		if _, err := pg.Assets().CreateTaskInterceptRule(task.ID, r.action, r.kind, r.value, "", r.enabled); err != nil {
			t.Fatal(err)
		}
	}
	dataDir, id := t.TempDir(), strconv.FormatInt(task.ID, 10)
	initial := taskSandboxRunInfo(pg, dataDir, id)
	if len(initial.ScopeDomains) == 0 || len(initial.ScopeCIDRs) == 0 ||
		!runInfoHasDeny(initial, "domain_suffix", "xn--bcher-kva.test") {
		t.Fatal("compatible or disabled exclusions incorrectly blocked the initial snapshot")
	}
	for _, tc := range []struct{ scope, kind, pattern, reason string }{
		{"global", "exact_domain", "private.", "1 single-label"},
		{"task", "domain_suffix", "*.private.", "1 single-label"},
		{"task", "exact_domain", "private..test", "1 malformed"},
		{"task", "fuzzy_domain", "private/test", "1 incompatible"},
		{"task", "exact_ip", "private", "invalid exact_ip"},
	} {
		t.Run(tc.scope+"/"+tc.kind, func(t *testing.T) {
			if tc.scope == "global" {
				r, err := pg.CreateAssetInterceptRule(tc.kind, tc.pattern, "secret note", true)
				if err != nil {
					t.Fatal(err)
				}
				t.Cleanup(func() {
					if err := pg.DeleteAssetInterceptRule(r.ID); err != nil {
						t.Error(err)
					}
				})
			} else {
				r, err := pg.Assets().CreateTaskInterceptRule(task.ID, "block", tc.kind, tc.pattern, "secret note", true)
				if err != nil {
					t.Fatal(err)
				}
				t.Cleanup(func() {
					if ok, err := pg.Assets().DeleteTaskInterceptRule(task.ID, r.ID); err != nil || !ok {
						t.Error("could not remove task fixture")
					}
				})
			}
			snapshot, err := taskSandboxRunInfoChecked(pg, dataDir, id)
			if err == nil || !strings.Contains(err.Error(), tc.reason) || !strings.Contains(err.Error(), tc.scope+" exclusions") ||
				strings.Contains(err.Error(), "private") || strings.Contains(err.Error(), "secret note") {
				t.Fatal("snapshot failed to give a redacted explanation")
			}
			if len(snapshot.ScopeDomains)+len(snapshot.ScopeCIDRs) != 0 ||
				!runInfoHasDeny(snapshot, "domain_suffix", "xn--bcher-kva.test") {
				t.Fatal("review retained grants or dropped an unrelated denial")
			}
			if domains, cidrs, err := initial.RefreshScope(t.Context()); err == nil || len(domains)+len(cidrs) != 0 {
				t.Fatal("refresh retained permissions under a disputed policy")
			}
			if rules, err := initial.ResolveDeny(t.Context()); err == nil || len(rules) != 0 {
				t.Fatal("refresh returned a partial set of exclusions")
			}
			if tc.kind != "exact_ip" {
				if rules, err := initial.NetworkAccessRules(t.Context()); err == nil || len(rules) != 0 {
					t.Fatal("declaration returned exclusions requiring review")
				}
			}
		})
	}
}

// TestTaskSandboxRunInfoCarriesBlockRules is the #802 regression: the sandbox
// egress policy must receive the same block rules the target gate applies,
// global and task level, or a deny rule stays bypassable by worker Bash.
func TestTaskSandboxRunInfoCarriesBlockRules(t *testing.T) {
	dsn := strings.TrimSpace(os.Getenv("ARTEX_PG_DSN"))
	if dsn == "" {
		t.Skip("ARTEX_PG_DSN not set")
	}
	pg, err := db.Open(dsn)
	if err != nil {
		db.SkipPGUnavailable(t, err)
	}
	t.Cleanup(func() { _ = pg.Close() })

	suffix := strconv.FormatInt(time.Now().UnixNano(), 36)
	blockDom := "blocked-" + suffix + ".test"
	allowDom := "allowed-" + suffix + ".test"
	blockIP := "203.0.113." + strconv.Itoa(int(time.Now().UnixNano()%200)+1)

	task, err := pg.CreateTaskWithOptions("deny-"+suffix, "goal", db.TaskCreateOptions{})
	if err != nil {
		t.Fatalf("CreateTaskWithOptions: %v", err)
	}
	t.Cleanup(func() { _ = pg.DeleteTask(task.ID) })

	if _, err := pg.Assets().CreateTaskInterceptRule(task.ID, "block", "domain_suffix", "*."+blockDom, "", true); err != nil {
		t.Fatalf("create task block rule: %v", err)
	}
	if _, err := pg.Assets().CreateTaskInterceptRule(task.ID, "allow", "exact_domain", allowDom, "", true); err != nil {
		t.Fatalf("create task allow rule: %v", err)
	}
	allowIPPattern := "198.51.100." + strconv.Itoa(int(time.Now().UnixNano()%200)+1)
	if _, err := pg.Assets().CreateTaskInterceptRule(task.ID, "allow", "exact_ip", allowIPPattern, "", true); err != nil {
		t.Fatalf("create task allow IP rule: %v", err)
	}
	global, err := pg.CreateAssetInterceptRule("exact_ip", blockIP, "", true)
	if err != nil {
		t.Fatalf("create global block rule: %v", err)
	}
	t.Cleanup(func() {
		if err := pg.DeleteAssetInterceptRule(global.ID); err != nil {
			t.Errorf("delete global block rule: %v", err)
		}
	})
	for _, pattern := range []string{"192.0.2.27/24", "192.0.2.0/24"} {
		if _, err := pg.Assets().CreateTaskInterceptRule(task.ID, "block", "cidr", pattern, "", true); err != nil {
			t.Fatalf("create CIDR block rule: %v", err)
		}
	}
	if _, err := pg.Assets().CreateTaskInterceptRule(task.ID, "block", "exact_domain", "invalid..test", "", false); err != nil {
		t.Fatalf("create disabled block rule: %v", err)
	}

	info := taskSandboxRunInfo(pg, t.TempDir(), strconv.FormatInt(task.ID, 10))
	for _, want := range []struct{ kind, pattern string }{
		{"domain_suffix", blockDom},
		{"exact_ip", blockIP},
		{"cidr", "192.0.2.0/24"},
	} {
		if !runInfoHasDeny(info, want.kind, want.pattern) {
			t.Errorf("DenyRules missing %s %q: %+v", want.kind, want.pattern, info.DenyRules)
		}
	}
	for i, r := range info.DenyRules {
		if i > 0 && r == info.DenyRules[i-1] {
			t.Errorf("duplicate deny rule: %+v", r)
		}
	}
	if runInfoHasDeny(info, "cidr", "192.0.2.27/24") || runInfoHasDeny(info, "exact_domain", "invalid..test") {
		t.Errorf("noncanonical or disabled rule included: %+v", info.DenyRules)
	}
	if !scopeHas(info.ScopeDomains, allowDom) {
		t.Errorf("allow domain %q missing from ScopeDomains=%v", allowDom, info.ScopeDomains)
	}
	if !scopeHas(info.ScopeCIDRs, allowIPPattern) {
		t.Errorf("exact_ip allow %q missing from ScopeCIDRs=%v", allowIPPattern, info.ScopeCIDRs)
	}
}

// TestTaskSandboxRunInfoRejectsInvalidBlockRule is the fail-closed regression:
// a rule the policy cannot parse must stop the run, not be dropped while the
// allowlists stay in force.
func TestTaskSandboxRunInfoRejectsInvalidBlockRule(t *testing.T) {
	dsn := strings.TrimSpace(os.Getenv("ARTEX_PG_DSN"))
	if dsn == "" {
		t.Skip("ARTEX_PG_DSN not set")
	}
	pg, err := db.Open(dsn)
	if err != nil {
		db.SkipPGUnavailable(t, err)
	}
	t.Cleanup(func() { _ = pg.Close() })

	suffix := strconv.FormatInt(time.Now().UnixNano(), 36)
	task, err := pg.CreateTaskWithOptions("deny-invalid-"+suffix, "goal", db.TaskCreateOptions{})
	if err != nil {
		t.Fatalf("CreateTaskWithOptions: %v", err)
	}
	t.Cleanup(func() { _ = pg.DeleteTask(task.ID) })

	for kind, pattern := range map[string]string{"exact_domain": "allowed.test", "exact_ip": "198.51.100.1"} {
		if _, err := pg.Assets().CreateTaskInterceptRule(task.ID, "allow", kind, pattern, "", true); err != nil {
			t.Fatalf("create allow rule: %v", err)
		}
	}
	dataDir, taskID := t.TempDir(), strconv.FormatInt(task.ID, 10)
	initial := taskSandboxRunInfo(pg, dataDir, taskID)
	if len(initial.ScopeDomains) == 0 || len(initial.ScopeCIDRs) == 0 {
		t.Fatal("expected initial domain and IP grants")
	}
	for _, tc := range []struct{ kind, pattern string }{
		{"exact_ip", "not-an-ip"},
		{"exact_domain", "invalid..test"},
		{"domain_suffix", "*.invalid..test"},
		{"fuzzy_domain", "invalid pattern"},
		{"cidr", "192.0.2.0/33"},
	} {
		t.Run(tc.kind, func(t *testing.T) {
			rule, err := pg.Assets().CreateTaskInterceptRule(task.ID, "block", tc.kind, tc.pattern, "", true)
			if err != nil {
				t.Fatalf("create invalid block rule: %v", err)
			}
			t.Cleanup(func() {
				if ok, err := pg.Assets().DeleteTaskInterceptRule(task.ID, rule.ID); err != nil || !ok {
					t.Errorf("delete invalid block rule: ok=%v err=%v", ok, err)
				}
			})
			info, err := taskSandboxRunInfoChecked(pg, dataDir, taskID)
			if err == nil || !strings.Contains(err.Error(), tc.kind) {
				t.Fatalf("expected invalid %s error, got %v", tc.kind, err)
			}
			if len(info.ScopeDomains) != 0 || len(info.ScopeCIDRs) != 0 {
				t.Errorf("invalid policy retained grants: %v %v", info.ScopeDomains, info.ScopeCIDRs)
			}
			if domains, cidrs, err := initial.RefreshScope(t.Context()); err == nil || len(domains)+len(cidrs) != 0 {
				t.Errorf("refresh retained grants: %v %v err=%v", domains, cidrs, err)
			}
			if rules, err := initial.ResolveDeny(t.Context()); err == nil || len(rules) != 0 {
				t.Errorf("refresh returned partial deny set: %v err=%v", rules, err)
			}
		})
	}
}
