package db

import (
	"testing"
)

func TestIsPublicSuffixHost(t *testing.T) {
	cases := []struct {
		host string
		want bool
	}{
		{"com", true},
		{"COM", true},
		{"com.", true},
		{"com..", true},
		{"uk", true},
		{"co.uk", true},
		{"Co.Uk.", true},
		{".com", true},
		{"..com", true},
		{".co.uk", true},
		{"com\u00a0.\u00a0.", true},
		// A Unicode full stop maps to a dot.
		{"com\u3002", true},
		{"co\u3002uk", true},
		// These depend on the wildcard rules of the bundled public suffix list.
		{"ck", true},
		{"kawasaki.jp", true},
		{"city.kawasaki.jp", false},
		{"xn--p1ai", true},
		{"рф", true},
		{"github.io", true},
		{"example.com", false},
		{"app.example.co.uk", false},
		{"user.github.io", false},
		// Refused by isDisallowedInitialGoalHost, not as a suffix.
		{"localhost", false},
		// An unlisted single label is a lab host name.
		{"dvwa", false},
		// Unlisted names under an unlisted TLD.
		{"host.internal", false},
		{"app.lan", false},
		{"db.corp.local", false},
		{"93.184.216.34", false},
		{"2001:db8::1", false},
		{"", false},
	}
	for _, c := range cases {
		if got := IsPublicSuffixHost(c.host); got != c.want {
			t.Errorf("IsPublicSuffixHost(%q) = %v; want %v", c.host, got, c.want)
		}
	}
}

func TestIsDisallowedInitialGoalHost(t *testing.T) {
	cases := []struct {
		host string
		want bool
	}{
		{"localhost", true},
		{"sub.localhost", true},
		{"localdomain", true},
		{"localhost....", true},
		{"", true},
		{"com", true},
		{".com", true},
		{"co.uk", true},
		{"example.com", false},
		{"dvwa", false},
	}
	for _, c := range cases {
		if got := isDisallowedInitialGoalHost(c.host); got != c.want {
			t.Errorf("isDisallowedInitialGoalHost(%q) = %v; want %v", c.host, got, c.want)
		}
	}
}

func TestSeedInitialGoalOperatorScopeDoesNotGrant(t *testing.T) {
	t.Parallel()
	d := openScratchMigratedDB(t, "initial_goal_scope")
	as := d.Assets()
	task, err := d.CreateTaskWithOptions("goal fixture", "Review sample records", TaskCreateOptions{Turbo: true})
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct{ kind, value, url string }{
		{"subdomain", "app.example.test", "https://app.example.test/login"},
		{"subdomain", "app.example.test", ""},
		{"subdomain", "app.example.test:443", ""},
		{"ip", "192.0.2.7", "http://192.0.2.7:8080"},
		{"ip", "2001:db8::1", "https://[2001:db8::1]:8443/"},
		{"ip", "192.0.2.0/24", ""},
		{"root_domain", "example.test", ""},
	} {
		if seeded, err := as.SeedInitialGoalOperatorScope(task.ID, c.kind, c.value, c.url, "legacy caller"); err != nil || seeded {
			t.Fatalf("%s: unexpected approval=%v error=%v", c.value, seeded, err)
		}
	}
	if rows, err := as.ListTaskScope(task.ID); err != nil || len(rows) != 0 {
		t.Fatalf("implicit goal scope: %+v error=%v", rows, err)
	}
	// Hard-denied prefixes, loopback aliases, public suffixes, and zone-scoped IPv6 are refused.
	taskHard, err := d.CreateTaskWithOptions("hard deny", "goal", TaskCreateOptions{Turbo: true})
	if err != nil {
		t.Fatal(err)
	}
	for _, bad := range []struct {
		kind  string
		value string
		url   string
	}{
		{"ip", "127.0.0.1", "http://127.0.0.1:8080/"},
		{"ip", "169.254.169.254", "http://169.254.169.254/latest/meta-data/"},
		{"ip", "0.0.0.0", "http://0.0.0.0/"},
		{"ip", "::1", "http://[::1]:8080/"},
		{"ip", "fe80::1", "http://[fe80::1]/"},
		{"ip", "::ffff:127.0.0.1", "http://[::ffff:127.0.0.1]/"},
		{"ip", "64:ff9b::169.254.169.254", "http://[64:ff9b::169.254.169.254]/"},
		{"subdomain", "localhost", "http://localhost:8080/"},
		{"subdomain", "sub.localhost", "http://sub.localhost:8080/"},
		{"subdomain", "localhost....", "https://localhost..../"},
		{"subdomain", "com", "https://com/"},
		{"subdomain", ".com", "https://.com/"},
		{"subdomain", "[com]", "https://com/"},
		{"subdomain", "co.uk", "https://co.uk/"},
		{"subdomain", "*.example.com", "https://*.example.com/"},
		{"subdomain", "fe80::1%eth0", "http://[fe80::1%25eth0]/"},
	} {
		seeded, err := as.SeedInitialGoalOperatorScope(taskHard.ID, bad.kind, bad.value, bad.url, "should refuse")
		if err != nil || seeded {
			t.Fatalf("hard-denied (%s, %s) must not seed: seeded=%v err=%v", bad.kind, bad.value, seeded, err)
		}
	}
	if rows, err := as.ListTaskScope(taskHard.ID); err != nil || len(rows) != 0 {
		t.Fatalf("expected 0 scope rows after hard-deny refusals, got %+v (err=%v)", rows, err)
	}

	// Preserve the negative controls for blocked services.
	taskBlocked, err := d.CreateTaskWithOptions("blocked goal", "goal", TaskCreateOptions{
		Turbo: true,
		InterceptRules: []TaskInterceptRuleInput{
			{Enabled: true, Action: "block", Kind: "domain_suffix", Pattern: "blocked.example"},
			{Enabled: true, Action: "block", Kind: "exact_url", Pattern: "https://admin.allowed.example/secret"},
			{Enabled: true, Action: "block", Kind: "cidr", Pattern: "198.51.100.0/24"},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, blocked := range []struct {
		kind  string
		value string
		url   string
	}{
		{"subdomain", "api.blocked.example", "https://api.blocked.example/"},
		{"subdomain", "admin.allowed.example", "https://admin.allowed.example/secret"},
		{"ip", "198.51.100.42", "http://198.51.100.42:8080/"},
	} {
		seeded, err := as.SeedInitialGoalOperatorScope(taskBlocked.ID, blocked.kind, blocked.value, blocked.url, "blocked")
		if err != nil || seeded {
			t.Fatalf("block-rule target (%s, %s, %s) must not seed: seeded=%v err=%v", blocked.kind, blocked.value, blocked.url, seeded, err)
		}
	}
	if rows, err := as.ListTaskScope(taskBlocked.ID); err != nil || len(rows) != 0 {
		t.Fatalf("expected 0 scope rows after block-rule refusals, got %+v (err=%v)", rows, err)
	}
}
