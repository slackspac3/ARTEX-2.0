export const teams = { red: "Red Team", soc: "SOC", control: "Control Team" };
export const kinds = {
  observation: "Observation",
  alert: "Alert Created",
  ack: "Acknowledged",
  notice: "Duty Lead Notified",
  closure: "Alert Closed",
};
export const outcomes = { unverified: "Unverified", met: "Met", partial: "Partially Met", unmet: "Not Met" };
export const stages = { draft: "Draft", submitted: "Awaiting Peer Review", returned: "Returned", approved: "Approved" };
export const reasons = {
  evidence: "Missing Evidence",
  wording: "Unsupported Wording",
  sensitive: "Sensitive Content",
  timing: "Inconsistent Timeline",
};
export type Entry = {
  id: number;
  time: string;
  team: keyof typeof teams;
  kind: keyof typeof kinds;
  source: string;
  summary: string;
};
export type Finding = {
  title: string;
  statement: string;
  impact: string;
  limits: string;
  owner: string;
  due: string;
  retest: string;
  evidence: number[];
};
export type Review = Finding & { draft: string; attribution: string; explanation: string };
export type Brief = {
  name: string;
  objective: string;
  scope: string;
  outcome: keyof typeof outcomes;
  acknowledge: number;
  notify: number;
  events: Entry[];
};
export type RecordData = Brief & {
  findings: Review[];
  authority: string;
  safety: string;
  handover: string;
  assigned: string;
};
export type Released = Brief & { findings: Finding[]; revision: number; approved: string };
export type Header = { id: string; name: string; stage: keyof typeof stages; revision: number; updated: string };
export type FileView = Header & {
  data: RecordData;
  isEditor: boolean;
  contributed: boolean;
  accepted: boolean;
  reason: keyof typeof reasons | "";
};
export type Change = "save" | "accept" | "submit" | "approve" | "return" | "reopen" | "export";
export function empty(): RecordData {
  return {
    name: "",
    objective: "",
    scope: "",
    authority: "",
    safety: "",
    handover: "",
    assigned: "",
    outcome: "unverified",
    acknowledge: 10,
    notify: 15,
    events: [],
    findings: [],
  };
}
export function finding(): Review {
  return {
    title: "",
    statement: "",
    impact: "",
    limits: "",
    owner: "",
    due: "",
    retest: "",
    evidence: [],
    draft: "",
    attribution: "",
    explanation: "",
  };
}
export function example(): RecordData {
  const at = (time: string) => "2026-10-14T" + time;
  return {
    ...empty(),
    name: "Project Kestrel",
    objective: "Can one person release a simulated payment?",
    scope: "Tabletop exercise using synthetic records only. Live controls and funds were outside the exercise.",
    authority: "Exercise director · EX-04 · Approved tabletop",
    safety: "No pauses recorded. The exercise director closed the session.",
    assigned: "SOC observer",
    handover: "Confirm whether an alert closure record is available.",
    outcome: "met",
    events: [
      {
        id: 1,
        time: at("08:45"),
        team: "control",
        kind: "observation",
        source: "Signed Exercise Brief",
        summary: "The exercise required two distinct approvals for release.",
      },
      {
        id: 2,
        time: at("09:00"),
        team: "red",
        kind: "observation",
        source: "Simulated Payment Released",
        summary: "The exercise record showed a release with one approval.",
      },
      {
        id: 3,
        time: at("09:02"),
        team: "soc",
        kind: "alert",
        source: "Exercise Alert Created",
        summary: "The SOC recorded an alert for the exercise.",
      },
      {
        id: 4,
        time: at("09:08"),
        team: "soc",
        kind: "ack",
        source: "Analyst Acknowledgment",
        summary: "The analyst acknowledged the alert.",
      },
      {
        id: 5,
        time: at("09:21"),
        team: "soc",
        kind: "notice",
        source: "Duty Lead Notified",
        summary: "The duty lead received the notification.",
      },
      {
        id: 6,
        time: at("09:35"),
        team: "control",
        kind: "observation",
        source: "Exercise Ended",
        summary: "The controller closed the exercise. Alert closure remains unverified.",
      },
    ],
    findings: [
      {
        title: "Payment Released With One Approval",
        statement: "The simulated payment was marked as released with one of two required approvals.",
        impact: "An equivalent gap in production could permit a payment without independent review.",
        limits: "The exercise used synthetic records. No money moved.",
        owner: "Payments Control Owner",
        due: "2026-10-28",
        retest: "Repeat the tabletop. A payment with one approval should stay on hold.",
        evidence: [1, 2],
        draft: "A single employee transferred real funds without any approval.",
        attribution: "Example draft · Simulated model",
        explanation:
          "E-02 shows one approval. E-01 limits the claim to the exercise. The evidence cannot establish a real transfer.",
      },
    ],
  };
}
export const ref = (id: number) => "E-" + String(id).padStart(2, "0");
export const sorted = (events: Entry[]) => [...events].sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id);
export function duration(d: Brief, kind: "ack" | "notice" | "closure") {
  const start = d.events.find((e) => e.kind === "alert");
  const end = d.events.find((e) => e.kind === kind);
  const target = { ack: d.acknowledge, notice: d.notify, closure: null }[kind];
  const minutes = start && end ? (Date.parse(end.time + "Z") - Date.parse(start.time + "Z")) / 60000 : null;
  const valid = minutes !== null && Number.isFinite(minutes) && minutes >= 0;
  let status = "Unverified";
  if (valid) {
    status = "Recorded";
    if (target !== null) status = minutes > target ? "Late" : "Within Target";
  }
  return {
    start,
    end,
    target,
    minutes: valid ? minutes : null,
    status,
  };
}
export function gaps(d: RecordData, final: boolean) {
  const problems: string[] = [];
  if (!d.name.trim()) problems.push("Name the engagement.");
  if ([d.acknowledge, d.notify].some((t) => !Number.isInteger(t) || t < 1 || t > 1440))
    problems.push("Set both response targets between 1 and 1,440 minutes.");
  const seen = new Set<string>();
  const alert = d.events.find((e) => e.kind === "alert");
  for (const e of d.events) {
    if (!e.time || !Number.isFinite(Date.parse(e.time + "Z")) || Date.parse(e.time + "Z") > Date.now())
      problems.push(ref(e.id) + " needs a time in the past.");
    if (e.kind !== "observation") {
      if (seen.has(e.kind)) problems.push("Keep one " + kinds[e.kind] + " event per engagement.");
      if (alert && e.time < alert.time) problems.push(ref(e.id) + " precedes alert creation.");
      seen.add(e.kind);
    }
    if (final && (!e.source.trim() || !e.summary.trim()))
      problems.push("Complete the source and observation for " + ref(e.id) + ".");
  }
  if (final) {
    if ([d.authority, d.scope, d.safety, d.objective].some((v) => !v.trim()))
      problems.push("Complete the objective, scope, authorization and safety record.");
    if (Boolean(d.handover.trim()) !== Boolean(d.assigned.trim()))
      problems.push("Pair the handover note with its destination role.");
    if (!d.findings.length) problems.push("Add a finding with supporting evidence.");
    d.findings.forEach((f, i) => {
      if ([f.title, f.statement, f.impact, f.limits, f.owner, f.due, f.retest].some((v) => !v.trim()))
        problems.push("Complete the client fields in finding " + (i + 1) + ".");
      if (!f.evidence.length || f.evidence.some((id) => !d.events.some((e) => e.id === id)))
        problems.push("Link evidence to finding " + (i + 1) + ".");
      const ai = [f.draft, f.attribution, f.explanation].map((v) => v.trim());
      if (ai.some(Boolean) && !ai.every(Boolean))
        problems.push("Provide the draft, attribution and explanation for finding " + (i + 1) + ".");
    });
  }
  return problems;
}
export function withoutEvent(d: RecordData, id: number): RecordData {
  return {
    ...d,
    events: d.events.filter((e) => e.id !== id),
    findings: d.findings.map((f) => ({ ...f, evidence: f.evidence.filter((n) => n !== id) })),
  };
}
