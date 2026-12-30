"use client";

import { useEffect, useReducer } from "react";

import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { PRODUCT_NAME } from "@/config/brand";
import { t } from "@/i18n";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/api-fetch";
import { auth } from "@/lib/auth";
import { validPanelPassword } from "@/lib/panel-password";

import { AccessLayout } from "../access-layout";
import { initialSetupPageState, setupPageReducer } from "./_state/setup-page.reducer";

export default function SetupPage() {
  const router = useRouter();
  const [state, dispatch] = useReducer(setupPageReducer, initialSetupPageState);
  const { password, confirm, setupToken } = state.form;
  // Only an explicit uninitialized response allows the setup form to open.
  const { checking, unavailable, submitting: loading, error } = state.status;

  useEffect(() => {
    let active = true;
    api
      .authStatus()
      .then(({ initialized }) => {
        if (!active) return;
        if (initialized === true) {
          router.replace("/login");
          return;
        }
        if (initialized !== false) throw new Error();
        dispatch({ type: "statusChecked" });
      })
      .catch(() => {
        if (!active) return;
        dispatch({
          type: "statusCheckFailed",
          error: t("Unable to connect to the backend service"),
        });
        dispatch({ type: "statusChecked" });
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (checking || unavailable || loading || !setupToken.trim()) return;
    if (password !== confirm) {
      dispatch({ type: "validationFailed", error: t("The two passwords do not match") });
      return;
    }
    if (!validPanelPassword(password)) {
      dispatch({
        type: "validationFailed",
        error: t(
          "Use at least 15 characters and at most 72 UTF-8 bytes. Control characters and all-whitespace passwords are invalid.",
        ),
      });
      return;
    }
    dispatch({ type: "submitStarted" });
    try {
      const { token } = await api.initPassword(password, setupToken.trim());
      dispatch({ type: "formCleared" });
      auth.setToken(token);
      router.replace("/function/tasks");
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      let message = t("Initialization failed");
      if (status === 403) message = t("Check the setup token or sign in if setup is complete.");
      if (status === 429) message = t("Too many attempts. Try again later.");
      dispatch({ type: "submitFailed", error: message });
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
          {unavailable ? t("Setup Unavailable") : t("Set Up the Administrator Account")}
        </h1>
        <p id="setup-help" className="mx-auto max-w-xl break-words text-muted-foreground">
          {unavailable
            ? t("{productName} cannot verify the account status. Restore the service and try again.", {
                productName: PRODUCT_NAME,
              })
            : t(
                "To set the {productName} administrator password, use the one-time token in setup.token in the server’s private key directory (/app/keys/setup.token in Docker). If the token expires after one hour, restart the panel to get a new one.",
                { productName: PRODUCT_NAME },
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
        <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="username">{t("Username")}</Label>
            <Input
              id="username"
              value="ARTEX"
              readOnly
              autoComplete="username"
              className="bg-muted text-muted-foreground"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="setup-token">{t("Setup Token")}</Label>
            <Input
              id="setup-token"
              type="password"
              aria-describedby="setup-help"
              value={setupToken}
              onChange={(e) => dispatch({ type: "formFieldChanged", patch: { setupToken: e.target.value } })}
              required
              disabled={loading}
              spellCheck={false}
              autoCapitalize="none"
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
              required
              disabled={loading}
              aria-describedby="password-policy"
              autoComplete="new-password"
            />
            <p id="password-policy" className="text-sm text-muted-foreground">
              {t(
                "Use at least 15 characters and at most 72 UTF-8 bytes. Control characters and all-whitespace passwords are invalid.",
              )}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm">{t("Confirm New Password")}</Label>
            <Input
              id="confirm"
              type="password"
              required
              disabled={loading}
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
