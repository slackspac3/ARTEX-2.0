import { useId, useState } from "react";

import { ArrowRight, Check, Clock, Plus, Trash2 } from "lucide-react";

import {
  type Change,
  duration,
  type Entry,
  type FileView,
  kinds,
  outcomes,
  type RecordData,
  ref,
  sorted,
  teams,
  withoutEvent,
} from "./model";

export type Editor = { data: RecordData; edit: boolean; patch: (v: Partial<RecordData>) => void };
type FieldProps = {
  label: string;
  value: string;
  set: (v: string) => void;
  short?: boolean;
  type?: "date" | "datetime-local";
  options?: Record<string, string>;
  hint?: string;
};
export function Field({ label, value, set, short, type, options, hint }: FieldProps) {
  const id = useId();
  const props = { id, value, "aria-describedby": hint ? id + "-hint" : undefined };
  let field = <textarea {...props} rows={3} maxLength={1600} onChange={(e) => set(e.target.value)} />;
  if (options)
    field = (
      <select {...props} onChange={(e) => set(e.target.value)}>
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    );
  else if (short || type)
    field = <input {...props} type={type ?? "text"} maxLength={120} onChange={(e) => set(e.target.value)} />;
  return (
    <div className="ew-field">
      <label htmlFor={id}>{label}</label>
      {field}
      {hint && <small id={id + "-hint"}>{hint}</small>}
    </div>
  );
}
export function BriefForm({ data: d, edit, patch }: Editor) {
  return (
    <div className="ew-grid">
      <fieldset disabled={!edit} className="ew-card ew-stack">
        <h2>Client Scope</h2>
        <Field short label="Engagement Name" value={d.name} set={(name) => patch({ name })} />
        <Field label="Primary Objective" value={d.objective} set={(objective) => patch({ objective })} />
        <Field label="Scope and Exclusions" value={d.scope} set={(scope) => patch({ scope })} />
        <Field
          label="Objective Outcome"
          options={outcomes}
          value={d.outcome}
          set={(v) => patch({ outcome: v as RecordData["outcome"] })}
        />
      </fieldset>
      <fieldset disabled={!edit} className="ew-card ew-stack">
        <h2>Rules of Engagement</h2>
        <p>Internal record of the completed exercise. Only use approved, sanitized text.</p>
        <Field label="Authorization Reference" value={d.authority} set={(authority) => patch({ authority })} />
        <Field label="Safety and Deconfliction Record" value={d.safety} set={(safety) => patch({ safety })} />
        <h3>Response Targets</h3>
        <p>Minutes from alert creation. Both targets appear in the client report.</p>
        <div className="ew-split">
          {(["acknowledge", "notify"] as const).map((k) => (
            <label key={k} className="ew-field">
              <span>{k === "acknowledge" ? "Acknowledgment" : "Notification"}</span>
              <input
                type="number"
                min={1}
                max={1440}
                value={d[k] || ""}
                onChange={(e) => patch({ [k]: Number(e.target.value) })}
              />
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
export function Timeline({
  data: d,
  edit,
  patch,
  selected,
  select,
  review,
}: Editor & { selected: number; select: (id: number) => void; review: (i: number) => void }) {
  const [filter, setFilter] = useState("");
  const entries = sorted(d.events).filter((e) => !filter || e.team === filter);
  const current = entries.find((e) => e.id === selected) ?? entries[0];
  const linked = d.findings.flatMap((f, i) => (current && f.evidence.includes(current.id) ? [i] : []));
  function change(v: Partial<Entry>) {
    patch({ events: d.events.map((e) => (e.id === current.id ? { ...e, ...v } : e)) });
  }
  function add() {
    const id = Math.max(0, ...d.events.map((e) => e.id)) + 1;
    patch({
      events: [
        ...d.events,
        { id, time: new Date().toISOString().slice(0, 16), team: "red", kind: "observation", source: "", summary: "" },
      ],
    });
    setFilter("");
    select(id);
  }
  return (
    <div className="ew-grid">
      <section className="ew-card ew-stack">
        <div className="ew-between">
          <h2>Event Timeline</h2>
          {edit && (
            <button type="button" disabled={d.events.length >= 100} onClick={add}>
              <Plus />
              Add Record
            </button>
          )}
        </div>
        <div className="ew-filters">
          {Object.entries({ "": "All", ...teams }).map(([key, label]) => (
            <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label}
            </button>
          ))}
        </div>
        <ol className="ew-track">
          {entries.map((e) => (
            <li key={e.id}>
              <button type="button" aria-pressed={current?.id === e.id} onClick={() => select(e.id)}>
                <time>
                  {e.time.slice(11) || "–"}
                  <small>{e.time.slice(0, 10)}</small>
                </time>
                <i className={"ew-" + e.team} />
                <span>
                  {e.source || "Untitled Record"}
                  <small>
                    <span className={"ew-pill ew-" + e.team}>{teams[e.team]}</span> {ref(e.id)}
                  </small>
                </span>
                <ArrowRight />
              </button>
            </li>
          ))}
        </ol>
        {!entries.length && <p>No matching records. {edit && "Add a record or change the filter."}</p>}
        <div className="ew-between">
          <small>
            <Clock /> All times in UTC
          </small>
          <small>
            {entries.length} of {d.events.length} records
          </small>
        </div>
      </section>
      {current ? (
        <section className="ew-card ew-stack">
          <div className="ew-between">
            <h2>Evidence Details</h2>
            <code>{ref(current.id)}</code>
          </div>
          <fieldset disabled={!edit} className="ew-stack">
            <Field short label="Source Label" value={current.source} set={(source) => change({ source })} />
            <Field label="Time (UTC)" type="datetime-local" value={current.time} set={(time) => change({ time })} />
            <div className="ew-split">
              <Field
                label="Source Team"
                value={current.team}
                options={teams}
                set={(v) => {
                  setFilter("");
                  select(current.id);
                  change({ team: v as Entry["team"] });
                }}
              />
              <Field
                label="Record Type"
                value={current.kind}
                options={kinds}
                set={(v) => change({ kind: v as Entry["kind"] })}
              />
            </div>
            <Field
              label="Reviewed Observation"
              hint="The source label and observation appear in the client appendix. Omit names, raw data and private notes."
              value={current.summary}
              set={(summary) => change({ summary })}
            />
          </fieldset>
          <h3>Linked Findings</h3>
          <div className="ew-actions">
            {linked.map((i) => (
              <button key={i} type="button" onClick={() => review(i)}>
                Finding {i + 1}
                <ArrowRight />
              </button>
            ))}
            {!linked.length && <p>No finding cites this record.</p>}
          </div>
          {edit && (
            <button
              type="button"
              className="ew-danger"
              onClick={() => {
                if (window.confirm("Remove this record and its finding references from the draft?"))
                  patch(withoutEvent(d, current.id));
              }}
            >
              <Trash2 />
              Remove Record
            </button>
          )}
        </section>
      ) : (
        <div className="ew-card ew-stack">
          <h2>Evidence Details</h2>
          <p>Select an observation to inspect its source and linked findings.</p>
        </div>
      )}
    </div>
  );
}
export function Handover({
  data: d,
  edit,
  patch,
  file,
  dirty,
  act,
  busy,
}: Editor & { file?: FileView; dirty: boolean; act: (a: Change) => void; busy: boolean }) {
  const available =
    file &&
    !dirty &&
    !file.isEditor &&
    !file.accepted &&
    !!d.assigned.trim() &&
    !!d.handover.trim() &&
    ["draft", "returned"].includes(file.stage);
  let message = "Accept the handover to acknowledge the outstanding items.";
  if (!d.handover.trim()) message = "Handover is optional. Leave both fields empty if none is needed.";
  else if (!file) message = "Save this handover in a managed workspace to request acceptance.";
  else if (dirty) message = "A new save requires fresh acceptance.";
  else if (file.accepted) message = "Another account accepted this handover.";
  else if (file.isEditor) message = "A different reviewer or publisher must accept the handover before submission.";
  return (
    <div className="ew-grid">
      <section className="ew-card ew-stack">
        <div className="ew-between">
          <h2>Outgoing Shift</h2>
          <span className="ew-pill">Internal Only</span>
        </div>
        <fieldset className="ew-stack" disabled={!edit}>
          <Field short label="Incoming Role" value={d.assigned} set={(assigned) => patch({ assigned })} />
          <Field
            label="Open Questions and Ownership"
            value={d.handover}
            set={(handover) => patch({ handover })}
            hint="Keep this to evidence gaps, safety and reporting follow-up. All reviewers and publishers in this workspace can read it."
          />
        </fieldset>
        <div className="ew-note">{message}</div>
        {available && (
          <button disabled={busy} type="button" className="ew-primary" onClick={() => act("accept")}>
            <Check />
            Accept Handover
          </button>
        )}
      </section>
      <section className="ew-card ew-stack">
        <h2>Shift Summary</h2>
        <h3>Objective</h3>
        <p>{d.objective || "No objective recorded."}</p>
        <h3>Safety Record</h3>
        <p>{d.safety || "No safety record supplied."}</p>
        <h3>Evidence Coverage</h3>
        <p>
          {d.events.length} records · {d.findings.length} findings ·{" "}
          {d.findings.filter((f) => !f.evidence.length).length} without citations
        </p>
        <p>Alert closure is {duration(d, "closure").minutes === null ? "unverified" : "recorded"}.</p>
      </section>
    </div>
  );
}
export function Debrief({ data: d, inspect }: { data: RecordData; inspect: (id: number) => void }) {
  return (
    <div className="ew-grid">
      <section className="ew-card ew-stack">
        <h2>Response Timeline</h2>
        <p>
          Measurements use alert creation as the starting point. The tick marks the agreed target. Missing timestamps
          leave the result unverified.
        </p>
        {(["ack", "notice", "closure"] as const).map((kind) => {
          const { start, end, minutes, target, status } = duration(d, kind);
          const max = Math.max((target || 1) * 1.3, minutes ?? 0, 1);
          let explanation = "Check the timestamp order.";
          if (!start) explanation = "Missing alert creation record.";
          else if (!end) explanation = "No matching record supplied.";
          else if (minutes !== null)
            explanation = start.time.replace("T", " ") + " to " + end.time.replace("T", " ") + " UTC.";
          const tone = minutes === null ? "" : "ew-good";
          return (
            <div className="ew-measure ew-stack" key={kind}>
              <div className="ew-between">
                <h3>{kinds[kind]}</h3>
                <span className={"ew-pill " + (status === "Late" ? "ew-red" : tone)}>{status}</span>
              </div>
              <div className="ew-between">
                <span>
                  <strong>{minutes ?? "?"}</strong> min {target !== null && " / " + target + " min target"}
                </span>
                <div className="ew-actions">
                  {[start, end].map(
                    (e) =>
                      e && (
                        <button type="button" key={e.id} onClick={() => inspect(e.id)}>
                          {ref(e.id)}
                        </button>
                      ),
                  )}
                </div>
              </div>
              {target !== null && minutes !== null && (
                <div className="ew-meter" aria-hidden="true">
                  <span className={status === "Late" ? "late" : ""} style={{ width: (minutes / max) * 100 + "%" }} />
                  <i style={{ left: (target / max) * 100 + "%" }} />
                </div>
              )}
              <small>{explanation}</small>
            </div>
          );
        })}
      </section>
      <section className="ew-card ew-stack">
        <h2>Exercise Record</h2>
        <p>{d.objective || "No objective recorded."}</p>
        {Object.entries(teams).map(([team, label]) => (
          <div key={team} className="ew-stack ew-measure">
            <h3>{label}</h3>
            {sorted(d.events)
              .filter((e) => e.team === team)
              .map((e) => (
                <div key={e.id}>
                  <button type="button" onClick={() => inspect(e.id)}>
                    {ref(e.id)}
                  </button>{" "}
                  {e.summary || "Observation pending."}
                </div>
              ))}
            {!d.events.some((e) => e.team === team) && <p>No observations supplied.</p>}
          </div>
        ))}
      </section>
    </div>
  );
}
