import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { validPanelPassword } from "./panel-password.ts";

test("panel passwords count Unicode code points and enforce the UTF-8 byte limit", () => {
  for (const [unit, min, max] of [["A", 15, 72], ["é", 15, 36], ["水", 15, 24], ["🪁", 15, 18]]) {
    assert.equal(validPanelPassword(unit.repeat(min - 1)), false);
    assert.equal(validPanelPassword(unit.repeat(min)), true);
    assert.equal(validPanelPassword(unit.repeat(max)), true);
    assert.equal(validPanelPassword(unit.repeat(max + 1)), false);
  }
});

test("panel policy rejects controls, unpaired surrogates and whitespace-only values", () => {
  for (const s of ["", " ".repeat(15), "\u2002".repeat(15)]) assert.equal(validPanelPassword(s), false);
  for (const char of ["\0", "\n", "\r", "\t", "\u007f", "\u0085", "\ud800", "\udc00"]) {
    assert.equal(validPanelPassword("a".repeat(15) + char), false);
  }
  assert.equal(validPanelPassword(" a".repeat(8)), true);
});

test("setup and change enforce the same rule without imposing it on existing logins", () => {
  const read = (file) => readFileSync(new URL("../app/" + file, import.meta.url), "utf8");
  const setup = read("(auth)/setup/page.tsx");
  const change = read("(main)/_components/sidebar/change-password-dialog.tsx");
  const signIn = read("(auth)/login/page.tsx");
  for (const page of [setup, change]) {
    assert.match(page, /validPanelPassword\(/);
    assert.match(page, /autoComplete="new-password"/);
    assert.doesNotMatch(page, /(?:localStorage|sessionStorage|console\.|err\.message)/);
  }
  assert.match(setup, /setup\.token/);
  assert.match(setup, /one hour/);
  for (const page of [setup, signIn]) assert.match(page, /value="ARTEX"\s+readOnly/);
  assert.match(signIn, /api\.login\("ARTEX", password\)/);
  assert.match(setup, /password !== confirm/);
  assert.match(setup, /!setupToken\.trim\(\)/);
  assert.match(setup, /api\.initPassword\(password, setupToken\.trim\(\)\)/);
  assert.match(setup, /initialized !== false/);
  assert.match(change, /newPassword === oldPassword/);
  assert.match(signIn, /initialized === false/);
  assert.doesNotMatch(signIn, /validPanelPassword|minLength=/);
});
