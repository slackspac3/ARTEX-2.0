import { useState } from "react";

import { Check, CircleAlert, FileSearch, ShieldCheck } from "lucide-react";

import { type Access, explain, type ReviewItem, reasons, stages } from "@/lib/assurance";

export type Decision = {
  id: string;
  revision: string;
  previous: string;
  attest: boolean;
  outcome: "recommended" | "approved" | "returned";
  reason: keyof typeof reasons;
};

export function Review({
  item,
  role,
  submit,
  busy,
}: {
  item: ReviewItem;
  role: Access["role"];
  submit: (decision: Decision) => void;
  busy: boolean;
}) {
  const [attest, setAttest] = useState(false);
  const [reason, setReason] = useState<"insufficient" | "conflict" | "sensitive">("insufficient");
  const second = role === "Publisher" && item.stage === "recommended";
  const decide =
    (role === "Reviewer" && ["pending", "changed", "returned"].includes(item.stage)) || (second && !item.sameSigner);
  const checks = explain(item);
  const record = { id: item.id, previous: item.previous, revision: item.revision, attest };
  return (
    <section className="ac-detail" aria-labelledby="review-heading">
      <div className="ac-flex">
        <h3 id="review-heading">Finding #{item.id}</h3>
        <span className="ac-stage" data-stage={item.stage}>
          {stages[item.stage]}
        </span>
      </div>
      <p className="ac-secondary">
        Record fingerprint <code title={item.revision}>{item.revision.slice(0, 12)}</code>
      </p>
      {item.stage === "changed" && (
        <p className="ac-notice">The record changed after the last decision. It needs a fresh review.</p>
      )}
      {item.reason && (
        <p className="ac-notice">
          {reasons[item.reason]}{" "}
          {item.recorded && <time dateTime={item.recorded}>{new Date(item.recorded).toLocaleString()}</time>}
        </p>
      )}
      <h4>
        <FileSearch size={17} />
        Evidence Checks
      </h4>
      <dl className="ac-checks">
        {checks.map((check) => (
          <div key={check.label}>
            <dt>{check.label}</dt>
            <dd data-pass={check.pass}>
              {check.value}
              {check.pass ? (
                <Check size={15} aria-label="Passed" />
              ) : (
                <CircleAlert size={15} aria-label="Needs Review" />
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="ac-note">
        {item.eligible
          ? "The record meets the review criteria. A person must still compare the conclusion with the original evidence."
          : "Review the flagged checks before sign-off. An automated check cannot resolve missing or conflicting evidence."}
      </p>
      {second && item.sameSigner && <p className="ac-notice">Another person must sign off on your recommendation.</p>}
      {decide && (
        <div className="ac-decision">
          <h4>
            <ShieldCheck size={17} />
            {second ? "Independent Sign-Off" : "Reviewer Decision"}
          </h4>
          <p className="ac-note">
            Original records stay in the restricted evidence store. If you cannot access them independently, leave this
            review open.
          </p>
          <label className="ac-confirm">
            <input type="checkbox" checked={attest} onChange={(e) => setAttest(e.target.checked)} disabled={busy} />I
            checked the original evidence for this version.
          </label>
          <button
            type="button"
            className="ac-button primary"
            onClick={() =>
              submit({
                ...record,
                outcome: second ? "approved" : "recommended",
                reason: second ? "independent" : "supported",
              })
            }
            disabled={busy || !attest || !item.eligible}
          >
            {second ? "Approve Review" : "Recommend Approval"}
          </button>
          <label className="ac-reason">
            Return Reason
            <select value={reason} onChange={(e) => setReason(e.target.value as typeof reason)} disabled={busy}>
              <option value="insufficient">Incomplete Evidence</option>
              <option value="conflict">Conflicting Evidence</option>
              <option value="sensitive">Sensitive Information</option>
            </select>
          </label>
          <button
            className="ac-button"
            type="button"
            disabled={busy || !attest}
            onClick={() => submit({ ...record, outcome: "returned", reason })}
          >
            Return for Review
          </button>
        </div>
      )}
    </section>
  );
}
