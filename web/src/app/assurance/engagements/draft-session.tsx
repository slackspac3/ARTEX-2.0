import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { PRODUCT_NAME } from "@/config/brand";
import type { Access } from "@/lib/assurance";

import { accountRequest, accountStatus, waitMessage } from "./local-account";
import { recoveryDeadline, sameAccount, warningWindow } from "./model";

export type FetchRecord = <T>(path: string, init?: RequestInit) => Promise<T>;

// The workspace keeps the draft in React state only. On expiry it unmounts all
// its fields, aborts pending work and renders only the reauthentication form.
export function useDraftSession(initial: Access, fetchRecord: FetchRecord) {
  const [access, setAccess] = useState(initial);
  const [deadline, setDeadline] = useState<number>();
  const [warning, setWarning] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const expires = Date.parse(access.expires ?? "");
  const lock = useCallback(() => {
    pending.current?.abort();
    const until = recoveryDeadline(expires, Date.now());
    setDeadline((old) => old ?? until);
  }, [expires]);

  useEffect(() => {
    if (!access.managed) return;
    if (deadline !== undefined) {
      const timer = window.setTimeout(() => setDeadline(0), Math.max(0, deadline - Date.now()));
      return () => window.clearTimeout(timer);
    }
    const ctl = new AbortController();
    pending.current = ctl;
    const remaining = expires - Date.now();
    const reminder = window.setTimeout(() => setWarning(true), Math.max(0, remaining - warningWindow));
    const end = window.setTimeout(lock, Math.max(0, remaining));
    async function check() {
      if (document.hidden || ctl.signal.aborted) return;
      if (Date.now() >= expires) return lock();
      try {
        const current = await fetchRecord<Access>("access", { signal: ctl.signal });
        if (!ctl.signal.aborted && !sameAccount(access, current, Date.now())) lock();
      } catch {
        if (!ctl.signal.aborted) lock();
      }
    }
    document.addEventListener("visibilitychange", check);
    return () => {
      ctl.abort();
      window.clearTimeout(reminder);
      window.clearTimeout(end);
      document.removeEventListener("visibilitychange", check);
    };
  }, [access, expires, deadline, fetchRecord, lock]);

  const request = useCallback(
    async <T,>(path: string, init?: RequestInit) => {
      if (!access.managed) return fetchRecord<T>(path, init);
      const ctl = pending.current;
      if (!ctl || ctl.signal.aborted) throw new Error("Session has ended.");
      const signal = init?.signal ? AbortSignal.any([ctl.signal, init.signal]) : ctl.signal;
      try {
        if (!access.accountId || !(Date.now() < expires)) throw Object.assign(new Error(), { status: 401 });
        const headers = new Headers(init?.headers);
        if (path.startsWith("engagements")) headers.set("X-ARTEX-Account-ID", access.accountId);
        const result = await fetchRecord<T>(path, { ...init, headers, signal });
        signal.throwIfAborted();
        if (Date.now() >= expires) throw Object.assign(new Error(), { status: 401 });
        return result;
      } catch (err) {
        if (!signal.aborted && accountStatus(err) === 401) lock();
        throw err;
      }
    },
    [access, expires, fetchRecord, lock],
  );

  function resume(current: Access) {
    if (deadline && Date.now() < deadline && sameAccount(access, current, Date.now())) {
      setAccess(current);
      setWarning(false);
      setDeadline(undefined);
      return true;
    }
    return false;
  }
  return { access, deadline, request, warning, resume, discard: () => setDeadline(0) };
}

export function LeaveWorkspace({ destination }: { destination: string }) {
  useEffect(() => {
    // Allow the unsaved changes listener to detach before navigation.
    const timer = window.setTimeout(() => window.location.replace(destination), 0);
    return () => window.clearTimeout(timer);
  }, [destination]);
  return (
    <main className="ew-gate">
      <p role="status">Closing the workspace…</p>
    </main>
  );
}

export function DraftLocked({
  access,
  deadline,
  request,
  resume,
  discard,
}: {
  access: Access;
  deadline: number;
  request: FetchRecord;
  resume: (current: Access) => boolean;
  discard: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const attempt = useRef<AbortController | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
    return () => attempt.current?.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || Date.now() >= deadline) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const username = String(data.get("username") ?? "")
      .trim()
      .toLowerCase();
    const password = String(data.get("password") ?? "");
    form.reset();
    setBusy(true);
    setError("");
    const ctl = new AbortController();
    attempt.current = ctl;
    const { signal } = ctl;
    try {
      const existing = await request<Access>("access", { signal });
      if (existing.authenticated && !sameAccount(access, existing, Date.now())) {
        setError("Another account is active. Sign out of that account in a separate tab before resuming.");
        return;
      }
      if (username !== access.username || Date.now() >= deadline) throw new Error();
      await accountRequest("login", { username, password }, signal);
      const current = await request<Access>("access", { signal });
      if (!signal.aborted && !resume(current)) throw new Error();
    } catch (err) {
      if (!signal.aborted)
        setError(
          accountStatus(err) === 429
            ? waitMessage(err)
            : "Could not resume the draft. Check your connection and sign in with the original account.",
        );
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  return (
    <main className="la la-gate" lang="en" dir="ltr">
      <section className="la-login">
        <header className="la-brand">
          <span aria-hidden="true" />
          {PRODUCT_NAME}
        </header>
        <h1 ref={title} tabIndex={-1}>
          Draft Locked
        </h1>
        <p>
          Your session ended. Sign in with the same account before{" "}
          <strong>{new Date(deadline).toLocaleTimeString()}</strong> to resume.
        </p>
        <p>Unsaved changes stay in this tab only. Closing or refreshing the tab will discard them.</p>
        <form method="post" onSubmit={submit}>
          <fieldset disabled={busy}>
            <label>
              Username
              <input
                name="username"
                autoComplete="username"
                required
                autoCapitalize="none"
                spellCheck={false}
                maxLength={64}
              />
            </label>
            <label>
              Password
              <input name="password" type="password" autoComplete="current-password" required />
            </label>
            {error && (
              <p className="la-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="la-primary">
              Resume Draft
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Discard this unsaved draft?")) discard();
              }}
            >
              Discard Draft
            </button>
          </fieldset>
        </form>
        {busy && <p role="status">Checking your account…</p>}
      </section>
    </main>
  );
}
