import { type ComponentProps, useEffect, useRef, useState } from "react";

import { ArrowLeft, History } from "lucide-react";

import type { FetchRecord } from "./draft-session";
import { type Approval, type FileView, oversight, type Released } from "./model";
import { Report } from "./report";

function Receipt({ approval }: { approval: Approval }) {
  return (
    <>
      <h3>Revision {approval.revision}</h3>
      <dl className="ew-receipt">
        <dt>Approved</dt>
        <dd>{new Date(approval.approved).toLocaleString()}</dd>
        <dt>Reviewer ID</dt>
        <dd>{approval.reviewer || "Unavailable"}</dd>
        <dt>Publisher ID</dt>
        <dd>{approval.publisher || "Unavailable"}</dd>
        <dt>SHA-256</dt>
        <dd>
          <code>{approval.sha256}</code>
        </dd>
      </dl>
      <div className={approval.sharedAdministrator ? "ew-alert" : "ew-note"}>
        <h4>{approval.sharedAdministrator ? "Shared Administration" : "Account Oversight"}</h4>
        <p>{oversight(approval.sharedAdministrator)}</p>
      </div>
    </>
  );
}

export function ClientReport({
  file,
  request,
  publisher,
  ...current
}: ComponentProps<typeof Report> & { file?: FileView; request: FetchRecord; publisher: boolean }) {
  const [history, setHistory] = useState(false);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [more, setMore] = useState<number>();
  const [archive, setArchive] = useState<Approval & { report: Released }>();
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState("");
  const action = useRef<AbortController | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const preview = publisher && !file?.contributed;
  const path = `engagements/${file?.id}/approvals`;

  useEffect(() => () => action.current?.abort(), []);
  useEffect(() => {
    if (history || archive) title.current?.focus();
  }, [history, archive]);

  async function read(load: (signal: AbortSignal) => Promise<void>) {
    if (loading || !file) return;
    const ctl = new AbortController();
    action.current = ctl;
    setLoading(true);
    setProblem("");
    try {
      await load(ctl.signal);
    } catch {
      if (!ctl.signal.aborted) setProblem("Could not verify the archived report. Check your access and try again.");
    } finally {
      if (!ctl.signal.aborted) setLoading(false);
    }
  }
  function list(before?: number) {
    setHistory(true);
    void read(async (signal) => {
      const rows = await request<Approval[]>(before ? `${path}?before=${before}` : path, { signal });
      setApprovals((previous) => [...(before ? previous : []), ...rows.slice(0, 50)]);
      setMore(rows.length > 50 ? rows[49].revision : undefined);
    });
  }
  function view(row: Approval) {
    if (!preview) return;
    void read(async (signal) => {
      const version = await request<Approval & { report: Released }>(`${path}/${row.revision}`, { signal });
      if (
        version.revision !== row.revision ||
        version.report.revision !== row.revision ||
        version.sha256 !== row.sha256
      )
        throw new Error("Archive mismatch");
      setArchive(version);
    });
  }
  function back() {
    action.current?.abort();
    setProblem("");
    setLoading(false);
    if (archive) setArchive(undefined);
    else setHistory(false);
  }

  if (!history)
    return (
      <>
        {file && (
          <div className="ew-between ew-noprint">
            <button type="button" onClick={() => list()} disabled={current.busy}>
              <History aria-hidden="true" />
              Approval History
            </button>
            <small>Current record · Revision {file.revision}</small>
          </div>
        )}
        <Report {...current} />
      </>
    );
  return (
    <section className="ew-stack ew-noprint">
      <div className="ew-between">
        <h2 tabIndex={-1} ref={title}>
          {archive ? "Archived Report" : "Approval History"}
        </h2>
        <button type="button" onClick={back}>
          <ArrowLeft aria-hidden="true" />
          {archive ? "Back to Approval History" : "Back to Current Report"}
        </button>
      </div>
      {archive ? (
        <>
          <div className="ew-card ew-stack">
            <Receipt approval={archive} />
          </div>
          <Report {...current} canExport={false} archived release={archive.report} />
        </>
      ) : (
        <>
          <p>
            Each SHA-256 digest identifies the archived JSON before download formatting. Account IDs are pseudonyms.
            {preview
              ? " Open a revision to read the approved text."
              : " Only a Publisher who has never edited this record may read the archived text."}
          </p>
          {approvals.map((row) => (
            <article key={row.revision} className="ew-card ew-stack">
              <Receipt approval={row} />
              {preview && (
                <button type="button" disabled={loading} onClick={() => view(row)}>
                  View Revision {row.revision}
                </button>
              )}
            </article>
          ))}
          {!loading && !problem && !approvals.length && <p>No archived approvals are available for this record.</p>}
          {problem && (
            <p role="alert" className="ew-alert">
              {problem}
            </p>
          )}
          {loading && <p role="status">Checking approval history…</p>}
          {more && (
            <button type="button" disabled={loading} onClick={() => list(more)}>
              Load More Approvals
            </button>
          )}
        </>
      )}
    </section>
  );
}
