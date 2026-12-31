import { useState } from "react";

import { ChevronLeft, ChevronRight, FileCheck2, Files, Info, LockKeyhole } from "lucide-react";

import { type Access, type Audit, type Snapshot, type Stage, stages } from "@/lib/assurance";

import { type Decision, Review } from "./review";

export const order: Stage[] = ["approved", "recommended", "pending", "returned", "changed"];

export function Overview({ data, role }: { data: Snapshot; role: Access["role"] }) {
  const c = data.counts;
  return (
    <section className="ac-overview" aria-labelledby="coverage">
      <div>
        <h2 id="coverage">
          <FileCheck2 size={19} />
          Review Coverage
        </h2>
        <div className="ac-metric">
          <span>{c.approved.toLocaleString()}</span> of {c.total.toLocaleString()} approved
        </div>
        <div className="ac-bar" aria-hidden="true">
          {order.map((key) => (
            <div data-stage={key} key={key} style={{ flexGrow: c[key] }} />
          ))}
        </div>
        <dl className="ac-legend">
          {order.map((key) => (
            <div key={key}>
              <dt>
                <i data-stage={key} />
                {stages[key]}
              </dt>
              <dd>{c[key].toLocaleString()}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="ac-gaps">
        <h2>
          <Files size={18} />
          Evidence Gaps
        </h2>
        <dl>
          <div>
            <dt>Without Linked Records</dt>
            <dd>{c.unlinked.toLocaleString()}</dd>
          </div>
          <div>
            <dt>Outdated Reports</dt>
            <dd>{c.outdated.toLocaleString()}</dd>
          </div>
        </dl>
        <p>These groups may overlap. The counts cover all current findings in the workspace.</p>
      </div>
      <details className="ac-method" open={role === "Executive"}>
        <summary>
          <Info size={16} />
          How These Counts Work
        </summary>
        <p>
          Each finding counts once, using its latest retained decision. Approval requires a recommendation and an
          independent sign-off. Changes to the finding or its evidence references invalidate the decision. Expired
          decisions return to the review queue.
        </p>
        <p>
          Evidence checks measure what is recorded. They cannot establish that a claim is accurate or that a problem has
          been resolved. Review status is separate from the original finding’s disposition.
        </p>
      </details>
    </section>
  );
}

export type Page = { stage: Stage | ""; cursors: string[] };
export function Queue({
  data,
  role,
  page,
  change,
  busy,
  submit,
}: {
  data: Snapshot;
  role: Access["role"];
  page: Page;
  change: (next: Page) => void;
  busy: boolean;
  submit: (decision: Decision) => void;
}) {
  const [chosen, choose] = useState("");
  const items = data.items ?? [];
  const item = items.find((i) => i.id === chosen) ?? items[0];
  return (
    <section className="ac-panel" aria-labelledby="queue">
      <div className="ac-head ac-flex">
        <h2 id="queue">Review Queue</h2>
        <label className="ac-filter">
          Review Stage
          <select
            disabled={busy}
            value={page.stage}
            onChange={(e) => change({ stage: e.target.value as Page["stage"], cursors: [] })}
          >
            <option value="">All Stages</option>
            {order.map((key) => (
              <option key={key} value={key}>
                {stages[key]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!item ? (
        <p className="ac-empty">
          {data.counts.total ? "No findings match this stage." : "No findings are available for review."}
        </p>
      ) : (
        <div className="ac-columns">
          <div className="ac-list">
            <div className="ac-row ac-labels">
              <span>Finding</span>
              <span>Severity</span>
              <span>Stage</span>
              <span />
            </div>
            <div className="ac-scroll">
              {items.map((i) => (
                <button
                  className="ac-row"
                  key={i.id}
                  type="button"
                  disabled={busy}
                  aria-pressed={i.id === item.id}
                  onClick={() => choose(i.id)}
                >
                  <span>#{i.id}</span>
                  <span>
                    {i.severity[0]?.toUpperCase()}
                    {i.severity.slice(1)}
                  </span>
                  <span className="ac-stage" data-stage={i.stage}>
                    {stages[i.stage]}
                  </span>
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              ))}
            </div>
            {(Boolean(data.next) || page.cursors.length > 0) && (
              <div className="ac-pager ac-flex">
                <button
                  type="button"
                  className="ac-button"
                  disabled={busy || !page.cursors.length}
                  onClick={() => change({ ...page, cursors: page.cursors.slice(0, -1) })}
                >
                  <ChevronLeft size={15} />
                  Previous
                </button>
                <span>Page {page.cursors.length + 1}</span>
                <button
                  type="button"
                  className="ac-button"
                  disabled={busy || !data.next}
                  onClick={() => change({ ...page, cursors: [...page.cursors, data.next ?? ""] })}
                >
                  Next
                  <ChevronRight size={15} />
                </button>
              </div>
            )}
          </div>
          <Review key={item.id + item.revision + item.previous} item={item} role={role} busy={busy} submit={submit} />
        </div>
      )}
    </section>
  );
}

export function Policy({ access }: { access: Access }) {
  return (
    <section className="ac-policy">
      <h2>
        <LockKeyhole size={16} />
        Data Protection
      </h2>
      <p>
        Original evidence, names, and AI output stay out of this view and the executive report. Finding numbers and
        shortened account references can still identify records internally.
      </p>
      {access.managed ? (
        <p>
          Review decisions are retained for {access.reviewDays} days and audit events for {access.auditDays} days. This
          policy covers the Assurance Center only. Source records, backups, and downloaded copies have separate
          retention policies.
        </p>
      ) : (
        <p>Local mode is read-only. Enterprise sign-off, audit history, and exports require a governed workspace.</p>
      )}
    </section>
  );
}

const actions: Record<string, string> = {
  audit: "Audit History",
  summary: "Review Summary",
  report: "Executive Report",
  sign_in: "Sign In",
  sign_out: "Sign Out",
  identity_transition: "Local Account Transition",
  account_bootstrap: "Set Up Administrator",
  account_create: "Create Account",
  account_list: "Account List",
  account_reset: "Reset Password",
  account_disable: "Disable Account",
  account_enable: "Enable Account",
  account_revoke: "Revoke Sessions",
  account_role: "Change Role",
  password_change: "Change Password",
  decision: "Decision",
  panel: "Panel Access",
  panel_write: "Panel Request",
  panel_result: "Panel Response",
  panel_commit: "Database Commit",
  assurance: "Assurance Center",
  engagement: "Engagement List",
};
export function History({ events }: { events: Audit[] }) {
  const responses = new Set(
    events.filter((event) => event.action === "panel_result" && event.requestId).map((event) => event.requestId),
  );
  const commits = new Set(
    events
      .filter((event) => event.action === "panel_commit" && event.requestId && event.outcome === "committed")
      .map((event) => event.requestId),
  );
  return (
    <section className="ac-panel">
      <div className="ac-head">
        <h2>Audit History</h2>
        <p className="ac-secondary">
          The latest 100 events appear first. Match the request ID across rows. A response shows the panel’s HTTP
          decision. A database commit confirms a saved transaction. Neither proves the outcome of later work.
        </p>
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to scroll the audit table on small screens. */}
      <section className="ac-table" tabIndex={0} aria-label="Audit Events">
        <table>
          <thead>
            <tr>
              {["Time", "Account", "Role", "Action", "Request ID", "Finding", "Outcome"].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <td>{new Date(e.at).toLocaleString()}</td>
                <td>
                  <code>{e.actor || "Unknown"}</code>
                </td>
                <td>{e.role || "Unassigned"}</td>
                <td>
                  {/^engagement:\d+:\d+$/.test(e.action)
                    ? `Engagement #${e.action.split(":")[1]} · Revision ${e.action.split(":")[2]}`
                    : auditLabel(e.action)}
                </td>
                <td>{e.requestId ? <code>#{e.requestId}</code> : "N/A"}</td>
                <td>{e.finding === "0" ? "N/A" : `#${e.finding}`}</td>
                <td>
                  {e.outcome[0]?.toUpperCase()}
                  {e.outcome.slice(1)}
                  {e.action === "panel_result" && e.httpStatus ? <div>HTTP {e.httpStatus}</div> : null}
                  {e.action === "panel_write" && e.outcome === "requested" && (
                    <>
                      {!e.requestId || !responses.has(e.requestId) ? <div>No Response Shown</div> : null}
                      {!e.requestId || !commits.has(e.requestId) ? <div>No Commit Shown</div> : null}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </section>
  );
}

function auditLabel(action: string) {
  const [verb, target] = action.split(":");
  const label = Object.hasOwn(actions, verb) ? actions[verb] : "Other";
  if (verb.startsWith("account_") && target && /^[a-z0-9_-]{12}$/i.test(target)) return `${label} · ${target}`;
  return label;
}
