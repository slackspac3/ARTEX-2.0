// Launched only by TestPanelBrowser inside the disposable Linux test container.
// The browser talks to real account handlers on the same origin as the static UI.

import { chromium } from "playwright-core";

import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";

const [, , origin, setupFile] = process.argv;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const secret = () => randomBytes(24).toString("hex");
const password = secret();
const replacement = secret();
const setup = (await readFile(setupFile, "utf8")).trim();
assert.ok(/^[a-f0-9]{32}$/.test(setup), "Setup file format changed");

const browser = await chromium.launch({ executablePath: process.env.ARTEX_TEST_CHROMIUM });
const unexpected = new Set();
let stage = "startup";
async function openPanel() {
  const page = await browser.newPage({ locale: "en-US", viewport: { width: 1360, height: 920 } });
  page.setDefaultTimeout(15000);
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    unexpected.add(url.origin);
    return route.abort();
  });
  await page.goto(`${origin}/login/`);
  return page;
}

async function request(path, expected, token, body) {
  const result = await fetch(`${origin}/api/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body && JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(result.status, expected, `${path} returned ${result.status}`);
  return result;
}

async function submit(page, route, expected) {
  const [response] = await Promise.all([
    page.waitForResponse((res) => res.url() === `${origin}/api/auth/${route}` && res.request().method() === "POST"),
    page.locator('button[type="submit"]').click(),
  ]);
  assert.equal(response.status(), expected, `${route} returned ${response.status()}`);
  if (expected !== 200) return;
  // Validate that the UI kept the session after navigation, without printing it.
  await page.waitForURL(/\/function\/tasks\/?$/);
  await page.waitForFunction(() => Boolean(localStorage.getItem("artex_token")));
  return page.evaluate(() => localStorage.getItem("artex_token"));
}

async function login(password) {
  const page = await openPanel();
  await page.fill("#password", password);
  await page.locator("#agree-terms").click();
  const token = await submit(page, "login", 200);
  await page.context().close();
  return token;
}

try {
  stage = "anonymous access and first-use redirect";
  await request("me", 401);
  const page = await openPanel();
  await page.locator("#setup-token").waitFor();
  assert.equal(await page.locator("#username").inputValue(), "ARTEX");
  assert.match(await page.title(), /ARTEX 2\.0/);

  stage = "one-time setup";
  for (const [value, status] of [
    [secret(), 403],
    [setup, 200],
  ]) {
    await page.fill("#setup-token", value);
    await page.fill("#password", password);
    await page.fill("#confirm", password);
    const first = await submit(page, "init", status);
    const state = await (await request("auth/status", 200)).json();
    assert.equal(state.initialized, status === 200);
    if (status === 403) continue;
    assert.ok(first, "Setup did not create a session");
    await request("auth/init", 403, null, { password: replacement, setup_token: setup });
    await request("me", 200, first);

    stage = "package maintenance guide";
    await page.goto(`${origin}/system/package-maintenance/`);
    await page.getByRole("heading", { name: "Package Maintenance", exact: true }).waitFor();
    const search = page.getByRole("searchbox", { name: "Search Maintenance Topics" });
    await search.fill("CVE-2026-124747");
    await page.getByRole("heading", { name: "Patch PostgreSQL and BusyBox" }).waitFor();
    assert.ok(await page.getByRole("button", { name: "Copy Commands" }).first().isVisible());
    await search.fill("missing-topic-example");
    await page.getByRole("button", { name: "Clear Search" }).click();
    await page.getByRole("button", { name: "Verify Downloads" }).click();
    await page.getByRole("heading", { name: "Verify Downloads" }).waitFor();
    const downloads = page.getByRole("region", { name: "Verify Downloads", exact: true });
    const evidence = await downloads.innerText();
    assert.ok(evidence.includes("dependency-audit-<attempt>") && evidence.includes("testing-coverage-<attempt>"));
    assert.ok(await downloads.getByRole("link", { name: "Verify the Downloads", exact: true }).isVisible());

    const guide = await readFile(new URL("../../docs/package-maintenance.md", import.meta.url), "utf8");
    const topics = guide.replaceAll("\r\n", "\n").trim().split(/^## /m).slice(1);
    const navigation = page.getByRole("navigation", { name: "Maintenance Topics" });
    assert.ok(topics.length > 0);
    assert.equal(await navigation.getByRole("button").count(), topics.length);
    for (const topic of topics) {
      const [name] = topic.split("\n");
      await navigation.getByRole("button", { name, exact: true }).click();
      const panel = page.getByRole("region", { name, exact: true });
      await panel.waitFor();
      const visibleText = await panel.innerText();
      assert.doesNotMatch(
        visibleText,
        /compose\.reporting(?:-managed)?\.yml|verified-reporting|reporting-inventory|gh attestation verify/i,
      );
      if (name === "Start Here") assert.ok(visibleText.includes("reporting-only Docker option has been withdrawn"));
      // Compare every command, including the first line and single-line examples.
      const commands = Array.from(topic.matchAll(/^```(?:sh|powershell)\n([\s\S]*?)\n```$/gm), (m) => m[1]);
      assert.deepEqual(await panel.locator("pre code").allTextContents(), commands, name);
      assert.equal(await panel.getByRole("button", { name: "Copy Commands" }).count(), commands.length);
    }

    stage = "concurrent sessions and selective revocation";
    const second = await login(password);
    const view = await (await request("me/sessions", 200, second)).json();
    assert.equal(view.total, 2);
    const selected = view.sessions.find((row) => !row.current);
    assert.match(selected.ref, /^[a-f0-9]{64}$/);
    const third = await login(password);
    assert.equal((await (await request("me/sessions", 200, second)).json()).total, 3);
    const result = await request("me/sessions/revoke", 200, second, { ref: selected.ref, password });
    assert.equal((await result.json()).revoked, 1);
    await request("me", 401, first);
    await request("me", 200, second);
    await request("me", 200, third);
    await request("me/sessions/revoke-others", 200, second, { password });
    await request("me", 401, third);
    await request("me", 200, second);

    stage = "password rotation and sign-out";
    await request("auth/change-password", 200, second, { old_password: password, new_password: replacement });
    await request("me", 401, second);
    await request("auth/login", 401, null, { username: "ARTEX", password });
    const current = await login(replacement);
    await request("me", 200, current);
    await request("auth/logout", 204, current, {});
    await request("me", 401, current);
  }
  assert.equal(unexpected.size, 0, "Unexpected external request");
  console.log("Panel browser account lifecycle passed.");
} catch (err) {
  // UI error text and traces can contain form data. Log the stage only.
  console.error(`Panel check failed during ${stage} (${err.name})`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
