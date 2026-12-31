// Synthetic credentials and responses only. The real-service test lives in managed.mjs.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const fixture = JSON.parse(await readFile(new URL("../../internal/assurance/testdata/harbor.json", import.meta.url)));
const stamp = "2026-10-01T12:00:00Z";
const record = {
  id: "7", revision: 5, updated: stamp, stage: "approved", name: fixture.data.name, data: fixture.data,
  isEditor: false, contributed: false, accepted: true, reason: "", sharedAdministrator: true,
};
const receipt = {
  revision: 3, approved: stamp, sha256: "abc123ef".repeat(8),
  reviewer: "aaa000111bbb", publisher: "ccc222333ddd", sharedAdministrator: true,
};
const archive = { ...receipt, report: { ...fixture.release, approved: stamp, revision: 3 } };

export async function verifyEditor({ page, origin, open, inspect, button, input, heading, failures }) {
  const start = Date.now();
  const user = {
    authenticated: true, managed: true, workspace: "practice", role: "Reviewer",
    username: "demo", accountId: "first", expires: new Date(start + 240_000).toISOString(),
  };
  const session = { ...user, expires: new Date(start + 3_600_000).toISOString() };
  const other = { ...session, accountId: "different" };
  const logout = { managed: true, authenticated: false };
  let access = user, next = other, file = record, writes = 0;
  await page.clock.install({ time: new Date(start) });
  await page.route("**/api/assurance/**", route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.slice("/api/assurance/".length);
    if (url.origin !== origin) return route.abort();
    if (request.method() === "GET" && path === "access") return route.fulfill({ json: access });
    if (request.method() === "POST" && path === "login") {
      access = next;
      return route.fulfill({ status: 204 });
    }
    if (request.headers()["x-artex-account-id"] !== access.accountId)
      failures.push("The editor did not bind the request to the signed-in account.");
    if (path === "engagements" && request.method() === "POST") {
      if (request.postDataJSON().action !== "save") failures.push("Unexpected report action");
      if (++writes === 1) return route.fulfill({
        status: 400,
        json: {error: "invalid_report_text", field: "objective", message: "In Objective, check the text."},
      });
      access = logout;
      return route.fulfill({ status: 401, json: {} });
    }
    if (request.method() === "GET") {
      if (path === "engagements") return route.fulfill({ json: [file] });
      if (path === "engagements/7") return route.fulfill({ json: file });
      if (path === "engagements/7/approvals") return route.fulfill({ json: [receipt] });
      if (path === "engagements/7/approvals/3" && access.role === "Publisher" && !file.contributed)
        return route.fulfill({ json: archive });
    }
    failures.push("Unexpected request in the editor fixture");
    return route.abort();
  });

  await open(user, "Red Team Engagements");
  await heading("Session Ending Soon");
  await button("New Engagement").click();
  const draft = "آزمایش می‌کنیم 👩‍💻";
  const supplementary = "🌍".repeat(120);
  await input("Engagement Name").fill(supplementary);
  assert.equal(await input("Engagement Name").inputValue(), supplementary);
  assert.equal(await input("Engagement Name").getAttribute("aria-invalid"), null);
  await input("Engagement Name").fill("X".repeat(121));
  assert.equal(await input("Engagement Name").getAttribute("aria-invalid"), "true");
  await input("Engagement Name").fill(draft);
  assert.equal(await input("Engagement Name").evaluate(el => getComputedStyle(el).direction), "rtl");
  await button("Save Before Timeout").click();
  await page.getByText("In Objective, check the text.", { exact: true }).waitFor();
  assert.equal(await input("Engagement Name").inputValue(), draft);
  await inspect("Session Warning");
  access = logout;
  await page.clock.fastForward(241_000);
  await heading("Draft Locked");
  await inspect("Locked Draft");
  const hidden = async () => {
    assert.equal(await input("Engagement Name").count(), 0);
    assert(!(await page.content()).includes(draft));
    assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
  };
  await hidden();

  async function resume() {
    await input("Username").fill("demo");
    await input("Password").fill("synthetic-input");
    await button("Resume Draft").click();
  }
  // Same account name with another account ID must not release the draft.
  await resume();
  await page.getByRole("alert").filter({ hasText: "Could not resume" }).waitFor();
  await hidden();
  next = session;
  access = logout;
  await resume();
  await heading("Engagement Brief");
  assert.equal(await input("Engagement Name").inputValue(), draft);
  assert.equal(writes, 1, "Recovery must not retry an unconfirmed save.");
  await button("Save Draft").click();
  await heading("Draft Locked"); // 401, before scheduled expiry
  await hidden();
  await page.clock.fastForward(301_000);
  await heading("Red Team Workspaces");
  await hidden();
  assert.equal(writes, 2);

  const nav = page.getByRole("navigation", { name: "Engagement Workspaces" });
  async function openRecord(person, state) {
    access = person;
    file = { ...record, ...state };
    await open(access, "Red Team Engagements");
    await page.getByRole("button").filter({ hasText: record.name }).click();
    await heading("Engagement Brief");
  }
  const publisher = { ...other, role: "Publisher", username: "peer" };
  await openRecord(publisher, { stage: "submitted" });
  await nav.getByRole("button", { name: "Finding Review" }).click();
  await heading("Shared Administration");
  await page.getByText(/I confirmed that the author and approver/).waitFor();
  assert(await button("Approve Report").isDisabled());
  for (const [person, contributed] of [[session, false], [publisher, true], [publisher, false]]) {
    await openRecord(person, { contributed });
    await nav.getByRole("button", { name: "Client Report" }).click();
    await heading("Client Report");
    const canRead = person.role === "Publisher" && !contributed;
    assert.equal(await button("Download JSON").count(), canRead ? 1 : 0);
    await button("Approval History").click();
    await heading("Revision 3");
    await heading("Shared Administration");
    await page.getByText(receipt.sha256, { exact: true }).waitFor();
    assert.equal(await button("View Revision 3").count(), canRead ? 1 : 0);
    if (!canRead) continue;
    await inspect("Approval History");
    await button("View Revision 3").click();
    await heading("Archived Report");
    await heading("Executive Brief");
    assert.equal(await button("Print Full Report").count(), 0);
    assert.equal(await button("Download JSON").count(), 0);
    assert.equal(await page.locator(".ew-printable").count(), 0);
    await inspect("Archived Report");
    await button("Back to Approval History").click();
    await button("Back to Current Report").click();
    await button("Download JSON").waitFor();
  }
  assert.equal(writes, 2);
}
