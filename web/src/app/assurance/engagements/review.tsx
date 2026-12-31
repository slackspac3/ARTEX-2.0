import { useState } from "react";

import { Plus, Trash2 } from "lucide-react";

import { FindingEvidence, ObjectiveLink, QualityReview, Remediation } from "./finding-review";
import { type Change, type FileView, finding, gaps, oversight, type Review, reasons, ref } from "./model";
import { type Editor, Field } from "./records";

import "./finding-review.css";

const dispositions = { pending: "Pending Review", accepted: "Accepted", revised: "Revised", rejected: "Rejected" };

export function FindingForm({
  data: d,
  edit,
  patch,
  index,
  pick,
  inspect,
}: Editor & { index: number; pick: (n: number) => void; inspect: (n: number) => void }) {
  const f = d.findings[index];
  const modern = d.version === 2;
  const options = d.findings.map((v, position) => ({ position, label: v.title || "Untitled Finding" }));
  let comparison = "No AI draft recorded.";
  if (f?.draft.trim()) {
    comparison = "The proposed wording differs from the recorded draft.";
    if (!f.statement.trim()) comparison = "No replacement wording supplied.";
    else if (f.statement.trim() === f.draft.trim()) comparison = "The wording matches the recorded draft.";
  }
  function change(delta: Partial<Review>) {
    const next = { ...f, ...delta };
    if (modern && (delta.draft !== undefined || delta.attribution !== undefined || delta.statement !== undefined)) {
      next.disposition = "pending";
    }
    if (modern && ![next.draft, next.attribution, next.explanation].some((v) => v.trim())) next.disposition = undefined;
    if (
      next.followup?.status === "closed" &&
      !d.events.some((e) => e.publish && next.followup?.evidence.includes(e.id) && !next.evidence.includes(e.id))
    ) {
      next.followup = { ...next.followup, status: "pending" };
    }
    patch({ findings: d.findings.map((v, i) => (i === index ? next : v)) });
  }
  const add = () => {
    pick(d.findings.length);
    patch({ findings: [...d.findings, finding()] });
  };
  const controls = { data: d, finding: f, edit, change, inspect };
  return (
    <>
      <div className="ew-between ew-card ew-small">
        {f ? (
          <label className="ew-inline">
            Finding
            <select value={index} onChange={(e) => pick(Number(e.target.value))}>
              {options.map(({ position, label }) => (
                <option key={position} value={position}>
                  {position + 1} · {label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>No findings yet. Link each reviewed statement to its sources.</p>
        )}
        {edit && (
          <button type="button" onClick={add} disabled={d.findings.length >= 30}>
            <Plus aria-hidden="true" />
            Add Finding
          </button>
        )}
      </div>
      {f && (
        <>
          <div className="ew-card ew-review-sheet">
            <div className="ew-grid">
              <section className="ew-stack">
                <h2>Client Wording</h2>
                <fieldset className="ew-stack" disabled={!edit}>
                  {modern && <ObjectiveLink {...controls} />}
                  <Field short label="Finding Title" value={f.title} set={(title) => change({ title })} />
                  <Field label="Observed Result" value={f.statement} set={(statement) => change({ statement })} />
                  <Field label="Potential Impact" value={f.impact} set={(impact) => change({ impact })} />
                  <Field label="Evidence Limits" value={f.limits} set={(limits) => change({ limits })} />
                  <div className="ew-split">
                    <Field short label="Follow-Up Owner" value={f.owner} set={(owner) => change({ owner })} />
                    <Field type="date" label="Due Date" value={f.due} set={(due) => change({ due })} />
                  </div>
                  <Field label="Retest Criteria" value={f.retest} set={(retest) => change({ retest })} />
                </fieldset>
              </section>
              <QualityReview {...controls} />
            </div>
            <div className="ew-grid">
              <FindingEvidence {...controls} />
              <section className="ew-stack">
                <h2>AI Explainability</h2>
                <p>
                  Record a supplied draft and its source only if AI assisted the wording. These fields stay internal.
                </p>
                <fieldset className="ew-stack" disabled={!edit}>
                  <Field
                    short
                    label="Model or Draft Source"
                    value={f.attribution}
                    set={(attribution) => change({ attribution })}
                  />
                  <Field label="Original AI Draft" value={f.draft} set={(draft) => change({ draft })} />
                  {modern && (f.draft.trim() || f.attribution.trim() || f.explanation.trim()) && (
                    <Field
                      label="Reviewer Disposition"
                      value={f.disposition ?? "pending"}
                      options={dispositions}
                      set={(v) => change({ disposition: v as Review["disposition"] })}
                      hint="Changing the draft, source or observed result resets this decision."
                    />
                  )}
                  <Field
                    label="Reviewer Explanation"
                    value={f.explanation}
                    set={(explanation) => change({ explanation })}
                    hint="Explain which sources support the wording, what changed and any contrary observations."
                  />
                </fieldset>
                <div className="ew-note">
                  <h3>How to Read This Claim</h3>
                  <p>
                    {comparison}{" "}
                    {f.evidence.length
                      ? `Supporting records include ${f.evidence.map(ref).join(", ")}.`
                      : "No supporting evidence is linked."}{" "}
                    {f.contrary?.length ? `Review the contrary evidence in ${f.contrary.map(ref).join(", ")}. ` : ""}
                    {f.limits.trim() ? "Review the stated limits before signing." : "The evidence limits are missing."}
                  </p>
                </div>
              </section>
            </div>
          </div>
          {modern && <Remediation {...controls} />}
          {edit && (
            <button
              className="ew-danger"
              type="button"
              onClick={() => {
                if (window.confirm("Remove this finding and any retest from the draft?")) {
                  patch({ findings: d.findings.filter((_, i) => i !== index) });
                  pick(0);
                }
              }}
            >
              <Trash2 aria-hidden="true" />
              Remove Finding
            </button>
          )}
        </>
      )}
    </>
  );
}

export function Decision({
  file,
  dirty,
  role,
  act,
  busy,
}: {
  file: FileView;
  dirty: boolean;
  role: string;
  act: (a: Change, reason?: string) => void;
  busy: boolean;
}) {
  const [checked, setChecked] = useState(false);
  const [reason, reasonSet] = useState("evidence");
  const author = role === "Reviewer";
  const draft = file.stage === "draft" || file.stage === "returned";
  const submit = author && file.isEditor && draft;
  const peer = !author && !file.contributed && file.stage === "submitted";
  const missing = gaps(file.data, true);
  if (file.data.handover.trim() && !file.accepted) missing.push("A different account must accept the saved handover.");
  return (
    <section className="ew-card ew-stack">
      <h2>Independent Review</h2>
      {file.reason && <p className="ew-alert">Returned for revision · {reasons[file.reason]}</p>}
      {dirty ? (
        <p>Save your changes before review. A save clears any previous handover acceptance.</p>
      ) : (
        <>
          {missing.length > 0 && (
            <ul className="ew-alert">
              {missing.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
          {peer && (
            <section className={file.sharedAdministrator ? "ew-alert" : "ew-note"}>
              <h3>{file.sharedAdministrator ? "Shared Administration" : "Account Oversight"}</h3>
              <p>{oversight(file.sharedAdministrator)}</p>
            </section>
          )}
          {(submit || peer) && !missing.length && (
            <label className="ew-check">
              <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />I checked all
              findings, cited records, response times and report wording against the approved originals. The client
              fields are safe to release.{peer && " I confirmed that the author and approver are different people."}
            </label>
          )}
          <div className="ew-actions">
            {(submit || peer) && (
              <button
                type="button"
                disabled={busy || !checked || !!missing.length}
                className="ew-primary"
                onClick={() => act(submit ? "submit" : "approve")}
              >
                {submit ? "Submit for Peer Review" : "Approve Report"}
              </button>
            )}
            {peer && (
              <>
                <label className="ew-inline">
                  Return Reason
                  <select value={reason} onChange={(e) => reasonSet(e.target.value)}>
                    {Object.entries(reasons).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" disabled={busy} onClick={() => act("return", reason)}>
                  Return to Author
                </button>
              </>
            )}
            {author && !draft && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Reopen this version and withdraw any approval for future exports?"))
                    act("reopen");
                }}
              >
                Reopen Draft
              </button>
            )}
          </div>
          {file.stage === "submitted" && !peer && (
            <p>A Publisher who has never edited this record must review the submission.</p>
          )}
          {file.stage === "approved" && (
            <p>Only a Publisher who has never edited this record can export the current approval from Client Report.</p>
          )}
          {draft && !submit && <p>The last Reviewer to save this draft can submit it.</p>}
        </>
      )}
    </section>
  );
}
