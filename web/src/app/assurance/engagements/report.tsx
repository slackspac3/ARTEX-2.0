import { useState } from "react";

import { Download, Printer } from "lucide-react";

import { duration, kinds, outcomes, type RecordData, type Released, ref, sorted, teams } from "./model";

export function Report({
  data,
  release,
  canExport,
  exportReport,
  busy,
}: {
  data: RecordData;
  release?: Released;
  canExport: boolean;
  exportReport: (print: boolean) => void;
  busy: boolean;
}) {
  const [appendix, setAppendix] = useState(false);
  const d = release ?? data;
  const numbered = d.findings.map((f, i) => ({ f, number: i + 1 }));
  const at = release
    ? new Date(release.approved).toISOString().slice(0, 16).replace("T", " ") + " UTC · Revision " + release.revision
    : "Internal Preview";
  const mast = (title: string) => (
    <>
      <div className="ew-between ew-mast">
        <strong>ARTEX</strong>
        <small>{at}</small>
      </div>
      <p>{d.name || "Unnamed Engagement"} / Red Team Assessment</p>
      <h2>{title}</h2>
    </>
  );
  return (
    <>
      <div className="ew-card ew-stack ew-small ew-noprint">
        <div className="ew-between">
          <div className="ew-filters">
            {["Executive Brief", "Technical Appendix"].map((t, i) => (
              <button key={t} type="button" aria-pressed={appendix === !!i} onClick={() => setAppendix(!!i)}>
                {t}
              </button>
            ))}
          </div>
          {canExport && (
            <div className="ew-actions">
              <button type="button" disabled={busy} onClick={() => exportReport(false)}>
                <Download />
                Download JSON
              </button>
              <button type="button" disabled={busy} className="ew-primary" onClick={() => exportReport(true)}>
                <Printer />
                Print Full Report
              </button>
            </div>
          )}
        </div>
        <p>
          {canExport
            ? "Print both sections or download the approved record. Each export checks the saved revision again."
            : "Internal preview only. Client exports require a Publisher and a current approval. Private notes and AI drafts are excluded."}
        </p>
      </div>
      <div className={"ew-pages" + (release ? " ew-printable" : "")}>
        <article className={"ew-paper" + (appendix ? " ew-hidden" : "")}>
          {mast("Executive Brief")}
          <div className="ew-note">
            <h3>Red Team Objective · {outcomes[d.outcome]}</h3>
            <p>{d.objective || "Objective pending."}</p>
          </div>
          <h3>Scope and Exclusions</h3>
          <p>{d.scope || "Scope pending."}</p>
          <h3>Findings and Potential Impact</h3>
          {!d.findings.length && <p>No findings supplied.</p>}
          {numbered.map(({ f, number }) => (
            <section key={number}>
              <h4>
                F-{number} · {f.title || "Untitled Finding"}
              </h4>
              <p>{f.statement || "Result pending."}</p>
              <p>{f.impact}</p>
              <p>{f.limits}</p>
            </section>
          ))}
          <h3>Response Summary</h3>
          <p>Measured from alert creation. Missing times remain unverified.</p>
          <table>
            <thead>
              <tr>
                <th>Record</th>
                <th>Target</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {(["ack", "notice", "closure"] as const).map((k) => {
                const m = duration(d, k);
                return (
                  <tr key={k}>
                    <td>{kinds[k]}</td>
                    <td>{m.target === null ? "Record Only" : m.target + " min"}</td>
                    <td>{m.minutes === null ? m.status : m.minutes + " min · " + m.status}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </article>
        <article className={"ew-paper" + (!appendix ? " ew-hidden" : "")}>
          {mast("Technical Appendix")}
          <h3>Exercise Chronology</h3>
          <p>All times are in UTC. Only reviewed summaries belong in the client record.</p>
          {sorted(d.events).map((e) => (
            <section key={e.id}>
              <h4>
                {ref(e.id)} · {e.source}
              </h4>
              <small>
                {e.time.replace("T", " ")} · {teams[e.team]} · {kinds[e.kind]}
              </small>
              <p>{e.summary}</p>
            </section>
          ))}
          <h3>Evidence and Retest Criteria</h3>
          {numbered.map(({ f, number }) => (
            <section key={number}>
              <h4>
                F-{number} · {f.title}
              </h4>
              <small>
                {f.evidence.map(ref).join(", ") || "Unlinked"} · {f.owner} · {f.due}
              </small>
              <p>{f.retest}</p>
            </section>
          ))}
        </article>
      </div>
    </>
  );
}
