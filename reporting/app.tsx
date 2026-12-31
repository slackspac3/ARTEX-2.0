import { createRoot } from "react-dom/client";

import { StandaloneAccounts } from "../web/src/app/assurance/engagements/account-manager";
import { LocalSignIn } from "../web/src/app/assurance/engagements/local-account";
import { Workspace } from "../web/src/app/assurance/engagements/workspace";
import { PRODUCT_NAME } from "../web/src/config/brand";
import { apiFetch } from "./api-fetch";
import "./reset.css";

const node = document.getElementById("root");
if (!node) throw new Error("Missing reporting root.");
const root = createRoot(node);

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await apiFetch(`/assurance/${path}`, init);
  if (!response.ok) {
    const validation = path === "engagements" && response.status === 400
      ? await response.json().catch(() => null) : undefined;
    throw Object.assign(new Error("Request failed"), { status: response.status, validation });
  }
  return response.status === 204 ? (undefined as T) : response.json();
}
async function main() {
  const access = await request<Parameters<typeof Workspace>[0]["access"]>("access");
  if (!access.authenticated) {
    if (!access.managed) throw new Error("Missing workspace access.");
    root.render(
      <main>
        <LocalSignIn setup={access.setupRequired} title="Red Team Workspaces" destination="/" />
      </main>,
    );
    return;
  }
  if (access.managed) {
    const remaining = Date.parse(access.expires ?? "") - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) throw new Error("Invalid session");
    // Workspace manages its own expiry so an unsaved draft can be locked.
    if (!["Reviewer", "Publisher"].includes(access.role)) {
      setTimeout(() => {
        root.unmount();
        window.location.replace("/");
      }, remaining);
    }
    if (access.role === "Administrator") {
      root.render(<StandaloneAccounts access={access} />);
      return;
    }
  }
  const permitted = access.managed ? ["Reviewer", "Publisher"].includes(access.role) : access.role === "Local";
  if (!permitted) {
    root.render(
      <main className="ew-gate">
        <strong>{PRODUCT_NAME}</strong>
        <h1>Reporting Access Required</h1>
        <p>Use a Reviewer or Publisher account to open reports. Administrators can manage accounts.</p>
        <button
          type="button"
          onClick={async () => {
            await request("logout", { method: "POST" });
            window.location.replace("/");
          }}
        >
          Sign Out
        </button>
      </main>,
    );
    return;
  }
  root.render(<Workspace access={access} request={request} standalone />);
}
window.addEventListener("pageshow", (e) => {
  if (e.persisted) window.location.reload();
});
main().catch(() =>
  root.render(
    <main className="ew-gate">
      <strong>{PRODUCT_NAME}</strong>
      <h1>Reporting Unavailable</h1>
      <p>Check the reporting service and your sign-in settings.</p>
      <a href="/">Try Again</a>
    </main>,
  ),
);
