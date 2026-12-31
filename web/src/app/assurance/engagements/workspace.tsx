"use client";

import { useEffect, useRef, useState } from "react";

import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  FileSearch,
  FileText,
  FolderOpen,
  MessagesSquare,
  Plus,
  RefreshCw,
  Save,
  Target,
  Users,
} from "lucide-react";
import { flushSync } from "react-dom";

import { PRODUCT_FILE_PREFIX, PRODUCT_NAME } from "@/config/brand";
import type { Access } from "@/lib/assurance";

import { ClientReport } from "./client-report";
import { OperationsHandover, ServiceCoverage } from "./coverage";
import { DraftLocked, type FetchRecord, LeaveWorkspace, useDraftSession } from "./draft-session";
import { ChangePassword } from "./local-account";
import {
  type Change,
  empty,
  example,
  type FileView,
  gaps,
  type Header,
  infrastructureExample,
  type RecordData,
  type Released,
  reportProblem,
  revisitClosures,
  stages,
  upgrade,
} from "./model";
import { BriefForm, Debrief, Handover, Timeline } from "./records";
import { Decision, FindingForm } from "./review";
import "./workspaces.css";

const pages = [
  ["Engagement Brief", ClipboardCheck, "Record the agreed scope, authority and objective of a completed exercise."],
  ["Red Team Log", BookOpen, "Review the exercise chronology and the evidence behind each finding."],
  ["Shift Handover", Users, "Pass outstanding evidence and reporting questions to another reviewer."],
  ["Finding Review", FileSearch, "Separate observed results, possible impact and unsupported claims."],
  ["Joint Debrief", MessagesSquare, "Compare the exercise record with the security operations centre (SOC) response."],
  ["Client Report", FileText, "Review the executive brief and the evidence behind it."],
] as const;

export function Workspace({
  access: initialAccess,
  request: fetchRecord,
  standalone = false,
}: {
  access: Access;
  request: FetchRecord;
  standalone?: boolean;
}) {
  const { access, deadline, request, warning, resume, discard } = useDraftSession(initialAccess, fetchRecord);
  const local = access.role === "Local";
  const author = access.role === "Reviewer";
  const [file, setFile] = useState<FileView>();
  const [data, setData] = useState<RecordData>(() => (local ? example() : empty()));
  const [view, setView] = useState(local ? 1 : 0);
  const [generation, resetViews] = useState(0);
  const [list, showList] = useState(!local);
  const [entries, setEntries] = useState<Header[]>([]);
  const [more, setMore] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, select] = useState(2);
  const [index, pick] = useState(0);
  const [release, setRelease] = useState<Released>();
  const heading = useRef<HTMLHeadingElement>(null);
  const expired = useRef(false);
  const edit = local || (author && (!file || file.stage === "draft" || file.stage === "returned"));
  const canExport = access.role === "Publisher" && file?.stage === "approved" && !file.contributed && !dirty;
  useEffect(() => {
    expired.current = false;
    return () => {
      expired.current = true;
    };
  }, []);
  useEffect(() => {
    if (!dirty || deadline === 0) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, deadline]);
  useEffect(() => {
    if (!list || deadline !== undefined) return;
    const ctl = new AbortController();
    setBusy(true);
    request<Header[]>("engagements", { signal: ctl.signal })
      .then((rows) => {
        if (!ctl.signal.aborted) {
          setEntries(rows.slice(0, 50));
          setMore(rows.length > 50 ? rows[49].id : "");
        }
      })
      .catch(() => {
        if (!ctl.signal.aborted) setAlert("Could not load the engagement list. Check your connection and try again.");
      })
      .finally(() => {
        if (!ctl.signal.aborted) setBusy(false);
      });
    return () => ctl.abort();
  }, [list, request, deadline]);
  function go(n: number) {
    setView(n);
    setAlert("");
    setNotice("");
    window.scrollTo(0, 0);
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  }
  function guard() {
    return !dirty || window.confirm("Discard your unsaved changes?");
  }
  function replace(next?: FileView, sample: boolean | "infra" = false) {
    setFile(next);
    resetViews((n) => n + 1);
    setData(next?.data ?? (sample === "infra" ? infrastructureExample() : sample ? example() : empty()));
    setDirty(false);
    pick(0);
    select(sample ? 2 : (next?.data.events[0]?.id ?? 1));
    showList(false);
    go(sample === "infra" ? 4 : sample ? 1 : 0);
  }
  function patch(v: Partial<RecordData>) {
    if (!edit || busy) return;
    setData(revisitClosures({ ...data, ...v }));
    setDirty(true);
    setAlert("");
    setNotice("");
  }
  async function perform(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setAlert("");
    setNotice("");
    try {
      await fn();
    } catch (err) {
      const status = err instanceof Error && "status" in err ? err.status : 0;
      if (status === 409)
        setAlert(
          "Another version was saved. Reload this record to see the current version. Unsaved edits are still visible.",
        );
      else if (status === 400) setAlert(reportProblem(err));
      else setAlert("The request could not be confirmed. Check your access and reload before retrying.");
    } finally {
      setBusy(false);
    }
  }
  function open(id: string) {
    if (guard()) void perform(async () => replace(await request<FileView>("engagements/" + id)));
  }
  function load(before: string) {
    void perform(async () => {
      const rows = await request<Header[]>("engagements" + (before ? "?before=" + before : ""));
      setEntries((previous) => [...(before ? previous : []), ...rows.slice(0, 50)]);
      setMore(rows.length > 50 ? rows[49].id : "");
    });
  }
  function act(action: Change, reason?: string, print = false) {
    if (local || busy) return;
    const errors = gaps(data, false);
    if (action === "save" && errors.length) {
      setAlert(errors.join(" "));
      return;
    }
    const body = {
      action,
      id: file?.id ?? "0",
      revision: file?.revision ?? 0,
      data: action === "save" ? data : undefined,
      reason,
      attest: action === "submit" || action === "approve",
    };
    const init = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
    void perform(async () => {
      if (action === "export") {
        const result = await request<Released>("engagements", init);
        if (
          expired.current ||
          !file ||
          result.revision !== file.revision ||
          Date.now() >= Date.parse(access.expires ?? "")
        )
          throw new Error();
        if (print) {
          flushSync(() => setRelease(result));
          try {
            window.print();
          } finally {
            setRelease(undefined);
          }
        } else {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }));
          a.download = `${PRODUCT_FILE_PREFIX}-Report-${file.id}-r${file.revision}.json`;
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }
        return;
      }
      const next = await request<FileView>("engagements", init);
      setFile(next);
      setData(next.data);
      setDirty(false);
      setNotice(
        {
          save: "Draft saved.",
          accept: "Handover accepted.",
          approve: "Report approved. Open Client Report to export it.",
          submit: "Submitted for independent review.",
          return: "Returned to the author.",
          reopen: "Draft reopened. Approval history is retained. A new approval is required before export.",
        }[action],
      );
    });
  }
  const inspect = (id: number) => {
    select(id);
    go(1);
  };
  const editor = { edit: edit && !busy, data, patch };
  const title = list ? "Red Team Engagements" : pages[view][0];
  if (deadline !== undefined) {
    if (!deadline || !author || !dirty) return <LeaveWorkspace destination={standalone ? "/" : "/assurance/"} />;
    return (
      <DraftLocked
        access={access}
        deadline={deadline}
        request={fetchRecord}
        discard={discard}
        resume={(current) => {
          if (!resume(current)) return false;
          setAlert("");
          setNotice(
            "Draft resumed. Check your edits and save the draft. Any previous save may still need verification.",
          );
          requestAnimationFrame(() => heading.current?.focus());
          return true;
        }}
      />
    );
  }
  return (
    <div className="ew" dir="ltr" lang="en">
      <aside className="ew-rail ew-noprint">
        <div className="ew-brand">
          <span aria-hidden="true" /> {PRODUCT_NAME}
        </div>
        <div className="ew-context">
          <small>Red Team Workspaces</small>
          <h2 dir="auto">{list ? "Engagements" : data.name || "New Engagement"}</h2>
          <small>
            {local ? "Local Preview" : [access.workspace, access.username, access.role].filter(Boolean).join(" · ")}
          </small>
          {access.managed && access.expires && (
            <small>Session ends at {new Date(access.expires).toLocaleTimeString()}</small>
          )}
        </div>
        {!list && (
          <nav aria-label="Engagement Workspaces">
            {pages.map(([label, Icon], n) => (
              <button type="button" key={label} aria-current={view === n ? "page" : undefined} onClick={() => go(n)}>
                <Icon />
                {label}
              </button>
            ))}
          </nav>
        )}
        {!standalone && (
          <a
            className="ew-back"
            href="/assurance/"
            onClick={(e) => {
              if (!guard()) e.preventDefault();
            }}
          >
            <ArrowLeft />
            Assurance Center
          </a>
        )}
        {standalone && !local && (
          <button
            className="ew-back"
            type="button"
            disabled={busy}
            onClick={() => {
              if (guard())
                void perform(async () => {
                  await request("logout", { method: "POST" });
                  setDirty(false);
                  window.location.replace("/");
                });
            }}
          >
            Sign Out
          </button>
        )}
      </aside>
      <main>
        {warning && access.expires && (
          <section className="ew-ending ew-between ew-noprint" role="alert">
            <div>
              <h2>Session Ending Soon</h2>
              <p>
                Your session ends at {new Date(access.expires).toLocaleTimeString()}.
                {dirty && " Save now or sign back in within five minutes of expiry to recover edits in this tab."}
              </p>
            </div>
            {dirty && edit && author && (
              <button type="button" disabled={busy} onClick={() => act("save")}>
                <Save aria-hidden="true" />
                Save Before Timeout
              </button>
            )}
          </section>
        )}
        <div className="ew-top ew-between ew-noprint">
          <div className="ew-actions">
            {local ? (
              <span className="ew-pill">Local Preview</span>
            ) : (
              !list && (
                <button
                  disabled={busy}
                  type="button"
                  onClick={() => {
                    if (guard()) {
                      setDirty(false);
                      setAlert("");
                      setNotice("");
                      setEntries([]);
                      setMore("");
                      showList(true);
                      setData(empty());
                      setFile(undefined);
                    }
                  }}
                >
                  <FolderOpen />
                  Engagements
                </button>
              )
            )}
            {file && (
              <small>
                #{file.id} · Revision {file.revision} · {stages[file.stage]}
              </small>
            )}
            {dirty && <small>Unsaved Changes</small>}
          </div>
          <div className="ew-actions">
            {access.managed && !local && (
              <ChangePassword
                destination={standalone ? "/" : "/assurance/"}
                username={access.username}
                disabled={busy || dirty}
              />
            )}
            {file && (
              <button type="button" disabled={busy} onClick={() => open(file.id)}>
                <RefreshCw />
                Reload Record
              </button>
            )}
            {list && (
              <button type="button" disabled={busy} onClick={() => load("")}>
                <RefreshCw />
                Refresh
              </button>
            )}
            {local && (
              <button
                type="button"
                onClick={() => {
                  if (guard()) replace(undefined, "infra");
                }}
              >
                Infrastructure &amp; OT Example
              </button>
            )}
            {local && (
              <button
                type="button"
                onClick={() => {
                  if (guard()) replace(undefined, true);
                }}
              >
                Load Example
              </button>
            )}
            {(local || (list && author)) && (
              <button
                type="button"
                disabled={busy}
                className="ew-primary"
                onClick={() => {
                  if (guard()) replace();
                }}
              >
                <Plus />
                New Engagement
              </button>
            )}
            {!list && author && edit && (
              <button type="button" className="ew-primary" disabled={!dirty || busy} onClick={() => act("save")}>
                <Save />
                Save Draft
              </button>
            )}
          </div>
        </div>
        <div className="ew-body ew-stack" key={generation}>
          <div className="ew-between ew-noprint">
            <div>
              <h1 ref={heading} tabIndex={-1}>
                {title}
              </h1>
              <p>
                {list
                  ? "Review after-action records for your workspace. Use sanitized summaries only."
                  : pages[view][2]}
              </p>
            </div>
            {!list && view < 5 && (
              <button type="button" onClick={() => go(view + 1)}>
                {pages[view + 1][0]}
                <ArrowRight />
              </button>
            )}
          </div>
          {local && (
            <p className="ew-note ew-noprint">
              The example is fictional. Local edits stay in memory until you leave. Saving, approval and export require
              named accounts.
            </p>
          )}
          {busy && (
            <p role="status" className="ew-noprint">
              Checking the current version…
            </p>
          )}
          {notice && (
            <p role="status" className="ew-note ew-noprint">
              {notice}
            </p>
          )}
          {alert && (
            <p role="alert" className="ew-alert ew-noprint">
              {alert}
            </p>
          )}
          {list ? (
            <section className="ew-card ew-stack">
              <h2>Engagement Records</h2>
              {!entries.length && !busy && !alert && (
                <p>
                  {author
                    ? "Create your first engagement to start an after-action report."
                    : "No engagement records are available yet."}
                </p>
              )}
              {entries.map((h) => (
                <button type="button" className="ew-file" key={h.id} onClick={() => open(h.id)} disabled={busy}>
                  <span>
                    #{h.id} · {h.name}
                    <small>
                      Revision {h.revision} · {new Date(h.updated).toLocaleString()}
                    </small>
                  </span>
                  <span className="ew-pill">{stages[h.stage]}</span>
                  <ArrowRight />
                </button>
              ))}
              {more && (
                <button type="button" disabled={busy} onClick={() => load(more)}>
                  Load More
                </button>
              )}
            </section>
          ) : (
            <>
              {view > 0 && view < 5 && (
                <div className="ew-goal ew-card ew-small">
                  <Target />
                  <div>
                    <small>Primary Objective</small>
                    {data.objective || "Complete the engagement brief."}
                  </div>
                </div>
              )}
              {view === 0 && (
                <>
                  {data.version !== 2 && (
                    <section className="ew-card ew-stack">
                      <h2>Original Report Format</h2>
                      <p>
                        This report uses a single timeline. Upgrading adds service objectives and private evidence.
                        Review each entry for publication before submitting the upgraded draft. Saving the upgrade is
                        permanent.
                      </p>
                      {editor.edit && (
                        <button type="button" onClick={() => patch(upgrade(data))}>
                          Upgrade Draft
                        </button>
                      )}
                    </section>
                  )}
                  <BriefForm {...editor} />
                  {data.version === 2 && <ServiceCoverage {...editor} />}
                </>
              )}
              {view === 1 && (
                <Timeline
                  {...editor}
                  selected={selected}
                  select={select}
                  review={(i) => {
                    pick(i);
                    go(3);
                  }}
                />
              )}
              {view === 2 && (
                <>
                  <OperationsHandover data={data} />
                  <Handover {...editor} file={file} act={act} dirty={dirty} busy={busy} />
                </>
              )}
              {view === 3 && (
                <>
                  <FindingForm {...editor} index={index} pick={pick} inspect={inspect} />
                  {file ? (
                    <Decision key={file.revision} file={file} role={access.role} dirty={dirty} act={act} busy={busy} />
                  ) : (
                    <p className="ew-note">Save the draft with a Reviewer account to request independent review.</p>
                  )}
                </>
              )}
              {view === 4 && <Debrief data={data} inspect={inspect} />}
              {view === 5 && (
                <ClientReport
                  key={file ? `${file.id}:${file.revision}` : "preview"}
                  file={file}
                  request={request}
                  publisher={access.role === "Publisher"}
                  data={data}
                  release={release}
                  canExport={canExport}
                  busy={busy}
                  exportReport={(print) => act("export", undefined, print)}
                />
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
