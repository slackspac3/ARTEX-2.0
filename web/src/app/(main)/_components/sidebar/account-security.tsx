"use client";

import { useEffect, useState } from "react";

import { Globe, Laptop, RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { PRODUCT_NAME } from "@/config/brand";
import { intlLocale, t } from "@/i18n";
import { api } from "@/lib/api";
import { ApiError, getToken } from "@/lib/api-fetch";

type Snapshot = Awaited<ReturnType<typeof api.accountSessions>>;

function moment(iso: string) {
  return new Date(iso).toLocaleString(intlLocale, { dateStyle: "medium", timeStyle: "short" });
}

function SessionReview() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [request, setRequest] = useState(() => new AbortController());
  const [token] = useState(() => getToken());

  useEffect(() => {
    const ctrl = new AbortController();
    const signal = AbortSignal.any([ctrl.signal, request.signal, AbortSignal.timeout(10000)]);
    const unavailable = t("Could not verify sessions. Try again.");
    const changed = () => {
      if (token === getToken()) return;
      ctrl.abort();
      setSnapshot(null);
      setPassword("");
      setLoadError(t("Sign in again to manage sessions."));
    };
    window.addEventListener("storage", changed);
    changed();
    if (!ctrl.signal.aborted) {
      api
        .accountSessions(signal)
        .then((data) => {
          if (ctrl.signal.aborted) return;
          if (
            !Array.isArray(data?.sessions) ||
            !data.sessions[0]?.current ||
            !Number.isSafeInteger(data.total) ||
            data.sessions.length !== Math.min(20, data.total) ||
            typeof data.https !== "boolean" ||
            typeof data.username !== "string" ||
            !Number.isFinite(Date.parse(data.observed_at)) ||
            data.sessions.some(
              (item, i) =>
                item.current !== (i === 0) ||
                typeof item.browser !== "string" ||
                ![item.created_at, item.last_seen_at, item.expires_at].every((iso) => Number.isFinite(Date.parse(iso))),
            )
          )
            throw new Error();
          if (token !== getToken()) changed();
          else setSnapshot(data);
        })
        .catch((err) => {
          if (!ctrl.signal.aborted && !request.signal.aborted)
            setLoadError(
              err instanceof ApiError && err.status === 403 ? t("Sign in again to manage sessions.") : unavailable,
            );
        });
    }
    return () => {
      ctrl.abort();
      window.removeEventListener("storage", changed);
    };
  }, [request, token]);

  function resetForm() {
    setPassword("");
    setConfirm(false);
    setActionError("");
  }

  function refresh() {
    resetForm();
    setSnapshot(null);
    setLoadError("");
    setMessage("");
    request.abort();
    setRequest(new AbortController());
  }

  async function revoke(e: React.FormEvent) {
    e.preventDefault();
    if (!password || saving || !snapshot || !confirm || token !== getToken()) return;
    setSaving(true);
    setActionError("");
    try {
      const result = await api.revokeOtherSessions(password);
      if (token !== getToken()) return;
      if (!Number.isSafeInteger(result?.revoked) || result.revoked < 0) throw new Error();
      refresh();
      setMessage(t("Sessions Ended ({count})", { count: result.revoked }));
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      setActionError(
        status === 403 || status === 400
          ? t("Check your current password.")
          : status === 429
            ? t("Too many attempts. Try again later.")
            : t("Sign-out could not be confirmed. Refresh to check."),
      );
    } finally {
      setPassword("");
      setSaving(false);
    }
  }

  if (loadError)
    return (
      <div className="space-y-4">
        <p role="alert">{loadError}</p>
        <Button variant="outline" onClick={refresh}>
          {t("Retry")}
        </Button>
      </div>
    );
  if (!snapshot)
    return (
      <div role="status" className="flex gap-2 py-6">
        <Spinner />
        {t("Loading…")}
      </div>
    );
  const [current, ...others] = snapshot.sessions;
  return (
    <div className="min-w-0 space-y-5">
      <div className="rounded-xl border bg-muted/30 p-4">
        <div className="flex items-start gap-3">
          <Laptop aria-hidden="true" className="mt-1 size-5 shrink-0" />
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="break-words font-medium">
              {t("This Session")} · {snapshot.username}
            </h3>
            <p className="text-muted-foreground text-xs">
              {current.browser || t("Unknown Browser")} · {t("Password")}
            </p>
          </div>
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            aria-label={t("Refresh")}
            title={t("Refresh")}
            onClick={refresh}
            disabled={saving}
          >
            <RefreshCw aria-hidden="true" />
          </Button>
        </div>
        <dl className="my-4 grid gap-3 border-y py-3 sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground text-xs">{t("Signed In")}</dt>
            <dd>
              <time dateTime={current.created_at}>{moment(current.created_at)}</time>
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">{t("Expires")}</dt>
            <dd>
              <time dateTime={current.expires_at}>{moment(current.expires_at)}</time>
            </dd>
          </div>
        </dl>
        <p className="flex items-start gap-2 text-sm">
          {snapshot.https ? (
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          ) : (
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
          )}
          {snapshot.https
            ? t("{productName} or its trusted proxy confirmed HTTPS.", { productName: PRODUCT_NAME })
            : t("{productName} could not confirm HTTPS. Check the connection before entering your password.", {
                productName: PRODUCT_NAME,
              })}
        </p>
      </div>
      <div>
        <h3 className="font-medium">
          {t("Other Sessions")} ({snapshot.total - 1})
        </h3>
        {message && (
          <p role="status" className="mt-2 text-emerald-700 dark:text-emerald-400">
            {message}
          </p>
        )}
        {others.length === 0 ? (
          <p className="mt-1 text-muted-foreground">{t("No other active sessions were found.")}</p>
        ) : (
          <>
            <ul className="mt-2 max-h-48 divide-y overflow-y-auto border-y">
              {others.map((item, index) => (
                <li
                  key={`${item.created_at}-${index}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <span className="flex items-center gap-2">
                    <Globe aria-hidden="true" className="size-4 text-muted-foreground" />
                    {item.browser || t("Unknown Browser")}
                  </span>
                  <div className="text-xs">
                    <span className="text-muted-foreground">{t("Last Seen")} </span>
                    <time dateTime={item.last_seen_at}>{moment(item.last_seen_at)}</time>
                  </div>
                </li>
              ))}
            </ul>
            {snapshot.total > snapshot.sessions.length && (
              <p className="mt-2 text-xs">{t("Only the 19 most recent other sessions are shown.")}</p>
            )}
            <p className="mt-2 text-muted-foreground text-xs leading-relaxed">
              {t("Browser names are self-reported. Background requests can update the last activity time.")}
            </p>
          </>
        )}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium underline-offset-4 hover:underline">
          {t("How Access Is Verified")}
        </summary>
        <p className="mt-2 max-w-prose leading-relaxed">
          {t(
            "{productName} checked your signed token and the active session record for your account. Older tokens without a session record are excluded.",
            { productName: PRODUCT_NAME },
          )}
        </p>
        <p className="mt-2 text-muted-foreground text-xs">
          {t("Checked at {time}", { time: moment(snapshot.observed_at) })}
        </p>
      </details>
      {snapshot.total > 1 &&
        (confirm ? (
          <form onSubmit={revoke} className="space-y-3 border-t pt-4">
            <p>
              {t(
                "This ends all other server sessions for this account, including any beyond this list. You stay signed in here.",
              )}
            </p>
            <Label htmlFor="confirm-session-password">{t("Current Password")}</Label>
            <Input
              id="confirm-session-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              disabled={saving}
              autoFocus
              required
            />
            {actionError && (
              <p role="alert" className="text-destructive">
                {actionError}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={resetForm} disabled={saving}>
                {t("Cancel")}
              </Button>
              <Button type="submit" variant="destructive" disabled={!password || saving}>
                {saving && <Spinner />}
                {t("Sign Out Other Sessions")}
              </Button>
            </div>
          </form>
        ) : (
          <Button type="button" variant="outline" className="w-full whitespace-normal" onClick={() => setConfirm(true)}>
            {t("Sign Out Other Sessions")}
          </Button>
        ))}
    </div>
  );
}

export function AccountSecurity({
  open,
  onOpenChange,
  onClose,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="gap-5 p-5 sm:max-w-lg sm:p-6"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          onClose();
        }}
      >
        <DialogHeader>
          <DialogTitle className="text-xl">{t("Account Security")}</DialogTitle>
          <DialogDescription>{t("Review active sessions for your account.")}</DialogDescription>
        </DialogHeader>
        {open && <SessionReview />}
      </DialogContent>
    </Dialog>
  );
}
