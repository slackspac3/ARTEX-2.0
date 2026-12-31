import { useId, useRef, useState } from "react";

import { ArrowRight, Check, Clock, Plus, Trash2 } from "lucide-react";

import { PRODUCT_NAME } from "@/config/brand";

import {
  type Change,
  duration,
  type Entry,
  type FileView,
  kinds,
  outcomes,
  type RecordData,
  type ResponseTrack,
  ref,
  sorted,
  teams,
  trackTimes,
  withoutEvent,
} from "./model";
import "./timeline.css";

export { Debrief } from "./debrief";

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
  // HTML maxLength counts UTF-16 units. The API counts Unicode code points.
  const limit = short ? 120 : 1600;
  const long = !type && !options && Array.from(value ?? "").length > limit;
  const props = {
    id,
    value,
    "aria-invalid": long || undefined,
    "aria-describedby": long ? `${id}-length` : hint ? `${id}-hint` : undefined,
  };
  let field = <textarea {...props} dir="auto" rows={3} maxLength={limit * 2} onChange={(e) => set(e.target.value)} />;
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
    field = (
      <input
        {...props}
        dir={type ? undefined : "auto"}
        type={type ?? "text"}
        maxLength={limit * 2}
        onChange={(e) => set(e.target.value)}
      />
    );
  return (
    <div className="ew-field">
      <label htmlFor={id}>{label}</label>
      {field}
      {long && (
        <small id={`${id}-length`} role="alert">
          Shorten this field to {limit} characters or fewer.
        </small>
      )}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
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
        <h3>{d.version === 2 ? "Default Response Targets" : "Response Targets"}</h3>
        <p>
          {d.version === 2
            ? "Set the minutes from alert creation for new responses. Edit existing targets in Red Team Log."
            : "Minutes from alert creation. Both targets appear in the client report."}
        </p>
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
type ResponseFilter = "" | "unassigned" | `${number}`;

function trackName(track: ResponseTrack) {
  return `R-${track.id} · ${track.name.trim() || "Untitled Response"}`;
}

function TrackBar({
  data: d,
  edit,
  patch,
  filter,
  choose,
}: Editor & { filter: ResponseFilter; choose: (id: ResponseFilter) => void }) {
  const tracks = d.responses ?? [];
  const active = tracks.find((t) => String(t.id) === filter);
  const [editing, setEditing] = useState(false);
  const used = active && d.events.some((e) => e.response === active.id);
  const name = useRef<HTMLInputElement>(null);
  function open() {
    setEditing(true);
    requestAnimationFrame(() => name.current?.focus());
  }
  function add() {
    const ids = new Set(tracks.map((t) => t.id));
    let id = Math.max(0, ...ids) + 1;
    if (id > 9999999) {
      id = 1;
      while (ids.has(id)) id++;
    }
    patch({
      responses: [...tracks, { id, name: "", acknowledge: d.acknowledge, notify: d.notify }],
    });
    choose(`${id}`);
    open();
  }
  function change(v: Partial<ResponseTrack>) {
    patch({ responses: tracks.map((t) => (t.id === active?.id ? { ...t, ...v } : t)) });
  }
  return (
    <section aria-label="Response Timelines" className="ew-card ew-stack ew-tracks">
      <div className="ew-track-picker">
        <label className="ew-inline">
          Response Timelines
          <select
            value={filter}
            onChange={(e) => {
              choose(e.target.value as ResponseFilter);
              setEditing(false);
            }}
          >
            <option value="">All Responses</option>
            <option value="unassigned">Unassigned</option>
            {tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {trackName(t)}
              </option>
            ))}
          </select>
        </label>
        {edit && (
          <div className="ew-actions">
            {active && (
              <button type="button" aria-expanded={editing} onClick={() => (editing ? setEditing(false) : open())}>
                {editing ? "Hide Details" : "Edit Response"}
              </button>
            )}
            <button type="button" disabled={tracks.length >= 30} onClick={add}>
              <Plus /> Add Response
            </button>
          </div>
        )}
      </div>
      {edit && editing && active && (
        <div className="ew-measure ew-stack">
          <div className="ew-track-settings">
            <label className="ew-field">
              <span>Response Name</span>
              <input
                ref={name}
                type="text"
                dir="auto"
                maxLength={240}
                aria-invalid={Array.from(active.name).length > 120 || undefined}
                value={active.name}
                onChange={(e) => change({ name: e.target.value })}
              />
              {Array.from(active.name).length > 120 && (
                <small role="alert">Shorten the name to 120 characters or fewer.</small>
              )}
            </label>
            {(["acknowledge", "notify"] as const).map((key) => (
              <label className="ew-field" key={key}>
                <span>{key === "acknowledge" ? "Acknowledgment (min)" : "Notification (min)"}</span>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={active[key] || ""}
                  onChange={(e) => change({ [key]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
          <p>
            Use a client-safe name. Both targets start at alert creation. Each response can have one record for each
            milestone.
          </p>
          {used ? (
            <small>Reassign the linked records before removing this response.</small>
          ) : (
            <button
              type="button"
              className="ew-danger"
              onClick={() => {
                if (!window.confirm("Remove this empty response from the draft?")) return;
                patch({ responses: tracks.filter((t) => t.id !== active.id) });
                choose("");
                setEditing(false);
              }}
            >
              <Trash2 /> Remove Response
            </button>
          )}
        </div>
      )}
      {!tracks.length && (
        <p>
          {edit
            ? "Add a response to pair an alert with its milestones. General observations can stand alone."
            : "No responses recorded."}
        </p>
      )}
      {tracks.length === 30 && edit && <p>This engagement has reached its limit of 30 responses.</p>}
    </section>
  );
}

function EvidenceReview({ current, change }: { current: Entry; change: (v: Partial<Entry>) => void }) {
  const ready = Boolean(current.source.trim() && current.summary.trim() && current.time);
  return (
    <>
      <div className={current.publish ? "ew-release-choice is-shared" : "ew-release-choice"}>
        <label className="ew-check">
          <input
            type="checkbox"
            checked={!!current.publish}
            disabled={!ready && !current.publish}
            onChange={(e) => change({ publish: e.target.checked })}
          />
          <span>Include in Client Report</span>
        </label>
        <small role="status">
          {current.publish &&
            "The source label, team, observation, response and timing will appear in the appendix. Editing these fields clears this choice."}
          {!current.publish && ready && "This record is internal. Check the client-facing fields before including it."}
          {!current.publish &&
            !ready &&
            "Complete the source label, time and observation before including this record."}
        </small>
      </div>
      <details className="ew-internal" key={current.id}>
        <summary>
          Internal Review{[current.note, current.corroboration, current.custodian].some(Boolean) && " · On File"}
        </summary>
        <div className="ew-stack">
          <p>Reviewers and publishers can read these fields. They stay out of the client report.</p>
          <Field
            label="Evidence Custodian"
            short
            value={current.custodian ?? ""}
            set={(custodian) => change({ custodian })}
            hint="Use the responsible role or an approved alias."
          />
          <Field
            label="Corroborating or Contrary Account"
            value={current.corroboration ?? ""}
            set={(corroboration) => change({ corroboration })}
          />
          <Field
            label="Reviewer Note"
            value={current.note ?? ""}
            set={(note) => change({ note })}
            hint="Record any discrepancy, decision or open question. Keep original evidence with its custodian."
          />
        </div>
      </details>
    </>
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
  const [track, setTrack] = useState<ResponseFilter>("");
  const panel = useRef<HTMLHeadingElement>(null);
  const timeline = useRef<HTMLHeadingElement>(null);
  const responseHint = useId();
  const clockHint = useId();
  const multi = d.version === 2;
  const tracks = d.responses ?? [];
  const entries = sorted(d.events).filter(
    (e) =>
      (!filter || e.team === filter) &&
      (!multi || !track || (track === "unassigned" ? !e.response : String(e.response) === track)),
  );
  const current = entries.find((e) => e.id === selected) ?? entries[0];
  const linked = d.findings.flatMap((f, i) =>
    current &&
    (f.evidence.includes(current.id) || f.contrary?.includes(current.id) || f.followup?.evidence.includes(current.id))
      ? [i]
      : [],
  );
  const objectives = d.objectives?.filter((o) => current && o.evidence.includes(current.id)) ?? [];
  const response = tracks.find((t) => t.id === current?.response);
  const alert = d.events.find((e) => e.kind === "alert" && (e.response ?? 0) === (current?.response ?? 0));
  const occupied = (id: number, kind: Entry["kind"]) =>
    kind !== "observation" && d.events.some((e) => e.id !== current.id && e.response === id && e.kind === kind);
  function chooseTrack(id: ResponseFilter) {
    setTrack(id);
    setFilter("");
  }
  function change(v: Partial<Entry>) {
    const clientEdit =
      multi && ["source", "summary", "time", "kind", "team", "response", "uncertainty"].some((k) => k in v);
    patch({
      events: d.events.map((e) =>
        e.id === current.id ? { ...e, ...v, ...(clientEdit ? { publish: false } : {}) } : e,
      ),
    });
    select(current.id);
  }
  function inspect(id: number) {
    select(id);
    if (window.matchMedia("(max-width: 740px)").matches) requestAnimationFrame(() => panel.current?.focus());
  }
  function add() {
    const ids = new Set(d.events.map((e) => e.id));
    let id = Math.max(0, ...ids) + 1;
    if (id > 999999) {
      id = 1;
      while (ids.has(id)) id++;
    }
    const defaultTrack = !track && tracks.length === 1 ? tracks[0].id : 0;
    const assigned = track === "unassigned" ? 0 : Number(track) || defaultTrack;
    const entry: Entry = {
      id,
      time: new Date().toISOString().slice(0, 16),
      team: "red",
      kind: "observation",
      source: "",
      summary: "",
    };
    if (multi) entry.response = assigned;
    patch({ events: [...d.events, entry] });
    setFilter("");
    inspect(id);
  }
  return (
    <>
      {multi && <TrackBar data={d} edit={edit} patch={patch} filter={track} choose={chooseTrack} />}
      <div className="ew-grid ew-log">
        <section className="ew-card ew-stack">
          <div className="ew-between">
            <h2 tabIndex={-1} ref={timeline}>
              Event Timeline
            </h2>
            {edit && (
              <button type="button" disabled={d.events.length >= 100} onClick={add}>
                <Plus /> Add Record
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
                <button type="button" aria-pressed={current?.id === e.id} onClick={() => inspect(e.id)}>
                  <time>
                    {e.time.slice(11) || "–"}
                    <small>{e.time.slice(0, 10)}</small>
                  </time>
                  <i className={`ew-${e.team}`} />
                  <span>
                    {e.source || "Untitled Record"}
                    <small>
                      <span className={`ew-pill ew-${e.team}`}>{teams[e.team]}</span> {ref(e.id)}
                      {multi && (e.publish ? " · Client" : " · Internal")}
                    </small>
                    {multi && (
                      <small>
                        {e.response ? `R-${e.response}` : "Unassigned"} · {kinds[e.kind]}
                      </small>
                    )}
                  </span>
                  <ArrowRight />
                </button>
              </li>
            ))}
          </ol>
          {!entries.length && (
            <p>
              {d.events.length
                ? "No records match these filters. Try a different team or response."
                : "No evidence recorded yet."}{" "}
              {edit && "Choose Add Record to enter a reviewed observation."}
            </p>
          )}
          <div className="ew-between">
            <small>
              <Clock /> All times in UTC
            </small>
            <small>
              {entries.length} of {d.events.length} records
            </small>
          </div>
          {d.events.length === 100 && edit && <p>This engagement has reached its limit of 100 records.</p>}
        </section>
        {current ? (
          <section className="ew-card ew-stack">
            <div className="ew-between">
              <h2 ref={panel} tabIndex={-1}>
                Evidence Review
              </h2>
              <code>{ref(current.id)}</code>
            </div>
            <fieldset disabled={!edit} className="ew-stack">
              <Field short label="Source Label" value={current.source} set={(source) => change({ source })} />
              {multi && (
                <label className="ew-field">
                  <span id={`${responseHint}-label`}>Response</span>
                  <select
                    aria-labelledby={`${responseHint}-label`}
                    aria-describedby={response ? undefined : responseHint}
                    value={current.response ?? 0}
                    onChange={(e) => {
                      setTrack("");
                      change({ response: Number(e.target.value) });
                    }}
                  >
                    <option value={0} disabled={current.kind !== "observation"}>
                      Unassigned
                    </option>
                    {tracks.map((t) => (
                      <option value={t.id} key={t.id} disabled={occupied(t.id, current.kind)}>
                        {trackName(t)}
                        {occupied(t.id, current.kind) && " (Already Recorded)"}
                      </option>
                    ))}
                  </select>
                  {!response && (
                    <small id={responseHint}>Assign a response to record an alert or its milestones.</small>
                  )}
                </label>
              )}
              <div className="ew-split">
                <Field
                  label="Source Team"
                  value={current.team}
                  options={teams}
                  set={(v) => {
                    setFilter("");
                    change({ team: v as Entry["team"] });
                  }}
                />
                <label className="ew-field">
                  <span>Record Type</span>
                  <select value={current.kind} onChange={(e) => change({ kind: e.target.value as Entry["kind"] })}>
                    {(Object.keys(kinds) as Entry["kind"][]).map((kind) => {
                      const taken = response && occupied(response.id, kind);
                      return (
                        <option
                          key={kind}
                          value={kind}
                          disabled={multi && kind !== "observation" && (!response || taken)}
                        >
                          {kinds[kind]}
                          {taken && " (Already Recorded)"}
                        </option>
                      );
                    })}
                  </select>
                </label>
              </div>
              <Field label="Time (UTC)" type="datetime-local" value={current.time} set={(time) => change({ time })} />
              {multi && (
                <label className="ew-field">
                  <span id={`${clockHint}-label`}>Clock Uncertainty (± min)</span>
                  <input
                    aria-labelledby={`${clockHint}-label`}
                    aria-describedby={clockHint}
                    type="number"
                    min={0}
                    max={1440}
                    value={current.uncertainty ?? 0}
                    onChange={(e) => change({ uncertainty: Number(e.target.value) })}
                  />
                  <small id={clockHint}>
                    Enter the maximum clock error in whole minutes. Zero treats the timestamp as exact.
                  </small>
                </label>
              )}
              {alert && current.kind !== "observation" && current.time && current.time < alert.time && (
                <p className="ew-alert">This time precedes alert {ref(alert.id)}. Check the response and both times.</p>
              )}
              <Field
                label="Reviewed Observation"
                hint={
                  multi
                    ? `Use a client-safe alias and summary. Keep raw data and personal details outside ${PRODUCT_NAME}.`
                    : "The source label and observation appear in the client appendix. Omit names, raw data and private notes."
                }
                value={current.summary}
                set={(summary) => change({ summary })}
              />
              {multi && <EvidenceReview current={current} change={change} />}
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
            {objectives.length > 0 && (
              <p>Referenced by {objectives.map((o) => o.service || `Objective ${o.id}`).join(", ")}.</p>
            )}
            <div className="ew-actions">
              {edit && (
                <button
                  type="button"
                  className="ew-danger"
                  onClick={() => {
                    if (window.confirm("Remove this record and all its evidence links from the draft?")) {
                      patch(withoutEvent(d, current.id));
                      timeline.current?.focus();
                    }
                  }}
                >
                  <Trash2 />
                  Remove Record
                </button>
              )}
              <button type="button" className="ew-log-back" onClick={() => timeline.current?.focus()}>
                Back to Timeline
              </button>
            </div>
          </section>
        ) : (
          <div className="ew-card ew-stack">
            <h2>Evidence Review</h2>
            <p>Select a record to inspect its source and linked findings.</p>
          </div>
        )}
      </div>
    </>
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
        {d.version === 2 ? (
          <p>
            Alert closure recorded for{" "}
            {trackTimes(d).filter((t) => duration(d, "closure", t.id).status === "Recorded").length} of{" "}
            {trackTimes(d).length} responses.
          </p>
        ) : (
          <p>Alert closure is {duration(d, "closure").minutes === null ? "unverified" : "recorded"}.</p>
        )}
      </section>
    </div>
  );
}
