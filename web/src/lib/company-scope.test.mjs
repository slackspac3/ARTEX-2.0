import { companyScopeRuleError, parseCompanyScopeText } from "@/lib/company-scope";

import assert from "node:assert/strict";
import test from "node:test";

test("service limits cannot collapse into a domain or IP rule", () => {
  for (const value of [
    "https://scope.example",
    "https://192.0.2.1:443/private",
    "//scope.example/",
    "scope.example:443",
    "scope.example:https",
    "scope.example：443",
    "scope.example/path",
    "192.0.2.1:8443",
    "[2001:db8::1]:8443",
  ]) {
    const parsed = parseCompanyScopeText(value);
    assert.equal(parsed.rules.length, 0, value);
    assert.equal(parsed.errors.length, 1, value);
    assert.ok(companyScopeRuleError({ kind: "domain", value }));
    assert.deepEqual(parseCompanyScopeText(value, { preservedRules: [{ kind: "domain", value }] }).rules, []);
  }
});

test("bare addresses, CIDRs and non-network labels keep their types", () => {
  const text = "scope.example\n192.0.2.1\n2001:db8::1\n2001:db8::/64\n192.0.2.0/24\nACME: Cloud Security";
  const result = parseCompanyScopeText(text);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(
    result.rules.map((r) => r.kind),
    ["domain", "ip", "ip", "cidr", "cidr", "keyword"],
  );
});
