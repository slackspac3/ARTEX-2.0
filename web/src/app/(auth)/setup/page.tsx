"use client";

import { useEffect, useReducer } from "react";

import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { t } from "@/i18n";
import { api } from "@/lib/api";
import { auth } from "@/lib/auth";

import { AccessLayout } from "../access-layout";
import { initialSetupPageState, setupPageReducer } from "./_state/setup-page.reducer";

export default function SetupPage() {
  const router = useRouter();
  const [state, dispatch] = useReducer(setupPageReducer, initialSetupPageState);
  const { password, confirm, setupToken } = state.form;
  // when the initialization state cannot be fetched, do not default to "not initialized" — that would show the setup form to an
  // instance that already has a password, and following it would overwrite the original. Close the entrance instead.
  const { checking, unavailable, submitting: loading, error } = state.status;

  useEffect(() => {
    api
      .authStatus()
      .then(({ initialized }) => {
        if (initialized) router.replace("/login");
      })
      .catch((err) => {
        dispatch({
          type: "statusCheckFailed",
          error: err instanceof Error ? err.message : t("Unable to connect to the backend service"),
        });
      })
      .finally(() => dispatch({ type: "statusChecked" }));
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      dispatch({ type: "validationFailed", error: t("The two passwords do not match") });
      return;
    }
    if (Array.from(password).length < 12) {
      dispatch({ type: "validationFailed", error: t("Password must be at least 12 characters") });
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      dispatch({ type: "validationFailed", error: t("Password must not exceed 72 bytes") });
      return;
    }
    dispatch({ type: "submitStarted" });
    try {
      const { token } = await api.initPassword(password, setupToken.trim());
      auth.setToken(token);
      router.replace("/function/tasks");
    } catch (err) {
      dispatch({ type: "submitFailed", error: err instanceof Error ? err.message : t("Initialization failed") });
    } finally {
      dispatch({ type: "submitFinished" });
    }
  }

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-muted-foreground">
        <Spinner className="size-5" aria-label={t("Loading…")} suppressHydrationWarning />
      </div>
    );
  }

  return (
    <AccessLayout>
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">
          {unavailable ? t("Setup Unavailable") : t("Set Initial Password")}
        </h1>
        <p className="mx-auto max-w-xl text-muted-foreground">
          {unavailable
            ? t("ARTEX cannot verify the account status. Restore the service and try again.")
            : t(
                "First time using ARTEX? Enter the setup token from the server log, then set a login password for the account (at least 12 characters)",
              )}
        </p>
      </div>
      {unavailable ? (
        <div className="flex flex-col gap-4">
          {error && (
            <p role="alert" className="text-center text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="button" className="w-full" onClick={() => window.location.reload()}>
            {t("Retry")}
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="setup-token">{t("Setup Token")}</Label>
            <Input
              id="setup-token"
              type="password"
              value={setupToken}
              onChange={(e) => dispatch({ type: "formFieldChanged", patch: { setupToken: e.target.value } })}
              placeholder={t("Printed in the server log at startup")}
              autoFocus
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">{t("New Password")}</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => dispatch({ type: "formFieldChanged", patch: { password: e.target.value } })}
              placeholder={t("At least 12 characters")}
              autoComplete="new-password"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm">{t("Confirm Password")}</Label>
            <Input
              id="confirm"
              type="password"
              value={confirm}
              onChange={(e) => dispatch({ type: "formFieldChanged", patch: { confirm: e.target.value } })}
              placeholder={t("Enter the password again")}
              autoComplete="new-password"
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={loading || !setupToken.trim() || !password || !confirm}>
            {loading ? t("Saving...") : t("Set Password and Sign In")}
          </Button>
          <p className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {t(
              "Traffic capture is on by default: captured HTTP traffic is required for findings to prove goals. Turn it off in System settings if requests must not be recorded. Disabling it stops agent and proxy recording. If you started a capture in the browser extension, press Stop in the extension as well.",
            )}
          </p>
        </form>
      )}
    </AccessLayout>
  );
}
