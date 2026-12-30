// A real Chromium session against the temporary managed service. Only the
// local proxy's generated key is trusted, and no API responses are stubbed.
import assert from "node:assert/strict";
import { createHash, randomBytes, X509Certificate } from "node:crypto";
import { chromium } from "playwright-core";
import { withProxy } from "../../testing/release/reliability/proxy.mjs";

const password = () => randomBytes(24).toString("hex");

export async function verifyManagedUI(port, code) {
  await withProxy(port, async (origin, certificate) => {
    const key = new X509Certificate(certificate).publicKey.export({ type: "spki", format: "der" });
    const pin = createHash("sha256").update(key).digest("base64");
    const browser = await chromium.launch({ args: ["--ignore-certificate-errors-spki-list=" + pin] });
    try {
      const context = await browser.newContext({ serviceWorkers: "block", reducedMotion: "reduce" });
      const errors = [];
      await context.route("**/*", route => {
        if (new URL(route.request().url()).origin === origin) return route.continue();
        errors.push("Unexpected external request");
        return route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      page.on("pageerror", () => errors.push("Unexpected browser error"));
      page.on("response", response => {
        if (response.status() < 400) return;
        const path = new URL(response.url()).pathname;
        if (path === "/api/assurance/login" && response.status() === 428) return;
        errors.push(path + " returned " + response.status());
      });
      const button = (name, el = page) => el.getByRole("button", { name, exact: true });
      const heading = name => page.getByRole("heading", { name, exact: true }).waitFor();
      const input = name => page.getByLabel(name, { exact: true });
      const signedOut = async () => {
        await button("Sign Out").click();
        await heading("Red Team Workspaces");
        assert.ok(!(await context.cookies()).some(c => c.name === "__Host-art-assurance"));
      };
      async function choosePassword() {
        const next = password();
        await input("New Password").fill(next);
        await input("Confirm New Password").fill(next);
      }
      await page.goto(origin);
      await heading("Set Up Administrator");
      assert.equal(await page.title(), "Red Team Workspaces | ARTEX 2.0");
      await input("Setup Code").fill(code);
      await choosePassword();
      await button("Set Up Administrator").click();
      await heading("Manage Accounts");
      const session = (await context.cookies()).find(c => c.name === "__Host-art-assurance");
      assert.ok(session?.secure && session.httpOnly && session.sameSite === "Strict");
      const reviewer = "qa-browser", temporary = password();
      await button("Create Account").click();
      const dialog = page.getByRole("dialog", { name: "Create Account" });
      await dialog.getByLabel("Username").fill(reviewer);
      await dialog.getByLabel("Role").selectOption("Reviewer");
      await input("Temporary Password").fill(temporary);
      await input("Confirm Temporary Password").fill(temporary);
      await button("Create Account", dialog).click();
      await button("Manage " + reviewer).waitFor();
      await signedOut();

      await input("Username").fill(reviewer);
      await input("Password").fill(temporary);
      await button("Sign In").click();
      await heading("Set Your Password");
      await choosePassword();
      await button("Set Password and Sign In").click();
      await heading("Red Team Engagements");
      assert.equal(await button("Create Account").count(), 0);
      await button("New Engagement").click();
      await heading("Engagement Brief");
      const draft = "QA Release Review";
      await input("Engagement Name").fill(draft);
      await button("Save Draft").click();
      await page.getByText("Draft saved.", { exact: true }).waitFor();
      await page.reload();
      await page.getByRole("button").filter({ hasText: draft }).click();
      await heading("Engagement Brief");
      assert.equal(await input("Engagement Name").inputValue(), draft);
      const nav = page.getByRole("navigation", { name: "Engagement Workspaces" });
      for (const title of ["Engagement Brief", "Red Team Log", "Shift Handover", "Finding Review", "Joint Debrief", "Client Report"]) {
        const control = button(title, nav);
        await control.click();
        await heading(title);
        assert.equal(await control.getAttribute("aria-current"), "page");
      }
      assert.equal(await button("Download JSON").count(), 0);
      assert.equal(await button("Print Full Report").count(), 0);
      await signedOut();
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
