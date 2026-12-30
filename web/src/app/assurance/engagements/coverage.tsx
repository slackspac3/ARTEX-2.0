import { useState } from "react";

import { Check, Plus, Trash2 } from "lucide-react";

import { PRODUCT_NAME } from "@/config/brand";

import {
  bases,
  confirmed,
  coverage,
  impacts,
  industrial,
  layers,
  type Objective,
  type Operations,
  profiles,
  type RecordData,
  ref,
  results,
  sorted,
} from "./model";
import { type Editor, Field } from "./records";
import "./coverage.css";

const blankOperations: Operations = {
  process: "",
  owner: "",
  authority: "",
  zone: "",
  safety: "unknown",
  continuity: "unknown",
  confirmation: "",
};
function emptyObjective(id: number): Objective {
  return {
    id,
    service: "",
    owner: "",
    objective: "",
    profile: "infra",
    basis: "review",
    outcome: "pending",
    layers: [],
    reason: "",
    evidence: [],
  };
}
function toggle(items: number[], n: number) {
  return items.includes(n) ? items.filter((a) => a !== n) : [...items, n].sort((a, b) => a - b);
}
function OperationsReview({ data, edit, patch }: Editor) {
  const op = data.operations ?? blankOperations;
  const allowed = data.objectives?.filter(industrial).every((o) => o.basis === "observed");
  const set = (v: Partial<Operations>) => patch({ operations: { ...op, ...v } });
  const needsOwner = confirmed(op.continuity) || confirmed(op.safety);
  return (
    <fieldset className="ew-card ew-stack" disabled={!edit}>
      <h2>OT Exercise Review</h2>
      <p>
        Use one operational context per engagement. Record what the operations owner verified separately from the SOC
        observations. Use aliases approved for the client.
      </p>
      <div className="ew-split">
        <Field short label="Process Alias" value={op.process} set={(process) => set({ process })} />
        <Field short label="Zone or Conduit Alias" value={op.zone} set={(zone) => set({ zone })} />
        <Field short label="Operations Owner" value={op.owner} set={(owner) => set({ owner })} />
        <Field
          short
          label="Stop Authority"
          value={op.authority}
          hint="Internal role only. Omitted from the client report."
          set={(authority) => set({ authority })}
        />
        {(["continuity", "safety"] as const).map((key) => (
          <Field
            key={key}
            options={allowed ? impacts : { unknown: impacts.unknown, excluded: impacts.excluded }}
            label={key === "continuity" ? "Process Continuity" : "Safety Impact"}
            value={op[key]}
            set={(value) => set({ [key]: value })}
          />
        ))}
      </div>
      {allowed ? (
        <Field
          short
          label="Owner Approval Reference"
          value={op.confirmation}
          hint={`Use a client-safe reference to the signed determination. ${PRODUCT_NAME} does not validate the signature.`}
          set={(confirmation) => set({ confirmation })}
        />
      ) : (
        <p className="ew-note">
          Simulated and document reviews cannot confirm operational consequences. Every OT and facilities objective must
          use observed evidence to record a determination.
        </p>
      )}
      {needsOwner && !op.confirmation.trim() && (
        <p className="ew-alert">Supply the owner approval reference before submission.</p>
      )}
    </fieldset>
  );
}

export function OperationsHandover({ data }: { data: RecordData }) {
  const op = data.operations;
  if (!op) return null;
  return (
    <section className="ew-card ew-stack">
      <h2>Operations Handover</h2>
      <div className="ew-split">
        <div>
          <small>Operations Owner</small>
          <div>{op.owner || "Unassigned"}</div>
        </div>
        <div>
          <small>Stop Authority</small>
          <div>{op.authority || "Unassigned"}</div>
        </div>
        <div>
          <small>Process Continuity</small>
          <div>{impacts[op.continuity]}</div>
        </div>
        <div>
          <small>Safety Impact</small>
          <div>{impacts[op.safety]}</div>
        </div>
      </div>
      <p>
        {op.confirmation
          ? "Owner approval reference · " + op.confirmation
          : "No approval reference recorded. Keep unverified outcomes open for the owner."}
      </p>
    </section>
  );
}

export function ServiceCoverage({ data, edit, patch }: Editor) {
  const rows = data.objectives ?? [];
  const [selected, select] = useState<number>();
  const [layer, filter] = useState(0);
  const visible = rows.filter((o) => !layer || o.layers.includes(layer));
  const current = visible.find((o) => o.id === selected) ?? visible[0];
  const stats = coverage(data);
  function update(next: Objective[], drop?: number) {
    const sites = next.filter(industrial);
    let operations = data.operations;
    if (!sites.length && operations) {
      if (
        Object.values(operations).some((value) => value && value !== "unknown") &&
        !window.confirm("Remove the operational review? No other OT or facilities objective will remain.")
      )
        return;
      operations = undefined;
    } else if (sites.length) {
      operations = operations ?? blankOperations;
      if (
        sites.some((s) => s.basis !== "observed") &&
        (confirmed(operations.safety) || confirmed(operations.continuity) || operations.confirmation)
      ) {
        if (
          !window.confirm(
            "Changing the evidence basis will clear the operational determinations and approval reference. Continue?",
          )
        )
          return;
        operations = { ...operations, safety: "unknown", continuity: "unknown", confirmation: "" };
      }
    }
    patch({
      objectives: next,
      operations,
      ...(drop
        ? { findings: data.findings.map((f) => (f.objectiveId === drop ? { ...f, objectiveId: undefined } : f)) }
        : {}),
    });
  }
  function set(v: Partial<Objective>) {
    update(rows.map((o) => (o.id === current?.id ? { ...o, ...v } : o)));
    if (v.layers && layer && !v.layers.includes(layer)) filter(0);
  }
  function add() {
    let id = 1;
    while (rows.some((o) => o.id === id)) id++;
    update([...rows, { ...emptyObjective(id), layers: layer ? [layer] : [] }]);
    select(id);
  }
  return (
    <>
      <section className="ew-card ew-stack ew-coverage">
        <div className="ew-between">
          <div>
            <h2>Service Coverage</h2>
            <p>
              {stats.conclusive} of {stats.total} in-scope objectives marked Met or Gap. {stats.gaps}{" "}
              {stats.gaps === 1 ? "gap" : "gaps"} and {stats.excluded}{" "}
              {stats.excluded === 1 ? "exclusion" : "exclusions"}.
            </p>
          </div>
          {edit && (
            <button type="button" onClick={add} disabled={rows.length >= 30}>
              <Plus />
              Add Objective
            </button>
          )}
        </div>
        <p>
          Choose an objective to review it. Filter by OSI layer to see related services. Each objective counts once
          across all layers. A layer tag describes scope only.
        </p>
        <div className="sc-map">
          <div className="sc-row sc-titles">
            <button type="button" aria-pressed={layer === 0} onClick={() => filter(0)}>
              All Layers
            </button>
            {layers.map((name, i) => (
              <button
                key={name}
                title={name}
                type="button"
                aria-label={"Layer " + (i + 1) + " " + name}
                aria-pressed={layer === i + 1}
                onClick={() => filter(layer === i + 1 ? 0 : i + 1)}
              >
                L{i + 1}
                <small>{name}</small>
              </button>
            ))}
            <span>Outcome</span>
          </div>
          {visible.map((o) => (
            <button
              type="button"
              key={o.id}
              className="sc-row sc-pick"
              aria-pressed={current?.id === o.id}
              onClick={() => select(o.id)}
            >
              <span>
                {o.service || "New Objective"}
                <small>
                  O-{o.id} · {profiles[o.profile]} · {bases[o.basis]}
                </small>
              </span>
              {layers.map((name, i) => (
                <span key={name} className={o.layers.includes(i + 1) ? "sc-mark" : "sc-blank"}>
                  {o.layers.includes(i + 1) ? (
                    <>
                      <Check aria-hidden="true" />
                      <span className="sc-layer">L{i + 1}</span>
                    </>
                  ) : (
                    "·"
                  )}
                </span>
              ))}
              <span className={"ew-pill " + (o.outcome === "met" ? "ew-good" : o.outcome === "gap" ? "ew-red" : "")}>
                {results[o.outcome]}
              </span>
            </button>
          ))}
        </div>
        {!current && (
          <p className="ew-note">
            {layer
              ? "No objectives reference " + layers[layer - 1] + ". Select All Layers to see every objective."
              : "Add an objective to record a service, owner, evidence basis and OSI layers."}
          </p>
        )}
        {current && (
          <fieldset disabled={!edit} className="ew-stack">
            <div className="ew-between">
              <h3>Service Objective · O-{current.id}</h3>
              {edit && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("Remove this objective and unlink it from associated findings?"))
                      update(
                        rows.filter((o) => o.id !== current.id),
                        current.id,
                      );
                  }}
                >
                  <Trash2 />
                  Remove Objective
                </button>
              )}
            </div>
            <div className="ew-split">
              <Field short label="Service Alias" value={current.service} set={(service) => set({ service })} />
              <Field short label="Service Owner" value={current.owner} set={(owner) => set({ owner })} />
              <Field
                label="Service Profile"
                value={current.profile}
                options={profiles}
                set={(value) => set({ profile: value as Objective["profile"] })}
              />
              <Field
                label="Evidence Basis"
                value={current.basis}
                options={bases}
                set={(value) => set({ basis: value as Objective["basis"] })}
              />
            </div>
            <Field label="Assessment Objective" value={current.objective} set={(objective) => set({ objective })} />
            <fieldset className="sc-layers">
              <legend>OSI Layers</legend>
              {layers.map((name, i) => (
                <label key={name}>
                  <input
                    type="checkbox"
                    checked={current.layers.includes(i + 1)}
                    onChange={() => set({ layers: toggle(current.layers, i + 1) })}
                  />{" "}
                  L{i + 1} {name}
                </label>
              ))}
            </fieldset>
            <Field
              label="Assessment Result"
              value={current.outcome}
              options={results}
              set={(v) => set({ outcome: v as Objective["outcome"] })}
            />
            <Field
              label="Outcome Rationale"
              value={current.reason}
              set={(reason) => set({ reason })}
              hint="Explain exclusions and unverified results. This text appears in the client report."
            />
            <fieldset className="sc-links">
              <legend>Objective Evidence</legend>
              <p>Met and Gap require a published record. Update visibility in Red Team Log.</p>
              {!data.events.length && <small>Record an observation in Red Team Log to link it here.</small>}
              {sorted(data.events).map((e) => (
                <label key={e.id}>
                  <input
                    type="checkbox"
                    checked={current.evidence.includes(e.id)}
                    onChange={() => set({ evidence: toggle(current.evidence, e.id) })}
                  />
                  <span>
                    {ref(e.id)} · {e.source || "Unnamed Source"}
                  </span>
                  <small>{e.publish ? "Client" : "Internal"}</small>
                </label>
              ))}
            </fieldset>
          </fieldset>
        )}
      </section>
      {rows.some(industrial) && <OperationsReview edit={edit} data={data} patch={patch} />}
    </>
  );
}
