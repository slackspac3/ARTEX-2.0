"use client";

import { type FormEvent, useEffect, useState } from "react";

import { RefreshCw, UserPlus } from "lucide-react";

import { PRODUCT_NAME } from "@/config/brand";
import type { Access } from "@/lib/assurance";

import {
  AccountDialog,
  accountRequest,
  accountStatus,
  ChangePassword,
  PasswordFields,
  passwordError,
  validUsername,
} from "./local-account";

type Account = {
  id: string;
  username: string;
  role: Exclude<Access["role"], "Local">;
  enabled: boolean;
  locked: boolean;
  mustChange: boolean;
};
const labels = {
  create: "Create Account",
  reset: "Reset Password",
  role: "Change Role",
  disable: "Disable Account",
  enable: "Enable Account",
  revoke: "Revoke Sessions",
};
type Action = keyof typeof labels;
const notes = {
  create: "Share the temporary password privately. This person must change it at first sign-in.",
  reset:
    "This clears the sign-in pause and ends all active sessions. The user must change the temporary password on their next sign-in.",
  role: "The new role replaces the current role and ends all active sessions.",
  disable: "This ends all sessions and blocks future sign-ins. Existing audit records are retained.",
  enable: "This allows the user to sign in again. A temporary password is still required if a reset is pending.",
  revoke: "This ends all active sessions for the account. The user can sign in again with their existing password.",
};
const description = {
  Administrator: "Manages local accounts. Cannot open engagement reports.",
  Reviewer: "Writes findings and submits reports for independent review.",
  Publisher: "Approves eligible reports and exports approved versions.",
  Executive: "Reads summary totals and downloads an executive report.",
  Auditor: "Reads audit history and reviews the current summary.",
};
function Editor({
  target,
  standalone,
  close,
  processed,
}: {
  target: Account | "create";
  standalone: boolean;
  close: () => void;
  processed: (status: string) => void;
}) {
  const [action, setAction] = useState<Action>(target === "create" ? "create" : "reset");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const roles = Object.keys(description).filter(
    (r) => !standalone || !["Executive", "Auditor"].includes(r),
  ) as Account["role"][];
  const [role, setRole] = useState<Account["role"]>("Reviewer");
  const create = target === "create";
  const temporary = action === "reset" || create;
  const roleChange = action === "role" || create;
  const options: Action[] = create ? [] : ["reset", "role", target.enabled ? "disable" : "enable", "revoke"];
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const username = create
      ? String(fields.get("username") ?? "")
          .trim()
          .toLowerCase()
      : target.username;
    if (create && !validUsername(username))
      return setError("Start with an English letter. Use 3 to 64 letters, numbers, periods, hyphens or underscores.");
    const password = String(fields.get("newPassword") ?? "");
    if (temporary) {
      const issue = passwordError(password, String(fields.get("confirmation") ?? ""));
      if (issue) return setError(issue);
    }
    const body = {
      action,
      ...(create ? { username } : { id: target.id }),
      ...(temporary ? { password } : {}),
      ...(roleChange ? { role } : {}),
    };
    setError("");
    setBusy(true);
    try {
      await accountRequest("accounts", body);
      form.reset();
      const message = {
        create: "Account created",
        role: "Role changed",
        reset: "Password reset",
        disable: "Account disabled",
        enable: "Account enabled",
        revoke: "Sessions revoked",
      };
      processed(`${message[action]} for ${username}.`);
    } catch (err) {
      const status = accountStatus(err);
      if (status === 401) window.location.reload();
      else if (status === 403) setError("Your account cannot perform this action.");
      else if (status === 404) setError("The account could not be found. Cancel and refresh the list.");
      else if (status === 409)
        setError(
          create
            ? "This username is unavailable. Choose another."
            : "The account changed. Cancel and refresh the list.",
        );
      else if (status === 400) setError("Check the supplied values and try again.");
      else setError("The change could not be confirmed. Cancel and refresh the list before retrying.");
      setBusy(false);
    }
  }
  return (
    <AccountDialog title={create ? "Create Account" : `Manage ${target.username}`} busy={busy} close={close}>
      <form method="post" onSubmit={save}>
        <fieldset disabled={busy}>
          {create ? (
            <label>
              Username
              <input
                name="username"
                required
                maxLength={64}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="none"
              />
            </label>
          ) : (
            <label>
              Action
              <select
                aria-label="Action"
                value={action}
                onChange={(e) => {
                  setError("");
                  setAction(e.target.value as Action);
                  setRole(target.role);
                }}
              >
                {options.map((k) => (
                  <option value={k} key={k}>
                    {labels[k]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {create && (
            <small>
              Start with an English letter. Use 3 to 64 letters, digits, periods, hyphens or underscores. Usernames are
              saved in lowercase.
            </small>
          )}
          {roleChange && (
            <>
              <label>
                Role
                <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value as Account["role"])}>
                  {roles.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <small>{description[role]}</small>
            </>
          )}
          {temporary && <PasswordFields temporary />}
          <p className="la-sub">{notes[action]}</p>
          {error && (
            <p role="alert" className="la-error">
              {error}
            </p>
          )}
          <div className="la-actions">
            <button type="button" onClick={close}>
              Cancel
            </button>
            <button
              type="submit"
              className={action === "disable" ? "la-danger" : "la-primary"}
              disabled={!create && roleChange && role === target.role}
            >
              {labels[action]}
            </button>
          </div>
        </fieldset>
      </form>
    </AccountDialog>
  );
}

export function AccountManager({ access, standalone = false }: { access: Access; standalone?: boolean }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [edit, setEdit] = useState<Account | "create" | null>(null);
  const [filter, setFilter] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(-1);
  const [revision, refresh] = useState(0);
  const loading = loaded !== revision;
  const canManage =
    access.managed && access.authenticated && access.role === "Administrator" && Boolean(access.accountId);
  useEffect(() => {
    if (!canManage) return;
    const ctl = new AbortController();
    setError("");
    accountRequest<Account[]>("accounts", undefined, ctl.signal)
      .then((rows) => {
        if (!ctl.signal.aborted) setAccounts(rows);
      })
      .catch((err) => {
        if (ctl.signal.aborted) return;
        setAccounts([]);
        if (accountStatus(err) === 401) window.location.reload();
        else setError("Could not load the accounts. Check your connection and refresh.");
      })
      .finally(() => {
        if (!ctl.signal.aborted) setLoaded(revision);
      });
    return () => ctl.abort();
  }, [revision, canManage]);
  if (!canManage) return <p role="alert">Account management requires an administrator session. Sign in again.</p>;
  const rows = accounts.filter((a) => a.username.includes(filter.trim().toLowerCase()));
  const Heading = standalone ? "h1" : "h2";
  function processed(text: string) {
    setEdit(null);
    setMessage(text);
    setFilter("");
    refresh((n) => n + 1);
  }
  return (
    <section className="la la-panel">
      <div className="la-head">
        <div>
          <Heading>Manage Accounts</Heading>
          <p className="la-sub">Assign workspace roles and manage access. Account changes are audited.</p>
        </div>
        <button type="button" className="la-primary" onClick={() => setEdit("create")} disabled={loading}>
          <UserPlus size={16} aria-hidden="true" /> Create Account
        </button>
      </div>
      <div className="la-filter">
        <label>
          Find Account
          <input
            type="search"
            autoComplete="off"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search by username"
          />
        </label>
        <button
          type="button"
          onClick={() => {
            setMessage("");
            refresh((n) => n + 1);
          }}
          disabled={loading}
        >
          <RefreshCw size={15} aria-hidden="true" />
          Refresh Accounts
        </button>
      </div>
      {message && (
        <p role="status" className="la-success">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="la-error">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">Loading accounts…</p>
      ) : (
        !error && (
          <div className="la-records">
            <div className="la-row la-columns" aria-hidden="true">
              <span>Username</span>
              <span>Role</span>
              <span>Status</span>
              <span>Actions</span>
            </div>
            {rows.map((a) => {
              const self = a.id === access.accountId || a.username === access.username;
              return (
                <div key={a.id} className="la-row">
                  <span className="la-name">
                    {a.username}
                    {self && <small>Your Account</small>}
                  </span>
                  <span>{a.role}</span>
                  <div className="la-states">
                    <span data-enabled={a.enabled}>{a.enabled ? "Enabled" : "Disabled"}</span>
                    {a.locked && <small>Sign-In Paused</small>}
                    {a.mustChange && <small>Password Change Required</small>}
                  </div>
                  {!self && (
                    <button type="button" aria-label={`Manage ${a.username}`} onClick={() => setEdit(a)}>
                      Manage
                    </button>
                  )}
                </div>
              );
            })}
            {!rows.length && <p className="la-sub">No matching accounts.</p>}
          </div>
        )
      )}
      {edit && <Editor target={edit} standalone={standalone} close={() => setEdit(null)} processed={processed} />}
    </section>
  );
}

export function StandaloneAccounts({ access }: { access: Access }) {
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    try {
      await accountRequest("logout", {});
      window.location.replace("/");
    } catch {
      setError(true);
      setBusy(false);
    }
  }
  return (
    <main className="la la-admin">
      <header className="la-bar">
        <div className="la-brand">
          <span aria-hidden="true" /> {PRODUCT_NAME}
        </div>
        <div className="la-who">
          {access.username} · {access.role}
          <small>
            {access.workspace}
            {access.expires && ` · Session ends at ${new Date(access.expires).toLocaleTimeString()}`}
          </small>
        </div>
        <div className="la-actions">
          <ChangePassword destination="/" username={access.username} disabled={busy} />
          <button type="button" onClick={logout} disabled={busy}>
            Sign Out
          </button>
        </div>
      </header>
      {error && (
        <p role="alert" className="la-error">
          Sign-out could not be confirmed. Try again before leaving this device.
        </p>
      )}
      <AccountManager access={access} standalone />
    </main>
  );
}
