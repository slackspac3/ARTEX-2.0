import { useState } from "react";

import { Download, Printer } from "lucide-react";

import { PRODUCT_NAME } from "@/config/brand";

import {
  type Brief,
  bases,
  comparisons,
  coverage,
  duration,
  impacts,
  kinds,
  layers,
  outcomes,
  profiles,
  project,
  type RecordData,
  type Released,
  ref,
  results,
  retests,
  sorted,
  teams,
  trackTimes,
} from "./model";
import "./client-report.css";

function citations(ids: number[]) {
  return ids.map(ref).join(", ") || "No published references";
}

function ResponseTable({ data: d }: { data: Brief }) {
  const responses = trackTimes(d);
  return (
    <>
      <h3>Response Summary</h3>
      {!responses.length ? (
        <p>No published response timeline is available.</p>
      ) : (
        <p className="ew-response-intro">
          Times start at each alert. Missing records stay unverified.
          {d.version === 2 &&
            " Ranges include the uncertainty at both endpoints. If the range crosses the target, the outcome remains unverified."}
        </p>
      )}
      {responses.map((response) => (
        <table key={response.id} className="ew-response-table">
          <caption>{response.name || "Response Timeline"}</caption>
          <thead>
            <tr>
              <th scope="col">Record</th>
              <th scope="col">Target</th>
              <th scope="col">Elapsed</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {(["ack", "notice", "closure"] as const).map((k) => {
              const m = duration(d, k, response.id);
              const range = m.lower !== null && m.upper !== null && m.lower !== m.upper;
              const elapsed = m.minutes === null ? "Unknown" : `${m.minutes} min`;
              return (
                <tr key={k}>
                  <th scope="row">
                    {kinds[k]}
                    <small>
                      {m.start && m.end && `${ref(m.start.id)} to ${ref(m.end.id)}`}
                      {m.start && !m.end && `Alert only · ${ref(m.start.id)}`}
                      {!m.start && m.end && `No alert · ${ref(m.end.id)}`}
                    </small>
                  </th>
                  <td>{m.target === null ? "Record Only" : `${m.target} min`}</td>
                  <td>{range ? `${m.lower} to ${m.upper} min` : elapsed}</td>
                  <td data-result={m.status}>{m.status}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ))}
    </>
  );
}

function CoverageSummary({ data: d }: { data: Brief }) {
  const count = coverage(d);
  const objectives = d.objectives ?? [];
  const ops = d.operations;
  return (
    <>
      <h3>Service Coverage</h3>
      <p>
        The team reached a conclusion for {count.conclusive} of {count.total} in-scope objectives. The review identified{" "}
        {count.gaps} {count.gaps === 1 ? "gap" : "gaps"} and excluded {count.excluded}{" "}
        {count.excluded === 1 ? "objective" : "objectives"}. Each objective counts once across all OSI layers.
      </p>
      {objectives.length > 0 && (
        <table className="ew-service-table" aria-label="Objective Outcomes by Service">
          <thead>
            <tr>
              <th scope="col">Service</th>
              <th scope="col">Evidence Basis</th>
              <th scope="col">Outcome</th>
            </tr>
          </thead>
          <tbody>
            {objectives.map((o) => (
              <tr key={o.id}>
                <th scope="row">
                  O-{o.id} · {o.service || "Untitled Service"}
                </th>
                <td>{bases[o.basis]}</td>
                <td data-result={o.outcome}>{results[o.outcome]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {ops && (
        <section>
          <h3>Operational Impact</h3>
          <p>
            {ops.process || "Process pending"}
            {ops.zone && ` · ${ops.zone}`}
          </p>
          <dl className="ew-report-details">
            <dt>Operations Owner</dt>
            <dd>{ops.owner || "Pending"}</dd>
            <dt>Continuity</dt>
            <dd>{impacts[ops.continuity]}</dd>
            <dt>Safety</dt>
            <dd>{impacts[ops.safety]}</dd>
            <dt>Confirmation</dt>
            <dd>{ops.confirmation || "No reference supplied."}</dd>
          </dl>
        </section>
      )}
    </>
  );
}

function ObjectiveIndex({ data: d }: { data: Brief }) {
  const objectives = d.objectives ?? [];
  return (
    <>
      <h3>OSI Layer Index</h3>
      <p>Layer tags locate related objectives. A tag alone cannot establish control effectiveness.</p>
      <ol className="ew-layer-key">
        {layers.map((name, i) => {
          const linked = objectives.filter((o) => o.layers.includes(i + 1));
          return (
            <li key={name}>
              <span>L{i + 1}</span>
              <span>{name}</span>
              <span>{linked.length ? linked.map((o) => `O-${o.id}`).join(", ") : "No Objective"}</span>
            </li>
          );
        })}
      </ol>
      <h3>Service Objectives and Evidence</h3>
      {!objectives.length && <p>Service objectives pending.</p>}
      {objectives.map((o) => (
        <section key={o.id}>
          <h4>
            O-{o.id} · {o.service || "Untitled Service"} · {results[o.outcome]}
          </h4>
          <small>
            {profiles[o.profile]} · {bases[o.basis]} · {o.owner || "Owner Pending"}
          </small>
          <p>{o.objective || "Objective pending."}</p>
          {o.reason && <p>{o.reason}</p>}
          <small>{citations(o.evidence)}</small>
        </section>
      ))}
    </>
  );
}

export function Report({
  data,
  release,
  canExport,
  exportReport,
  busy,
  archived = false,
}: {
  data: RecordData;
  release?: Released;
  canExport: boolean;
  exportReport: (print: boolean) => void;
  busy: boolean;
  archived?: boolean;
}) {
  const [appendix, setAppendix] = useState(false);
  const d = release ?? project(data);
  const numbered = d.findings.map((f, i) => ({ f, number: i + 1 }));
  const at = release
    ? `${new Date(release.approved).toISOString().slice(0, 16).replace("T", " ")} UTC · Revision ${release.revision}`
    : "Internal Preview";
  const mast = (title: string) => (
    <>
      <div className="ew-between ew-mast">
        <strong>{PRODUCT_NAME}</strong>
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
              <button type="button" key={t} aria-pressed={appendix === !!i} onClick={() => setAppendix(!!i)}>
                {t}
              </button>
            ))}
          </div>
          {canExport && !archived && (
            <div className="ew-actions">
              <button type="button" disabled={busy} onClick={() => exportReport(false)}>
                <Download aria-hidden="true" />
                Download JSON
              </button>
              <button type="button" disabled={busy} className="ew-primary" onClick={() => exportReport(true)}>
                <Printer aria-hidden="true" />
                Print Full Report
              </button>
            </div>
          )}
        </div>
        <p>
          {archived
            ? "Read-only archive. This historical approval does not authorise another release."
            : canExport
              ? "Print both sections or download the approved record. Each export checks the saved revision again."
              : "Internal preview only. Client exports require a Publisher and a current approval. Private notes and AI drafts are excluded."}
          {d.version === 2 &&
            " The report calculates intervals from published records only. Check the full appendix before sign-off."}
        </p>
      </div>
      <div className={release && !archived ? "ew-pages ew-printable" : "ew-pages"}>
        <article className={appendix ? "ew-paper ew-hidden" : "ew-paper"}>
          {mast("Executive Brief")}
          <div className="ew-note">
            <h3>Red Team Objective · {outcomes[d.outcome]}</h3>
            <p>{d.objective || "Objective pending."}</p>
          </div>
          <h3>Scope and Exclusions</h3>
          <p>{d.scope || "Scope pending."}</p>
          {d.version === 2 && <CoverageSummary data={d} />}
          <h3>Findings and Potential Impact</h3>
          {!d.findings.length && <p>No findings supplied.</p>}
          {numbered.map(({ f, number }) => (
            <section key={number}>
              <h4>
                F-{number} · {f.title || "Untitled Finding"}
                {f.objectiveId ? ` · O-${f.objectiveId}` : ""}
              </h4>
              <dl className="ew-report-details">
                <dt>Observed Result</dt>
                <dd>{f.statement || "Result pending."}</dd>
                <dt>Potential Impact</dt>
                <dd>{f.impact || "Pending"}</dd>
                <dt>Evidence Limits</dt>
                <dd>{f.limits || "Pending"}</dd>
                <dt>Follow-Up Owner</dt>
                <dd>
                  {f.owner || "Pending"}
                  {f.due && ` · Due ${f.due}`}
                </dd>
                {f.followup && (
                  <>
                    <dt>Retest</dt>
                    <dd>
                      {retests[f.followup.status]} · {comparisons[f.followup.scope]}
                    </dd>
                  </>
                )}
              </dl>
            </section>
          ))}
          <ResponseTable data={d} />
        </article>
        <article className={appendix ? "ew-paper" : "ew-paper ew-hidden"}>
          {mast("Technical Appendix")}
          {d.version === 2 && <ObjectiveIndex data={d} />}
          <h3>Exercise Chronology</h3>
          <p>All times are in UTC. Only reviewed summaries belong in the client record.</p>
          {!d.events.length && <p>No records selected for publication.</p>}
          {sorted(d.events).map((e) => {
            const response = d.responses?.find((r) => r.id === e.response);
            return (
              <section key={e.id}>
                <h4>
                  {ref(e.id)} · {e.source || "Untitled Record"}
                </h4>
                <small>
                  {e.time.replace("T", " ")}
                  {e.uncertainty ? ` ±${e.uncertainty} min` : ""} · {teams[e.team]} · {kinds[e.kind]}
                  {response && ` · ${response.name}`}
                </small>
                <p>{e.summary}</p>
              </section>
            );
          })}
          <h3>Evidence and Retest Criteria</h3>
          {numbered.map(({ f, number }) => (
            <section key={number}>
              <h4>
                F-{number} · {f.title || "Untitled Finding"}
              </h4>
              <small>
                {citations(f.evidence)} · {f.owner} · {f.due}
              </small>
              <p>{f.retest}</p>
              {f.followup && (
                <dl className="ew-report-details">
                  <dt>Approved Baseline</dt>
                  <dd>{f.followup.baseline || "Pending"}</dd>
                  <dt>Scope Comparison</dt>
                  <dd>{comparisons[f.followup.scope]}</dd>
                  <dt>Retest Evidence</dt>
                  <dd>{citations(f.followup.evidence)}</dd>
                  <dt>Retest Status</dt>
                  <dd>{retests[f.followup.status]}</dd>
                  <dt>Decision Rationale</dt>
                  <dd>{f.followup.decision || "Pending"}</dd>
                </dl>
              )}
            </section>
          ))}
        </article>
      </div>
    </>
  );
}
