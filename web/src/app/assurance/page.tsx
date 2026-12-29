"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { ArrowLeft, Download, LockKeyhole, LogOut, RefreshCw, ShieldCheck } from "lucide-react";

import { ApiError, apiFetch, getToken } from "@/lib/api-fetch";
import { type Access, type Audit, executiveReport, request, type Snapshot } from "@/lib/assurance";
import { auth } from "@/lib/auth";

import { History, Overview, type Page, Policy, Queue } from "./overview";
import type { Decision } from "./review";

import "./center.css";

const first: Page = { stage: "", cursors: [] };

function SignIn({ managed }: { managed: boolean }) {
  const denied = new URLSearchParams(window.location.search).get("signin") === "denied";
  return (
    <section className="ac-auth">
      <div className="ac-stamp">
        <ShieldCheck size={30} />
      </div>
      <h1>Assurance Center</h1>
      <p>
        {managed
          ? "Use your organization’s Microsoft account to review evidence and access reports for your assigned workspace."
          : "Sign in to ARTEX to view the evidence review summary."}
      </p>
      {denied && (
        <p className="ac-alert" role="alert">
          Sign-in did not complete. Check your workspace role and authentication policy with your administrator.
        </p>
      )}
      {managed ? (
        <a className="ac-button primary" href="/api/assurance/start">
          <LockKeyhole size={17} />
          Sign In With Microsoft
        </a>
      ) : (
        <Link className="ac-button primary" href="/login/">
          Sign In to ARTEX
        </Link>
      )}
      {managed && <p className="ac-secondary">Your organization controls multifactor authentication.</p>}
    </section>
  );
}

type View = { access: Access; data?: Snapshot; events?: Audit[] };

export default function AssuranceCenter() {
  const [view, setView] = useState<View>();
  const [page, setPage] = useState(first);
  const [audit, setAudit] = useState(false);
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
      if (access.authenticated) {
        const params = new URLSearchParams();
        if (page.stage) params.set("stage", page.stage);
        const cursor = page.cursors.at(-1);
        if (cursor) params.set("before", cursor);
        if (audit && ["Administrator", "Auditor"].includes(access.role)) {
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
  }, [audit, page]);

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
        a.download = `ARTEX-${data.workspace}-${data.asOf.slice(0, 10)}.json`;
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
            <div>
              <img alt="" src="/logo.png" width="66" height="66" />
            </div>
            ARTEX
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
          <SignIn managed={access.managed} />
        ) : (
          <>
            <div className="ac-title ac-flex">
              <div>
                <div className="ac-kicker">
                  <ShieldCheck size={16} />
                  {access.workspace} <span>/</span> {access.role === "Local" ? "Local Preview" : access.role}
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
              <div className="ac-actions">
                <button type="button" className="ac-button" disabled={busy} onClick={reload}>
                  <RefreshCw size={16} />
                  Refresh
                </button>
                {(canAudit || access.role === "Executive") && (
                  <button type="button" className="ac-button primary" disabled={busy} onClick={() => perform("report")}>
                    <Download size={16} />
                    Download Summary
                  </button>
                )}
              </div>
            </div>
            {canAudit && (
              <nav className="ac-tabs" aria-label="Assurance Views">
                <button
                  type="button"
                  aria-pressed={!audit}
                  onClick={() => {
                    setAudit(false);
                    setMessage("");
                  }}
                >
                  Overview
                </button>
                <button
                  type="button"
                  aria-pressed={audit}
                  onClick={() => {
                    setAudit(true);
                    setMessage("");
                  }}
                >
                  Audit History
                </button>
              </nav>
            )}
            {message && (
              <p role="status" className="ac-notice">
                {message}
              </p>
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
            <Policy access={access} />
          </>
        )}
      </main>
    </div>
  );
}
