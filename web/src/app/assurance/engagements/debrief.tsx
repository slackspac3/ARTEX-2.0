import { useState } from "react";

import {
  type Brief,
  duration,
  type Entry,
  kinds,
  project,
  type RecordData,
  ref,
  sorted,
  teams,
  trackTimes,
} from "./model";

type Inspect = (id: number) => void;
type Interval = ReturnType<typeof duration>;

function linkRecord(event: Entry, inspect: Inspect) {
  return (
    <button
      type="button"
      key={event.id}
      onClick={() => inspect(event.id)}
      aria-label={`Inspect ${ref(event.id)} · ${kinds[event.kind]}`}
    >
      {ref(event.id)}
    </button>
  );
}

function explanation({ start, end, minutes, lower, upper, target, status }: Interval) {
  if (!start) return "Missing alert creation record.";
  if (!end) return "No matching record supplied.";
  if (minutes === null || lower === null || upper === null || lower < 0) return "The time order needs review.";
  if (status === "Unverified" && target !== null && lower <= target && upper > target)
    return "The possible interval crosses the target.";
  if (status === "Unverified") return "Check the timestamps and their uncertainty.";
  const day = start.time.slice(0, 10) !== end.time.slice(0, 10);
  const time = (e: Entry) =>
    (day ? e.time.replace("T", " ") : e.time.slice(11)) + (e.uncertainty ? ` ± ${e.uncertainty} min` : "");
  return `${time(start)} to ${time(end)} UTC.`;
}

function IntervalRow({
  label,
  interval,
  scale,
  inspect,
}: {
  label: string;
  interval: Interval;
  scale: number;
  inspect: Inspect;
}) {
  const { start, end, minutes, target, status, lower, upper } = interval;
  const valid = minutes !== null && lower !== null && upper !== null && lower >= 0;
  let tone = "";
  if (status === "Late") tone = "ew-red";
  if (status === "Within Target" || status === "Recorded") tone = "ew-good";
  const extent = (value: number) => `${(value / scale) * 100}%`;
  let elapsed = "No Interval";
  if (valid) elapsed = `${lower === upper ? String(minutes) : `${lower} to ${upper}`} min`;
  return (
    <div className="ew-interval">
      <div>
        <h4>{label}</h4>
        <small>{target === null ? "No target" : `${target} min target`}</small>
      </div>
      <div className="ew-interval-chart">
        <div className="ew-between">
          <span>{elapsed}</span>
          <span className={`ew-pill ${tone}`}>{status}</span>
        </div>
        {target !== null && (
          <div aria-hidden="true" className="ew-interval-scale">
            {valid && <span className={tone} style={{ width: extent(lower) }} />}
            {valid && lower !== upper && <i style={{ left: extent(lower), width: extent(upper - lower) }} />}
            <b style={{ left: extent(target) }} />
          </div>
        )}
        <small>{explanation(interval)}</small>
      </div>
      <div className="ew-actions ew-interval-refs">
        {start && linkRecord(start, inspect)}
        {end && linkRecord(end, inspect)}
      </div>
    </div>
  );
}

function ResponseComparison({ data, inspect }: { data: Brief; inspect: Inspect }) {
  const tracks = trackTimes(data).map((track) => ({
    ...track,
    ack: duration(data, "ack", track.id),
    notice: duration(data, "notice", track.id),
    closure: duration(data, "closure", track.id),
  }));
  const maximum = Math.max(
    1,
    ...tracks.flatMap((t) => [t.acknowledge, t.notify, t.ack.upper ?? 0, t.notice.upper ?? 0]),
  );
  const scale = Math.ceil(maximum * 1.08);
  if (!tracks.length)
    return (
      <p>
        No responses to compare. In Red Team Log, add a response and link its alert and milestones. The client view
        shows only responses with included records.
      </p>
    );
  return (
    <>
      <p>
        Each response starts at its own alert. Bars use the same scale, from 0 to {scale} minutes. The line marks the
        target and stripes show clock uncertainty. Select a reference to review its timing.
      </p>
      {tracks.map((t) => (
        <article className="ew-measure ew-comparison" key={t.id}>
          {data.version === 2 && (
            <h3>
              <code>R-{t.id}</code> {t.name || "Untitled Response"}
            </h3>
          )}
          <IntervalRow label="Acknowledgment" interval={t.ack} inspect={inspect} scale={scale} />
          <IntervalRow label="Notification" interval={t.notice} inspect={inspect} scale={scale} />
          <IntervalRow label="Alert Closure" interval={t.closure} inspect={inspect} scale={scale} />
        </article>
      ))}
    </>
  );
}

function TeamRecords({ data, inspect, client }: { data: Brief; inspect: Inspect; client: boolean }) {
  const [filter, setFilter] = useState("");
  const track = data.responses?.some((t) => String(t.id) === filter) ? filter : "";
  const entries = sorted(data.events).filter((e) => !track || String(e.response) === track);
  return (
    <section className="ew-card ew-stack">
      <div className="ew-between">
        <h2>Exercise Record</h2>
        {data.version === 2 && (
          <label className="ew-inline">
            Filter Accounts
            <select value={track} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All Responses</option>
              {data.responses?.map((t) => (
                <option key={t.id} value={t.id}>
                  R-{t.id} · {t.name || "Untitled Response"}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="ew-team-grid">
        {Object.entries(teams).map(([team, label]) => {
          const accounts = entries.filter((e) => e.team === team);
          return (
            <div key={team}>
              <h3>{label}</h3>
              {accounts.map((e) => (
                <div className="ew-measure" key={e.id}>
                  <div className="ew-between">
                    {linkRecord(e, inspect)}
                    <small>{e.time ? `${e.time.replace("T", " ")} UTC` : "Time Pending"}</small>
                  </div>
                  {data.version === 2 && (
                    <small>
                      {e.response ? `R-${e.response}` : "Unassigned"} · {client || e.publish ? "Client" : "Internal"}
                    </small>
                  )}
                  <p>{e.summary || "Observation pending."}</p>
                  {!client && e.corroboration && (
                    <details className="ew-internal">
                      <summary>Internal Account</summary>
                      <p>{e.corroboration}</p>
                    </details>
                  )}
                </div>
              ))}
              {!accounts.length && <p>No observations supplied.</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Debrief({ data: d, inspect }: { data: RecordData; inspect: Inspect }) {
  const [client, setClient] = useState(false);
  const data = client ? project(d) : d;
  const privateCount = d.events.filter((e) => !e.publish).length;
  return (
    <>
      <section className="ew-card ew-stack">
        <div className="ew-between">
          <h2>Response Timeline</h2>
          {d.version === 2 && (
            <div className="ew-filters">
              <button type="button" aria-pressed={!client} onClick={() => setClient(false)}>
                All Evidence
              </button>
              <button type="button" aria-pressed={client} onClick={() => setClient(true)}>
                Client Evidence
              </button>
            </div>
          )}
        </div>
        {d.version === 2 && (
          <p role="status" className="ew-note">
            {client
              ? "Client preview. Times use only records selected for publication."
              : "Internal review. Times include records withheld from the client."}{" "}
            Internal records · {privateCount} of {d.events.length}.
          </p>
        )}
        <ResponseComparison data={data} inspect={inspect} />
      </section>
      <TeamRecords data={data} inspect={inspect} client={client} />
    </>
  );
}
