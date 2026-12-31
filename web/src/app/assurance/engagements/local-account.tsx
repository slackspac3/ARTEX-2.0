"use client";

import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { KeyRound } from "lucide-react";

import { PRODUCT_NAME } from "@/config/brand";
import { apiFetch } from "@/lib/api-fetch";
import "./local-account.css";

// Managed credentials use only same-origin session cookies. Never attach panel tokens or redirect 401 login failures.
export async function accountRequest<T>(
  path: "login" | "password" | "accounts" | "logout",
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  const response = await apiFetch(`/assurance/${path}`, {
    credentials: "same-origin",
    redirect: "error",
    cache: "no-store",
    signal,
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const wait = Number(response.headers.get("Retry-After"));
    throw Object.assign(new Error("Account request failed."), {
      status: response.status,
      retryAfter: Number.isSafeInteger(wait) && wait > 0 && wait <= 60 ? wait : undefined,
    });
  }
  return response.status === 204 ? (undefined as T) : response.json();
}
export function accountStatus(err: unknown) {
  return err instanceof Error && "status" in err ? err.status : 0;
}

export function waitMessage(err: unknown, operation = "Sign-in") {
  const seconds = err instanceof Error && "retryAfter" in err ? err.retryAfter : undefined;
  return typeof seconds === "number"
    ? `${operation} is temporarily paused. Try again in ${seconds} ${seconds === 1 ? "second" : "seconds"}.`
    : `${operation} is temporarily paused. Wait a minute before trying again.`;
}

export function validUsername(name: string) {
  return /^[a-z][a-z0-9._-]{2,63}$/.test(name);
}
const passwordHelp =
  "Use at least 15 characters and no more than 72 UTF-8 bytes. Avoid control characters. Spaces alone are invalid.";
export function passwordError(next: string, confirmation: string, previous?: string) {
  if (
    !next.trim() ||
    Array.from(next).length < 15 ||
    new TextEncoder().encode(next).length > 72 ||
    Array.from(next).some((ch) => {
      const n = ch.charCodeAt(0);
      return n < 32 || (n >= 127 && n <= 159);
    })
  )
    return passwordHelp;
  if (next !== confirmation) return "The passwords do not match. Enter the same password twice.";
  if (next === previous) return "Choose a different password.";
  return "";
}
export function PasswordFields({ temporary = false }: { temporary?: boolean }) {
  const hint = useId();
  return (
    <>
      <label>
        {temporary ? "Temporary Password" : "New Password"}
        <input type="password" name="newPassword" autoComplete="new-password" aria-describedby={hint} required />
      </label>
      <small id={hint}>{passwordHelp}</small>
      <label>
        {temporary ? "Confirm Temporary Password" : "Confirm New Password"}
        <input type="password" name="confirmation" autoComplete="new-password" required />
      </label>
    </>
  );
}

export function AccountDialog({
  title,
  busy,
  close,
  children,
}: {
  title: string;
  busy: boolean;
  close: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="la la-dialog"
      aria-labelledby={id}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <h2 id={id}>{title}</h2>
      {children}
    </dialog>
  );
}

export function LocalSignIn({
  title,
  destination,
  setup = false,
}: {
  title: string;
  destination: string;
  setup?: boolean;
}) {
  const [replace, setReplace] = useState(false);
  const choosePassword = setup === true || replace;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (replace) formRef.current?.querySelector<HTMLInputElement>('input[name="newPassword"]')?.focus();
  }, [replace]);
  function back() {
    formRef.current?.reset();
    setReplace(false);
    setError("");
    formRef.current?.querySelector("input")?.focus();
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const username = setup
      ? "admin"
      : String(fields.get("username") ?? "")
          .trim()
          .toLowerCase();
    const password = String(fields.get("password") ?? "");
    const newPassword = String(fields.get("newPassword") ?? "");
    if (!validUsername(username))
      return setError("Use 3 to 64 letters, numbers, periods, hyphens or underscores. Start with an English letter.");
    if (choosePassword) {
      const issue = passwordError(newPassword, String(fields.get("confirmation") ?? ""), password);
      if (issue) return setError(issue);
    }
    setBusy(true);
    setError("");
    try {
      await accountRequest("login", { username, password, ...(choosePassword ? { newPassword } : {}) });
      formRef.current?.reset();
      window.location.replace(destination);
    } catch (err) {
      const status = accountStatus(err);
      if (setup && status === 401)
        setError(
          "Setup failed. Check the one-hour code or ask the installer for a new one. If setup is complete, reload to sign in.",
        );
      else if (status === 428) setReplace(true);
      else if (status === 401) {
        back();
        setError("Sign-in failed. Check your username and password or ask an administrator for a reset.");
      } else if (status === 400 && replace) setError("Choose a different password that meets the requirements.");
      else if (status === 429) setError(waitMessage(err));
      else setError("Could not sign in. Check your connection and try again.");
      setBusy(false);
    }
  }
  return (
    <section className="la la-gate" lang="en" dir="ltr" aria-label="Workspace Access">
      <div className="la-login">
        <header className="la-brand">
          <span aria-hidden="true" />
          {PRODUCT_NAME}
        </header>
        <h1>{setup ? "Set Up Administrator" : replace ? "Set Your Password" : title}</h1>
        <p className="la-sub">
          {setup
            ? "Enter the one-hour setup code from the installer and choose a permanent password for the local admin account."
            : replace
              ? "Replace your temporary password to finish signing in."
              : "Use the local account issued by your workspace administrator."}
        </p>
        <form ref={formRef} method="post" onSubmit={submit}>
          <fieldset disabled={busy}>
            {!setup && (
              <label>
                Username
                <input
                  name="username"
                  autoComplete="username"
                  required
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={64}
                  readOnly={replace}
                />
              </label>
            )}
            <label hidden={replace}>
              {setup ? "Setup Code" : "Password"}
              <input
                type="password"
                name="password"
                autoComplete={setup ? "one-time-code" : "current-password"}
                required
                readOnly={replace}
              />
            </label>
            {choosePassword && <PasswordFields />}
            {error && (
              <p role="alert" className="la-error">
                {error}
              </p>
            )}
            <button type="submit" className="la-primary">
              {setup ? "Set Up Administrator" : replace ? "Set Password and Sign In" : "Sign In"}
            </button>
            {replace && (
              <button type="button" onClick={back}>
                Back to Sign In
              </button>
            )}
          </fieldset>
        </form>
        {busy && <p role="status">Checking your account…</p>}
        {!setup && !replace && (
          <p className="la-sub">Forgot your password? Ask an administrator for a temporary password.</p>
        )}
      </div>
    </section>
  );
}

export function ChangePassword({
  destination,
  disabled = false,
  username,
}: {
  destination: string;
  disabled?: boolean;
  username?: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function close() {
    setOpen(false);
    setError("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get("password") ?? "");
    const newPassword = String(fields.get("newPassword") ?? "");
    const issue = passwordError(newPassword, String(fields.get("confirmation") ?? ""), password);
    if (issue) return setError(issue);
    setBusy(true);
    setError("");
    try {
      await accountRequest("password", { password, newPassword });
      form.reset();
      window.location.replace(destination);
    } catch (err) {
      const status = accountStatus(err);
      if (status === 401 || status === 403)
        setError("Check your current password. If your session has ended, sign in again.");
      else if (status === 400) setError("Choose a different password that meets the requirements.");
      else if (status === 429) setError(waitMessage(err, "Password verification"));
      else setError("The change could not be confirmed. Sign in again to check your account.");
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className="la-password" disabled={disabled} onClick={() => setOpen(true)}>
        <KeyRound size={16} aria-hidden="true" />
        Change Password
      </button>
      {open && (
        <AccountDialog title="Change Password" busy={busy} close={close}>
          <p className="la-sub">Saving ends all your workspace sessions. Sign in again with your new password.</p>
          <form method="post" onSubmit={submit}>
            <fieldset disabled={busy}>
              <input hidden autoComplete="username" name="username" value={username ?? ""} readOnly />
              <label>
                Current Password
                <input type="password" name="password" autoComplete="current-password" required />
              </label>
              <PasswordFields />
              {error && (
                <p role="alert" className="la-error">
                  {error}
                </p>
              )}
              <div className="la-actions">
                <button type="button" onClick={close}>
                  Cancel
                </button>
                <button type="submit" className="la-primary">
                  Save Password
                </button>
              </div>
            </fieldset>
          </form>
        </AccountDialog>
      )}
    </>
  );
}
