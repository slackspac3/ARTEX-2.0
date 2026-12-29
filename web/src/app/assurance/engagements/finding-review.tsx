import { ArrowRight, CircleCheck, CircleHelp, ClipboardList, Plus, TriangleAlert } from "lucide-react";

import {
  bases,
  checks,
  comparisons,
  type Entry,
  type Followup,
  layers,
  type RecordData,
  type Review,
  ref,
  retests,
  sorted,
} from "./model";
import { Field } from "./records";

type Controls = {
  data: RecordData;
  finding: Review;
  edit: boolean;
  change: (delta: Partial<Review>) => void;
  inspect: (id: number) => void;
};

const states = {
  ok: { title: "Checked", icon: CircleCheck },
  check: { title: "Review Needed", icon: TriangleAlert },
  unknown: { title: "Unverified", icon: CircleHelp },
};

export function QualityReview({ data, finding, inspect }: Pick<Controls, "data" | "finding" | "inspect">) {
  const results = checks(data, finding);
  return (
    <section className="ew-quality">
      <h2>Finding Quality Review</h2>
      <p>
        Six local rules check the available records. Review the original evidence and wording before deciding. No data
        goes to a model.
      </p>
      <div className="ew-quality-list">
        {results.map(({ skill, state, reason, ids }) => {
          const { title, icon: Icon } = states[state];
          return (
            <div className="ew-quality-row" key={skill} data-state={state}>
              <Icon aria-hidden="true" />
              <div>
                <div className="ew-between">
                  <h3>{skill}</h3>
                  <span>{title}</span>
                </div>
                <p>{reason}</p>
                {ids.length > 0 && (
                  <div className="ew-actions">
                    {ids.map((id) => (
                      <button
                        type="button"
                        key={id}
                        onClick={() => inspect(id)}
                        aria-label={`Inspect ${ref(id)} for ${skill}`}
                      >
                        {ref(id)} <ArrowRight aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function ObjectiveLink({ data, finding, change }: Pick<Controls, "data" | "finding" | "change">) {
  const objectives = data.objectives ?? [];
  const item = objectives.find((o) => o.id === finding.objectiveId);
  return (
    <label className="ew-field">
      <span>Service Objective</span>
      <select value={finding.objectiveId ?? 0} onChange={(e) => change({ objectiveId: Number(e.target.value) })}>
        <option value={0}>Select an Objective</option>
        {objectives.map((o) => (
          <option key={o.id} value={o.id}>
            O-{o.id} · {o.service || "Untitled Service"} · {o.objective || "Untitled Objective"}
          </option>
        ))}
      </select>
      {item && (
        <small>
          {bases[item.basis]} ·{" "}
          {item.layers.map((l) => `L${l} ${layers[l - 1]}`).join(", ") || "No OSI layers selected."}
        </small>
      )}
      {!objectives.length && <small>Add a service objective in Engagement Brief.</small>}
    </label>
  );
}

function Source({ event, inspect, retest = false }: { event: Entry; inspect: Controls["inspect"]; retest?: boolean }) {
  return (
    <button
      type="button"
      aria-label={`Inspect ${ref(event.id)}${retest ? " for Retest" : ""}`}
      onClick={() => inspect(event.id)}
    >
      {ref(event.id)} <ArrowRight aria-hidden="true" />
    </button>
  );
}

export function FindingEvidence({ data, finding, edit, change, inspect }: Controls) {
  const { evidence, contrary = [] } = finding;
  const modern = data.version === 2;
  const publishable = data.events.filter((e) => (e.publish || !modern) && evidence.includes(e.id));
  function assign(id: number, role: string) {
    const other = (ids: number[]) => ids.filter((n) => n !== id);
    change({
      evidence: role === "support" ? [...other(evidence), id] : other(evidence),
      ...(modern ? { contrary: role === "contrary" ? [...other(contrary), id] : other(contrary) } : {}),
    });
  }
  return (
    <section>
      <h2>Supporting Evidence</h2>
      <p>
        {publishable.length} of {evidence.length} supporting records can appear in this citation.
      </p>
      {modern && (
        <p>
          Contrary links stay internal. The publication setting in Red Team Log controls whether the record itself
          appears in the appendix.
        </p>
      )}
      {!data.events.length && <p>Add a sanitized record in Red Team Log first.</p>}
      <div className="ew-review-sources">
        {sorted(data.events).map((event) => {
          const support = evidence.includes(event.id);
          const otherRole = contrary.includes(event.id) ? "contrary" : "none";
          const role = support ? "support" : otherRole;
          const label = event.source || "Untitled Record";
          return (
            <div key={event.id} className="ew-review-source">
              <div className="ew-between">
                <Source event={event} inspect={inspect} />
                {modern && <small>{event.publish ? "Client Appendix" : "Internal Only"}</small>}
              </div>
              {modern ? (
                <label className="ew-source-pair">
                  <span>{label}</span>
                  <select
                    value={role}
                    disabled={!edit}
                    aria-label={`Evidence Role for ${ref(event.id)} · ${label}`}
                    onChange={(e) => assign(event.id, e.target.value)}
                  >
                    <option value="none">Unlinked</option>
                    <option value="support">Supporting</option>
                    <option value="contrary">Contrary</option>
                  </select>
                </label>
              ) : (
                <label className="ew-check">
                  <input
                    type="checkbox"
                    disabled={!edit}
                    checked={support}
                    onChange={(e) => assign(event.id, e.target.checked ? "support" : "none")}
                  />
                  {label}
                </label>
              )}
              {role !== "none" && <p>{event.summary || "Observation pending."}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Remediation({ data, finding, edit, change, inspect }: Controls) {
  const current = finding.followup;
  const fresh = sorted(data.events).filter((e) => e.publish && !finding.evidence.includes(e.id));
  function update(delta: Partial<Followup>) {
    if (!current) return;
    const next = { ...current, ...delta };
    if (next.status === "closed" && (next.scope !== "same" || !fresh.some((e) => next.evidence.includes(e.id))))
      next.status = "pending";
    change({ followup: next });
  }
  return (
    <section className="ew-card ew-stack">
      <div className="ew-between">
        <h2>
          <ClipboardList aria-hidden="true" /> Remediation and Retest
        </h2>
        {edit &&
          (current ? (
            <button
              type="button"
              className="ew-danger"
              onClick={() => {
                if (window.confirm("Remove this retest and its evidence links?")) change({ followup: undefined });
              }}
            >
              Remove Retest
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                change({ followup: { baseline: "", scope: "unknown", status: "pending", evidence: [], decision: "" } })
              }
            >
              <Plus aria-hidden="true" /> Add Retest
            </button>
          ))}
      </div>
      <p>
        Compare this finding with an approved baseline. A verified closure needs comparable scope and a new publishable
        record. The decision and baseline appear in the client report.
      </p>
      {current && (
        <div className="ew-grid">
          <fieldset className="ew-stack" disabled={!edit}>
            <Field
              label="Approved Baseline"
              value={current.baseline}
              set={(baseline) => update({ baseline })}
              hint="Give the prior report alias, approved revision and original success criterion."
            />
            <div className="ew-split">
              <Field
                label="Scope Comparison"
                options={comparisons}
                value={current.scope}
                set={(scope) => update({ scope: scope as Followup["scope"] })}
              />
              <label className="ew-field">
                <span>Retest Status</span>
                <select
                  value={current.status}
                  onChange={(e) => update({ status: e.target.value as Followup["status"] })}
                >
                  {Object.entries(retests).map(([key, title]) => (
                    <option
                      key={key}
                      value={key}
                      disabled={
                        key === "closed" &&
                        (current.scope !== "same" || !fresh.some((e) => current.evidence.includes(e.id)))
                      }
                    >
                      {title}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <Field
              label="Decision Rationale"
              value={current.decision}
              set={(decision) => update({ decision })}
              hint="Describe what changed, what the new records show and what is still unknown."
            />
          </fieldset>
          <div>
            <h3>Retest Evidence</h3>
            <p>
              Select new public records that demonstrate the result. Changing the scope or removing the last qualifying
              record resets a verified retest to Pending Validation.
            </p>
            {!fresh.length && (
              <p className="ew-note">Approve a separate record for the client appendix in Red Team Log.</p>
            )}
            <div className="ew-review-sources">
              {sorted(data.events)
                .filter((e) => fresh.includes(e) || current.evidence.includes(e.id))
                .map((e) => {
                  const eligible = fresh.includes(e);
                  const exclusion = e.publish ? "Also Cited in Finding" : "Internal Only";
                  return (
                    <div className="ew-review-source" key={e.id}>
                      <div className="ew-between">
                        <Source event={e} inspect={inspect} retest />
                        <small>{eligible ? "New Public Record" : exclusion}</small>
                      </div>
                      <label className="ew-check">
                        <input
                          type="checkbox"
                          disabled={!edit}
                          checked={current.evidence.includes(e.id)}
                          aria-label={`Retest Evidence ${ref(e.id)} · ${e.source || "Untitled Record"}`}
                          onChange={(ev) =>
                            update({
                              evidence: ev.target.checked
                                ? [...current.evidence, e.id]
                                : current.evidence.filter((n) => n !== e.id),
                            })
                          }
                        />
                        <span>
                          {e.source || "Untitled Record"}
                          <small>{e.summary}</small>
                        </span>
                      </label>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
