// Exercise the compiled Next.js export only. No server, credentials, or live endpoints are used.
import { chromium } from "playwright-core";

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../out/", import.meta.url));
const origin = "https://ui.invalid";
const brand = "ARTEX 2.0";
const snapshot = {
  workspace: "sample",
  asOf: "2026-01-01T05:30:00.000Z",
  counts: { total: 0, approved: 0, recommended: 0, returned: 0, changed: 0, pending: 0, unlinked: 0, outdated: 0 },
};
// Deliberately differ from the page snapshot so a cached export cannot pass.
const fresh = {
  ...snapshot,
  asOf: "2026-01-02T05:30:00.000Z",
  counts: { total: 6, approved: 2, recommended: 1, returned: 1, changed: 1, pending: 1, unlinked: 3, outdated: 1 },
};
const workspaces = [
  "Engagement Brief",
  "Red Team Log",
  "Shift Handover",
  "Finding Review",
  "Joint Debrief",
  "Client Report",
];
const layers = ["Physical", "Data Link", "Network", "Transport", "Session", "Presentation", "Application"];
const issues = [];
let role = "Local";
let governanceDenied = false;
let governanceRequests = 0;

function governanceFixture(url) {
  const days = Number(url.searchParams.get("days"));
  const hours = Number(url.searchParams.get("hours"));
  assert.deepEqual([...url.searchParams.keys()], ["days", "hours"]);
  assert([7, 30, 90].includes(days) && [1, 6, 24].includes(hours));
  const usage = {
    calls: 3,
    errors: 1,
    models: 2,
    input_tokens: 500000,
    output_tokens: 200000,
    cache_read: 200000,
    cache_write: 100000,
    latency_samples: 3,
    average_latency_ms: 0,
    ttft_samples: 0,
    average_ttft_ms: null,
  };
  if (hours === 1) {
    for (const key of Object.keys(usage)) usage[key] = key.startsWith("average_") ? null : 0;
  }
  return {
    days,
    hours,
    sampled_at: snapshot.asOf,
    retention: {
      sessions: 8,
      requests: 13,
      running: 1,
      unknown_age: 2,
      under_7d: 1,
      from_7d: 2,
      from_30d: 2,
      from_90d: 1,
      review_count: { 7: 4, 30: 2, 90: 1 }[days],
      stored_bytes: 700,
    },
    usage,
  };
}

// Every request must resolve either to a local build artifact or an explicit, read-only fixture.
async function serve(route) {
  const request = route.request();
  const url = new URL(request.url());
  try {
    assert.equal(url.origin, origin);
    const path = decodeURIComponent(url.pathname);
    // Next.js probes local page links with HEAD before prefetching the export.
    const method = request.method();
    assert(method === "GET" || (method === "HEAD" && !path.startsWith("/api/")), "Unexpected request method");
    if (path === "/api/auth/status") return await route.fulfill({ json: { initialized: true } });
    if (path === "/api/health") return await route.fulfill({ json: { ok: true } });
    if (path === "/api/companies") return await route.fulfill({ json: [] });
    if (path === "/api/intercept/pending/count") return await route.fulfill({ json: { count: 0 } });
    if (path === "/api/target-gate/posture") {
      return await route.fulfill({
        json: { ungated_unfinished_tasks: 0, explicit_opt_out_tasks: 0, observed_at: snapshot.asOf },
      });
    }
    if (path === "/api/llm/governance") {
      assert.equal(request.headers().authorization, "Bearer panel-fixture");
      governanceRequests++;
      if (governanceDenied) return await route.fulfill({ status: 403, json: { error: "private fixture" } });
      return await route.fulfill({ json: governanceFixture(url) });
    }
    if (path.startsWith("/api/assurance/")) {
      assert.equal(request.headers().authorization, undefined, "Reporting requests must never carry a panel bearer");
    }
    if (path === "/api/assurance/access") {
      return await route.fulfill({
        json: { role, workspace: snapshot.workspace, managed: role !== "Local", authenticated: true },
      });
    }
    if (path === "/api/assurance/summary") return await route.fulfill({ json: snapshot });
    if (path === "/api/assurance/audit") {
      assert.equal(role, "Auditor");
      const event = { at: snapshot.asOf, actor: "local-review", role: "Administrator", finding: "0" };
      return await route.fulfill({
        json: [
          { ...event, id: "109", requestId: "108", action: "panel_result", httpStatus: 403, outcome: "rejected" },
          { ...event, id: "108", requestId: "108", action: "panel_write", outcome: "requested" },
          { ...event, id: "107", requestId: "106", action: "panel_result", httpStatus: 202, outcome: "accepted" },
          { ...event, id: "106", requestId: "106", action: "panel_write", outcome: "requested" },
          { ...event, id: "105", requestId: "103", action: "panel_result", httpStatus: 200, outcome: "accepted" },
          { ...event, id: "104", requestId: "103", action: "panel_commit", outcome: "committed" },
          { ...event, id: "103", requestId: "103", action: "panel_write", outcome: "requested" },
          { ...event, id: "102", requestId: "102", action: "panel_write", outcome: "requested" },
        ],
      });
    }
    if (path === "/api/assurance/report") {
      assert.equal(role, "Executive");
      return await route.fulfill({ json: { ...fresh, items: [{ text: "private fixture" }] } });
    }
    assert(!path.startsWith("/api/"), "Unexpected API request");
    const file = resolve(out, `.${path}${path.endsWith("/") ? "index.html" : ""}`);
    assert(file.startsWith(resolve(out) + sep));
    await route.fulfill({ path: file });
  } catch (error) {
    // Some static exports store these optional Next.js prefetch segments in
    // nested directories. Return a real miss and verify the link still opens.
    if (error.code === "ENOENT" && /\/__next\.[^/]+\.__PAGE__\.txt$/.test(url.pathname)) {
      return route.fulfill({ status: 404, body: "" });
    }
    issues.push(`${request.method()} ${url.pathname} ${error.message}`);
    await route.abort();
  }
}

const executablePath = process.env.ARTEX_TEST_CHROMIUM || undefined;
const browser = await chromium.launch({
  executablePath,
  channel: !executablePath && process.platform === "win32" ? "msedge" : undefined,
  headless: true,
  args: ["--disable-background-networking", "--no-first-run"],
});
try {
  const context = await browser.newContext({
    locale: "en-US",
    timezoneId: "UTC",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  await context.route("**/*", serve);
  await context.routeWebSocket("**/*", (socket) => {
    issues.push("Unexpected WebSocket request");
    return socket.close();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (error) => issues.push(error.message));
  const exact = (role, name) => page.getByRole(role, { name, exact: true });
  const button = (name) => exact("button", name);
  const heading = (name) => exact("heading", name).waitFor();
  async function fits(label) {
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert(overflow <= 1, `${label} overflows by ${overflow}px`);
    assert.deepEqual(issues, []);
  }

  for (const width of [1360, 360]) {
    await page.setViewportSize({ width, height: 860 });
    await page.goto(`${origin}/login/`);
    await heading("Sign In");
    assert((await page.title()).startsWith(`${brand} | `));
    assert.equal(await page.locator('meta[name="application-name"]').getAttribute("content"), brand);
    await page.getByText(brand, { exact: true }).waitFor();
    assert.equal(await page.getByLabel("Username", { exact: true }).inputValue(), "ARTEX");
    const image = page.locator('img[src="/brand-mark.svg"]');
    await image.evaluate((img) => img.decode());
    for (const dir of ["ltr", "rtl"]) {
      await page.evaluate((value) => {
        document.documentElement.dir = value;
      }, dir);
      const input = await page.locator("#password").boundingBox();
      const toggle = await button("Show Password").boundingBox();
      const offset = toggle.x + toggle.width / 2 - input.x;
      assert(offset > 0 && offset < input.width);
      assert.equal(offset < input.width / 2, dir === "rtl", "Password control must follow the inline end");
      await fits(`${dir} sign-in page`);
    }

    await page.evaluate(() => localStorage.setItem("artex_token", "panel-fixture"));
    await page.goto(`${origin}/system/ai-governance/`);
    await heading("AI Governance");
    await heading("Side-Question Sessions");
    const review = page.locator("section").filter({ has: exact("heading", "Sessions for Review") });
    await review.getByText("2", { exact: true }).waitFor();
    await exact("combobox", "Minimum Age").selectOption("90");
    await review.getByText("1", { exact: true }).waitFor();
    await fits("Retention Review");
    await exact("tab", "Retention Review").press("ArrowRight");
    await heading("Cost Estimate");
    await page.getByText("Unmeasured", { exact: true }).waitFor();
    await page.getByText("0 ms (3 samples)", { exact: true }).waitFor();
    const beforeRates = governanceRequests;
    await exact("spinbutton", "Input Rate").fill("2.5");
    await exact("spinbutton", "Output Rate").fill("10");
    await exact("status", "Estimated Total").getByText(/3\.25/).waitFor();
    assert.equal(governanceRequests, beforeRates, "Rate estimates must stay in memory");
    await fits("Resource & Cost");
    await exact("combobox", "Usage Window").selectOption("1");
    await page.getByText("No calls were recorded in this window. Try a longer window.").waitFor();
    assert.equal(await exact("heading", "Cost Estimate").count(), 0);
    governanceDenied = true;
    await button("Refresh").click();
    await page.getByText(/Check your panel sign-in/).waitFor();
    assert.equal(await exact("heading", "Recorded Model Usage").count(), 0);
    assert(!(await page.locator("body").innerText()).includes("private fixture"));
    governanceDenied = false;
    console.log(
      "PASS",
      width,
      "px, read-only governance, session age, keyboard, local estimates, missing data and denied access",
    );
    await page.goto(`${origin}/assurance/`);
    await heading("Review Coverage");
    assert.equal(await page.evaluate(() => localStorage.getItem("artex_token")), "panel-fixture");
    await page.evaluate(() => localStorage.removeItem("artex_token"));
    await heading("Assurance Center");
    await heading("Review Queue");
    await heading("Evidence Gaps");
    assert.equal(await button("Download Summary").count(), 0);
    await fits("Assurance Center");
    await exact("link", "Red Team Workspaces").click();
    await heading("Red Team Log");
    await button("Infrastructure & OT Example").click();
    await heading("Joint Debrief");
    const nav = exact("navigation", "Engagement Workspaces");
    assert.deepEqual(await nav.getByRole("button").allTextContents(), workspaces);
    for (const name of workspaces) {
      const link = nav.getByRole("button", { name, exact: true });
      await link.click();
      await heading(name);
      assert.equal(await link.getAttribute("aria-current"), "page");
      if (name === "Finding Review") {
        await heading("Finding Quality Review");
        for (const skill of ["Scope", "Clock", "Evidence", "OT Impact", "Publication", "Retest"]) {
          await heading(`${skill} Reviewer`);
        }
      }
      await fits(name);
    }
    await heading("Executive Brief");
    await heading("Operational Impact");
    await heading("Service Coverage");
    assert.equal(await button("Print Full Report").count(), 0);
    assert.equal(await button("Download JSON").count(), 0);
    await button("Technical Appendix").click();
    await heading("Technical Appendix");
    await heading("OSI Layer Index");
    const appendix = page.getByRole("article").filter({ has: exact("heading", "Technical Appendix") });
    for (const [index, layer] of layers.entries()) {
      const item = appendix.getByRole("listitem").filter({ has: page.getByText(layer, { exact: true }) });
      await item.getByText(`L${index + 1}`, { exact: true }).waitFor();
    }
    await fits("Technical Appendix");
    console.log("PASS", width, "px, metadata, LTR and RTL, six workspaces, review checks and seven OSI layers");
  }

  role = "Auditor";
  for (const width of [1360, 360]) {
    await page.setViewportSize({ width, height: 820 });
    await page.goto(`${origin}/assurance/`);
    await button("Audit History").click();
    await heading("Audit History");
    const table = exact("region", "Audit Events");
    await table.getByRole("columnheader", { name: "Request ID" }).waitFor();
    const row = (id, action) =>
      table
        .getByRole("row")
        .filter({ hasText: `#${id}` })
        .filter({ hasText: action });
    assert.match(await row(108, "Panel Response").innerText(), /Rejected\s+HTTP 403/);
    assert.match(await row(106, "Panel Response").innerText(), /Accepted\s+HTTP 202/);
    assert.match(await row(106, "Panel Request").innerText(), /No Commit Shown/);
    assert.doesNotMatch(await row(103, "Panel Request").innerText(), /No .* Shown/);
    assert.match(await row(103, "Database Commit").innerText(), /Committed/);
    assert.match(await row(102, "Panel Request").innerText(), /No Response Shown/);
    await fits("Audit History");
    console.log("PASS", width, "px, separate panel requests, responses, commits and missing results");
  }
  role = "Executive";
  await page.goto(`${origin}/assurance/`);
  await heading("Review Coverage");
  assert.equal(await exact("heading", "Review Queue").count(), 0);
  assert.equal(await exact("link", "Red Team Workspaces").count(), 0);
  const ready = page.waitForEvent("download");
  await button("Download Summary").click();
  const download = await ready;
  assert.equal(download.suggestedFilename(), "ARTEX-2.0-sample-2026-01-02.json");
  const report = JSON.parse(await readFile(await download.path(), "utf8"));
  assert.equal(report.title, `${brand} Executive Review Summary`);
  assert.deepEqual(report.counts, fresh.counts);
  assert.equal(report.asOf, fresh.asOf);
  assert.equal(report.workspace, fresh.workspace);
  assert(!("items" in report) && !JSON.stringify(report).includes("private fixture"));
  await fits("Executive Summary");
  console.log("PASS executive-only download and aggregate data boundary");
} catch (error) {
  if (issues.length) console.error("Unexpected requests or browser errors", issues);
  throw error;
} finally {
  await browser.close();
}
