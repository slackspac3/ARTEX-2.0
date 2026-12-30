"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { ArrowLeft, Download, LogOut, RefreshCw, ShieldCheck } from "lucide-react";

import { PRODUCT_FILE_PREFIX, PRODUCT_NAME } from "@/config/brand";
import { ApiError, apiFetch, getToken } from "@/lib/api-fetch";
import { type Access, type Audit, executiveReport, request, type Snapshot } from "@/lib/assurance";
import { auth } from "@/lib/auth";

import { AccountManager } from "./engagements/account-manager";
import { ChangePassword, LocalSignIn } from "./engagements/local-account";
import { History, Overview, type Page, Policy, Queue } from "./overview";
import type { Decision } from "./review";

import "./center.css";

const first: Page = { stage: "", cursors: [] };

function SignIn({ managed, setup }: { managed: boolean; setup?: boolean }) {
  if (managed) return <LocalSignIn setup={setup} title="Assurance Center" destination="/assurance/" />;
  return (
    <section className="ac-auth">
      <div className="ac-stamp">
        <ShieldCheck size={30} />
      </div>
      <h1>Assurance Center</h1>
      <p>Sign in to {PRODUCT_NAME} to view the evidence review summary.</p>
      <Link className="ac-button primary" href="/login/">
        Sign In to {PRODUCT_NAME}
      </Link>
    </section>
  );
}

type View = { access: Access; data?: Snapshot; events?: Audit[] };

export default function AssuranceCenter() {
  const [view, setView] = useState<View>();
  const [page, setPage] = useState(first);
  const [tab, setTab] = useState<"summary" | "audit" | "accounts">("summary");
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    const current = async () => {
      setFailure("");
      setView(undefined);
      const access = await request<Access>("access", { signal });
      if (access.managed && access.role !== "Administrator") auth.clearToken();
      const result: View = { access };
      if (access.authenticated && !(tab === "accounts" && access.managed && access.role === "Administrator")) {
        const params = new URLSearchParams();
        if (page.stage) params.set("stage", page.stage);
        const cursor = page.cursors.at(-1);
        if (cursor) params.set("before", cursor);
        if (tab === "audit" && ["Administrator", "Auditor"].includes(access.role)) {
          result.events = await request<Audit[]>("audit", { signal });
        } else {
          result.data = await request<Snapshot>(`summary?${params}`, { signal });
          executiveReport(result.data);
        }
      }
      if (signal.aborted) return;
      if (access.expires) {
        timer = window.setTimeout(
          () => {
            setView(undefined);
            setPage((p) => ({ ...p }));
          },
          Math.max(5000, Date.parse(access.expires) - Date.now() + 500),
        );
      }
      setView(result);
    };
    void current().catch(() => {
      if (!signal.aborted) setFailure("Could not load the current review. Check your connection and try again.");
    });
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) setPage((p) => ({ ...p }));
    };
    window.addEventListener("pageshow", restore);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", restore);
    };
  }, [tab, page]);

  function reload() {
    setMessage("");
    setPage((p) => ({ ...p }));
  }
  async function perform(action: "logout" | "report" | Decision) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (action === "logout") {
        const path = view?.access.role === "Administrator" && getToken() ? "/auth/logout" : "/assurance/logout";
        const response = await apiFetch(path, { method: "POST" });
        if (!response.ok) throw new Error();
        auth.clearToken();
        window.location.replace("/assurance/");
        return;
      }
      if (action === "report") {
        const data = executiveReport(await request<Snapshot>("report"));
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = `${PRODUCT_FILE_PREFIX}-${data.workspace}-${data.asOf.slice(0, 10)}.json`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMessage("The executive summary was prepared from a fresh snapshot.");
        return;
      }
      await request("decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action),
      });
      setMessage(`Decision recorded for finding #${action.id}.`);
      setPage((p) => ({ ...p }));
    } catch (e) {
      if (typeof action !== "string") {
        setMessage(
          e instanceof ApiError && e.status === 409
            ? "The record changed. Check the current version before deciding."
            : "The decision could not be confirmed. Check the latest record before trying again.",
        );
        setPage((p) => ({ ...p }));
      } else {
        setMessage(
          action === "logout"
            ? "Sign-out could not be confirmed. Retry before leaving this device."
            : "The report could not be downloaded. Refresh and try again.",
        );
      }
    } finally {
      setBusy(false);
    }
  }
  const access = view?.access;
  const canReturn = access?.role === "Local" || access?.role === "Administrator";
  const canAudit = access?.role === "Administrator" || access?.role === "Auditor";
  return (
    <div className="ac" lang="en" dir="ltr">
      <header className="ac-nav">
        <div className="ac-wrap ac-flex">
          <div className="ac-brand">
            <img alt="" src="/brand-mark.svg" width="44" height="22" />
            {PRODUCT_NAME}
          </div>
          {access?.authenticated && (
            <nav aria-label="Account">
              {["Reviewer", "Publisher", "Local"].includes(access.role) && (
                <Link href="/assurance/engagements/">Red Team Workspaces</Link>
              )}
              {canReturn && (
                <Link href={getToken() ? "/dashboard/" : "/login/"}>
                  <ArrowLeft size={15} />
                  {getToken() ? "Dashboard" : "Panel Sign In"}
                </Link>
              )}
              {access.managed && (
                <ChangePassword destination="/assurance/" disabled={busy} username={access.username} />
              )}
              {access.managed && (
                <button type="button" disabled={busy} onClick={() => perform("logout")}>
                  <LogOut size={15} />
                  Sign Out
                </button>
              )}
            </nav>
          )}
        </div>
      </header>
      <main className="ac-wrap">
        {failure ? (
          <section className="ac-auth">
            <h1>Assurance Center</h1>
            <p role="alert">{failure}</p>
            <button type="button" className="ac-button" onClick={reload}>
              Try Again
            </button>
          </section>
        ) : !access ? (
          <p role="status" className="ac-empty">
            Checking access and loading the current review…
          </p>
        ) : !access.authenticated ? (
          <SignIn setup={access.setupRequired} managed={access.managed} />
        ) : (
          <>
            <div className="ac-title ac-flex">
              <div>
                <div className="ac-kicker">
                  <ShieldCheck size={16} />
                  {access.workspace} <span>/</span> {access.role === "Local" ? "Local Preview" : access.role}
                  {access.username && <span>· {access.username}</span>}
                </div>
                <h1>Assurance Center</h1>
                <p className="ac-secondary">
                  {view?.data && (
                    <>
                      Snapshot from <time dateTime={view.data.asOf}>{new Date(view.data.asOf).toLocaleString()}</time>
                    </>
                  )}
                  {access.expires && (
                    <>
                      {" "}
                      {view?.data && " · "}Session ends at {new Date(access.expires).toLocaleTimeString()}
                    </>
                  )}
                </p>
              </div>
              {tab !== "accounts" && (
                <div className="ac-actions">
                  <button type="button" className="ac-button" disabled={busy} onClick={reload}>
                    <RefreshCw size={16} />
                    Refresh
                  </button>
                  {(canAudit || access.role === "Executive") && (
                    <button
                      type="button"
                      className="ac-button primary"
                      disabled={busy}
                      onClick={() => perform("report")}
                    >
                      <Download size={16} />
                      Download Summary
                    </button>
                  )}
                </div>
              )}
            </div>
            {canAudit && (
              <nav className="ac-tabs" aria-label="Assurance Views">
                <button
                  type="button"
                  aria-pressed={tab === "summary"}
                  onClick={() => {
                    setTab("summary");
                    setMessage("");
                  }}
                >
                  Overview
                </button>
                <button
                  type="button"
                  aria-pressed={tab === "audit"}
                  onClick={() => {
                    setTab("audit");
                    setMessage("");
                  }}
                >
                  Audit History
                </button>
                {access.managed && access.role === "Administrator" && (
                  <button
                    type="button"
                    aria-pressed={tab === "accounts"}
                    onClick={() => {
                      setTab("accounts");
                      setMessage("");
                    }}
                  >
                    Manage Accounts
                  </button>
                )}
              </nav>
            )}
            {message && (
              <p role="status" className="ac-notice">
                {message}
              </p>
            )}
            {tab === "accounts" && access.managed && access.role === "Administrator" && (
              <AccountManager access={access} />
            )}
            {view?.events && <History events={view.events} />}
            {view?.data && (
              <>
                <Overview data={view.data} role={access.role} />
                {access.role !== "Executive" && (
                  <Queue
                    data={view.data}
                    page={page}
                    busy={busy}
                    role={access.role}
                    submit={perform}
                    change={(next) => {
                      setPage(next);
                      setMessage("");
                    }}
                  />
                )}
              </>
            )}
            {tab !== "accounts" && <Policy access={access} />}
          </>
        )}
      </main>
    </div>
  );
}
