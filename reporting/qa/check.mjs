// Exercise the reporting test bundle without a listening server.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { chromium, firefox, webkit } from "playwright-core";
import { verifyEditor } from "./editor.mjs";

const mode = process.argv[2];
assert(["accessibility", "browsers", "devices"].includes(mode), "Use check.mjs accessibility, browsers or devices");
const devices = mode === "devices";
const audit = mode === "accessibility";
const origin = "https://reporting.invalid";
const assets = new Map();
for (const [path, file, contentType] of [
  ["/", "../index.html", "text/html; charset=utf-8"],
  ["/app.css", "../dist/app.css", "text/css"],
  ["/app.js", "../dist/app.js", "text/javascript"],
  ["/brand-mark.svg", "../../web/public/brand-mark.svg", "image/svg+xml"],
  ["/logo.png", "../../web/public/logo.png", "image/png"],
]) {
  assets.set(path, { body: await readFile(new URL(file, import.meta.url)), contentType });
}
const workspaces = ["Engagement Brief", "Red Team Log", "Shift Handover", "Finding Review", "Joint Debrief", "Client Report"];
const layers = ["Physical", "Data Link", "Network", "Transport", "Session", "Presentation", "Application"];
const preview = { role: "Local", authenticated: true, managed: false };
const signedOut = { authenticated: false, managed: true };
const exact = (root, role, name) => root.getByRole(role, { name, exact: true });

async function verify(engine) {
  const browser = await engine.launch();
  const failures = [];
  try {
    const context = await browser.newContext({
      locale: "en-US",
      timezoneId: "UTC",
      reducedMotion: "reduce",
      serviceWorkers: "block",
      viewport: { width: devices ? 390 : 1280, height: 900 },
      hasTouch: devices,
      isMobile: devices,
      forcedColors: devices && engine === chromium ? "active" : "none",
    });
    let access = signedOut;
    await context.route("**/*", (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === origin && request.method() === "GET" && !url.search) {
        if (url.pathname === "/api/assurance/access") return route.fulfill({ json: access });
        if (assets.has(url.pathname)) return route.fulfill(assets.get(url.pathname));
      }
      failures.push("Unexpected request outside the read-only fixture");
      return route.abort();
    });
    await context.routeWebSocket("**/*", (socket) => {
      failures.push("Unexpected WebSocket");
      return socket.close();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on("pageerror", (error) => failures.push(error.message));
    const button = (name) => exact(page, "button", name);
    const input = (name) => page.getByLabel(name, { exact: true });
    const heading = (name) => exact(page, "heading", name).waitFor();
    async function open(fixture, title) {
      access = fixture;
      await page.goto(origin);
      await heading(title);
      assert.equal(await page.title(), "Red Team Workspaces | ARTEX 2.0");
      if (audit) await page.addScriptTag({ path: createRequire(import.meta.url).resolve("axe-core/axe.min.js") });
    }
    async function inspect(screen) {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert(overflow <= 1, `${screen} overflows by ${overflow}px`);
      if (!audit) return;
      const { violations, incomplete, contrast, rechecked } = await page.evaluate(async () => {
        const result = await window.axe.run(document, {
          elementRef: true,
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
        });
        const violations = result.violations.flatMap((rule) => rule.nodes.map((node) =>
          `${rule.id} ${node.target} ${node.failureSummary}`));
        const incomplete = new Set();
        let rechecked = 0;
        // The evidence list scrolls independently. axe cannot always determine
        // the background of a label that starts beyond its scroll boundary.
        for (const rule of result.incomplete) {
          if (rule.id !== "color-contrast") {
            incomplete.add(rule.id);
            continue;
          }
          for (const node of rule.nodes) {
            const label = node.element;
            if (!label?.isConnected || !label.closest(".ew-review-sources")) {
              incomplete.add(rule.id);
              continue;
            }
            label.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const retry = await window.axe.run(label, { elementRef: true, runOnly: [rule.id] });
            const passed = retry.passes.some((r) => r.nodes.some((n) => n.element === label));
            if (retry.violations.length) {
              violations.push(`${rule.id} ${node.target} failed after scrolling into view`);
            } else if (!passed || retry.incomplete.length) {
              incomplete.add(rule.id);
            } else {
              rechecked++;
            }
          }
        }
        return {
          violations, incomplete: [...incomplete], rechecked,
          contrast: result.passes.some((rule) => rule.id === "color-contrast"),
        };
      });
      if (!contrast) failures.push(`${screen} has no verified contrast results`);
      for (const violation of violations) failures.push(`${screen}: ${violation}`);
      console.log(`${screen}: ${violations.length} axe violations. ${rechecked} off-screen contrast checks passed after scrolling. Manual review: ${incomplete.join(", ") || "none flagged"}.`);
    }
    await open(signedOut, "Red Team Workspaces");
    assert.equal(await input("Password").getAttribute("type"), "password");
    await inspect("Sign In");
    await input("Username").fill("1");
    if (audit) {
      await page.keyboard.press("Tab");
      assert(await input("Password").evaluate((el) => el.matches(":focus-visible")), "Password must receive keyboard focus");
    }
    await input("Password").fill("fictional-input");
    await input("Password").press("Enter");
    await page.getByRole("alert").filter({ hasText: "Start with an English letter." }).waitFor();
    await inspect("Validation Alert");
    await open({ ...signedOut, setupRequired: true }, "Set Up Administrator");
    for (const name of ["Setup Code", "New Password", "Confirm New Password"]) {
      assert.equal(await input(name).getAttribute("type"), "password");
    }
    await inspect("Set Up Administrator");
    await open(preview, "Red Team Log");
    await button("Infrastructure & OT Example").click();
    await heading("Joint Debrief");
    const nav = exact(page, "navigation", "Engagement Workspaces");
    assert.deepEqual(await nav.getByRole("button").allTextContents(), workspaces);
    for (const width of devices ? [390, 820] : [1280, 375]) {
      await page.setViewportSize({ width, height: 900 });
      for (const name of workspaces) {
        const control = exact(nav, "button", name);
        if (audit) await control.press("Enter");
        else if (devices) await control.tap();
        else await control.click();
        await heading(name);
        assert.equal(await control.getAttribute("aria-current"), "page");
        assert.equal(await nav.locator('[aria-current="page"]').count(), 1);
        if (audit) await page.locator("h1:focus").waitFor();
        if (name === "Engagement Brief") {
          for (const [i, layer] of layers.entries()) {
            const label = `L${i + 1}`;
            const filter = button(`${label} ${layer}`);
            assert((await filter.innerText()).startsWith(label), `Missing visible ${label} filter label`);
          }
        }
        await inspect(`${name} at ${width}px`);
      }
      await heading("Executive Brief");
      assert.equal(await button("Download JSON").count(), 0);
      assert.equal(await button("Print Full Report").count(), 0);
      await button("Technical Appendix").click();
      await heading("OSI Layer Index");
      await inspect(`Technical Appendix at ${width}px`);
    }
    await verifyEditor({ page, origin, open, inspect, button, input, heading, failures });
    assert.equal(failures.length, 0, failures.join("\n"));
    console.log(`PASS ${engine.name()} ${browser.version()} ${mode}`);
  } finally {
    await browser.close();
  }
}

for (const engine of audit ? [chromium] : devices ? [chromium, webkit] : [chromium, firefox, webkit]) await verify(engine);
