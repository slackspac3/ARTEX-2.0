import type { Access } from "@/lib/assurance";

export const profiles = {
  infra: "Infrastructure",
  cloud: "Cloud",
  identity: "Identity",
  ot: "OT",
  facilities: "Facilities",
  app: "Application",
};
export const bases = { observed: "Observed", simulated: "Simulated", review: "Document Review" };
export const results = {
  met: "Met",
  gap: "Gap",
  unverified: "Unverified",
  pending: "Not Assessed",
  excluded: "Excluded",
};
export const layers = [
  "Physical",
  "Data Link",
  "Network",
  "Transport",
  "Session",
  "Presentation",
  "Application",
] as const;
export const impacts = {
  unknown: "Unverified",
  excluded: "Out of Scope",
  unaffected: "No Impact Confirmed",
  affected: "Impact Confirmed",
};
export const comparisons = { same: "Comparable", narrower: "Narrower", broader: "Broader", unknown: "Unknown" };
export const retests = { pending: "Pending Validation", open: "Still Open", closed: "Verified Closed" };
export type ResponseTrack = { id: number; name: string; acknowledge: number; notify: number };
export type Objective = {
  id: number;
  service: string;
  owner: string;
  objective: string;
  profile: keyof typeof profiles;
  basis: keyof typeof bases;
  outcome: keyof typeof results;
  layers: number[];
  reason: string;
  evidence: number[];
};
export type Operations = {
  process: string;
  owner: string;
  authority: string;
  zone: string;
  continuity: keyof typeof impacts;
  safety: keyof typeof impacts;
  confirmation: string;
};
export type Followup = {
  baseline: string;
  scope: keyof typeof comparisons;
  status: keyof typeof retests;
  evidence: number[];
  decision: string;
};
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
  response?: number;
  uncertainty?: number;
  publish?: boolean;
  note?: string;
  corroboration?: string;
  custodian?: string;
  id: number;
  time: string;
  team: keyof typeof teams;
  kind: keyof typeof kinds;
  source: string;
  summary: string;
};
export type Finding = {
  objectiveId?: number;
  followup?: Followup;
  title: string;
  statement: string;
  impact: string;
  limits: string;
  owner: string;
  due: string;
  retest: string;
  evidence: number[];
};
export type Review = Finding & {
  contrary?: number[];
  disposition?: "pending" | "accepted" | "revised" | "rejected";
  draft: string;
  attribution: string;
  explanation: string;
};
export type Brief = {
  version?: number;
  responses?: ResponseTrack[];
  objectives?: Objective[];
  operations?: Omit<Operations, "authority">;
  name: string;
  objective: string;
  scope: string;
  outcome: keyof typeof outcomes;
  acknowledge: number;
  notify: number;
  events: Entry[];
};
export type RecordData = Brief & {
  operations?: Operations;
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
  sharedAdministrator?: boolean | null;
};
export type Approval = {
  revision: number;
  approved: string;
  reviewer: string;
  publisher: string;
  sha256: string;
  sharedAdministrator: boolean | null;
};

export function oversight(shared?: boolean | null) {
  if (shared === true)
    return "Retained records show that an administrator managed both accounts. Verify who controlled each account before relying on this approval.";
  if (shared === false)
    return "No shared administrator appears in the retained records. Separate accounts alone cannot establish independent review.";
  return "Account history is incomplete. Confirm who controlled each account independently.";
}

export function sameAccount(original: Access, current: Access, now: number) {
  return (
    original.managed &&
    original.authenticated &&
    current.managed &&
    current.authenticated &&
    !!original.accountId &&
    original.accountId === current.accountId &&
    !!original.username &&
    original.username === current.username &&
    !!original.workspace &&
    original.workspace === current.workspace &&
    original.role === current.role &&
    now < Date.parse(current.expires ?? "")
  );
}

export const warningWindow = 5 * 60_000;
export const recoveryWindow = 5 * 60_000;

// Delayed browser timers cannot extend the time left to recover a draft.
export function recoveryDeadline(expires: number, now: number) {
  return Math.min(expires, now) + recoveryWindow;
}

export function reportProblem(error: unknown) {
  if (error instanceof Error && "validation" in error) {
    const details = error.validation;
    if (
      details &&
      typeof details === "object" &&
      "error" in details &&
      (details.error === "invalid_report_text" || details.error === "invalid_report") &&
      "message" in details &&
      typeof details.message === "string" &&
      details.message.trim() &&
      details.message.length <= 500
    )
      return details.message;
  }
  return "Check the fields, lengths, response times and citations before trying again.";
}

export type Change = "save" | "accept" | "submit" | "approve" | "return" | "reopen" | "export";
export function empty(): RecordData {
  return {
    version: 2,
    objectives: [],
    responses: [],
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
  const at = (time: string) => "2025-10-14T" + time;
  return {
    ...empty(),
    name: "Project Kestrel",
    responses: [{ id: 1, name: "Payments", acknowledge: 10, notify: 15 }],
    objectives: [
      {
        id: 1,
        service: "Payments",
        profile: "app",
        owner: "Payments Control Owner",
        objective: "Check that two approvals are required for release.",
        layers: [7],
        basis: "simulated",
        outcome: "gap",
        reason: "One approval was recorded.",
        evidence: [1, 2],
      },
    ],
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
        response: 1,
        publish: true,
        time: at("08:45"),
        team: "control",
        kind: "observation",
        source: "Signed Exercise Brief",
        summary: "The exercise required two distinct approvals for release.",
      },
      {
        id: 2,
        response: 1,
        publish: true,
        time: at("09:00"),
        team: "red",
        kind: "observation",
        source: "Simulated Payment Released",
        summary: "The exercise record showed a release with one approval.",
      },
      {
        id: 3,
        response: 1,
        publish: true,
        time: at("09:02"),
        team: "soc",
        kind: "alert",
        source: "Exercise Alert Created",
        summary: "The SOC recorded an alert for the exercise.",
      },
      {
        id: 4,
        response: 1,
        publish: true,
        time: at("09:08"),
        team: "soc",
        kind: "ack",
        source: "Analyst Acknowledgment",
        summary: "The analyst acknowledged the alert.",
      },
      {
        id: 5,
        response: 1,
        publish: true,
        time: at("09:21"),
        team: "soc",
        kind: "notice",
        source: "Duty Lead Notified",
        summary: "The duty lead received the notification.",
      },
      {
        id: 6,
        response: 1,
        publish: true,
        time: at("09:35"),
        team: "control",
        kind: "observation",
        source: "Exercise Ended",
        summary: "The controller closed the exercise. Alert closure remains unverified.",
      },
    ],
    findings: [
      {
        objectiveId: 1,
        disposition: "revised",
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
export function upgrade(d: RecordData): RecordData {
  if (d.version === 2) return d;
  const hasTrack = d.events.some((e) => e.kind !== "observation");
  return {
    ...d,
    version: 2,
    objectives: [],
    responses: hasTrack ? [{ id: 1, name: "Original Response", acknowledge: d.acknowledge, notify: d.notify }] : [],
    events: d.events.map((e) => ({ ...e, publish: false, response: e.kind === "observation" ? 0 : 1 })),
  };
}

export function infrastructureExample(): RecordData {
  const event = (
    id: number,
    time: string,
    team: Entry["team"],
    kind: Entry["kind"],
    response: number,
    source: string,
    summary: string,
    uncertainty = 0,
  ): Entry => ({
    id,
    time: "2025-11-18T" + time,
    team,
    kind,
    response,
    source,
    summary,
    uncertainty,
    publish: true,
    custodian: teams[team] + " reviewer",
  });
  return {
    ...empty(),
    name: "Harbor Relay",
    objective: "Did both duty teams acknowledge the exercise within ten minutes?",
    scope: "Fictional communications exercise. No production equipment, people or sites were affected.",
    authority: "Controller approval HR-12",
    safety: "Tabletop only. Stop on any unexpected live event.",
    assigned: "Operations liaison",
    handover: "Obtain a confirmed acknowledgment time for the facilities team.",
    outcome: "partial",
    responses: [
      { id: 1, name: "Cloud Service", acknowledge: 10, notify: 15 },
      { id: 2, name: "Facilities", acknowledge: 10, notify: 15 },
    ],
    events: [
      event(
        1,
        "08:45",
        "control",
        "observation",
        0,
        "Controller Brief",
        "The exercise covers a cloud service and a simulated loss of a facilities communications link.",
      ),
      event(2, "09:00", "soc", "alert", 1, "Service Desk", "The cloud alert was created."),
      event(3, "09:03", "control", "alert", 2, "Facilities Desk", "The facilities alert was logged.", 2),
      event(
        4,
        "09:05",
        "red",
        "observation",
        2,
        "Observer Record",
        "The duty message was submitted. Delivery was not yet confirmed.",
      ),
      event(5, "09:08", "soc", "ack", 1, "Cloud Receipt", "The SOC accepted the cloud incident."),
      event(6, "09:10", "soc", "notice", 1, "Cloud Duty Lead", "The lead confirmed notification."),
      event(
        7,
        "09:15",
        "control",
        "notice",
        2,
        "Facilities Notice",
        "The lead received a notification. This does not establish acceptance of responsibility.",
      ),
      {
        ...event(
          8,
          "09:15",
          "red",
          "ack",
          2,
          "Provisional Receipt",
          "A second clock suggests a possible acknowledgment.",
          2,
        ),
        publish: false,
        note: "Conflicting times. Obtain the original receipt.",
        corroboration: "The controller only confirmed notification.",
      },
      event(
        9,
        "09:25",
        "control",
        "observation",
        0,
        "Operations Summary",
        "The exercise did not assess real plant availability or safety.",
      ),
    ],
    objectives: [
      {
        id: 1,
        service: "Cloud Service",
        owner: "Cloud Duty Lead",
        objective: "Acknowledge the service alert within ten minutes.",
        profile: "cloud",
        basis: "simulated",
        outcome: "met",
        layers: [5, 6, 7],
        evidence: [2, 5],
        reason: "Acknowledged in eight minutes.",
      },
      {
        id: 2,
        service: "Facilities Link",
        owner: "Facilities Lead",
        objective: "Confirm receipt and acceptance by the duty role.",
        profile: "ot",
        basis: "simulated",
        outcome: "unverified",
        layers: [1, 2],
        evidence: [3, 7],
        reason: "The notification alone does not prove acknowledgment.",
      },
      {
        id: 3,
        service: "Network Delivery",
        owner: "Network Services",
        objective: "Review end-to-end service availability.",
        profile: "infra",
        basis: "review",
        outcome: "excluded",
        layers: [3, 4],
        evidence: [1],
        reason: "Service performance was outside the exercise.",
      },
    ],
    operations: {
      process: "Facilities communications",
      owner: "Operations Lead",
      authority: "Exercise Controller",
      zone: "Training Site",
      continuity: "unknown",
      safety: "excluded",
      confirmation: "",
    },
    findings: [
      {
        ...finding(),
        title: "Facilities Acknowledgment Remains Unverified",
        objectiveId: 2,
        statement: "Facilities received a notification. An acknowledgment within ten minutes could not be verified.",
        impact: "Responsibility for the handover may be unclear.",
        limits: "This was a tabletop. Neither process impact nor physical damage was established.",
        owner: "Facilities Lead",
        due: "2026-01-12",
        retest: "Provide a timed receipt showing acceptance by the duty role within ten minutes.",
        evidence: [3, 7, 9],
        contrary: [8],
        draft: "The plant was offline for twelve minutes.",
        attribution: "Fictional assistant draft",
        disposition: "revised",
        explanation:
          "The notification does not establish an outage. The provisional receipt conflicts with the controller record.",
        followup: {
          baseline: "HR-04 revision 2. Both shifts must record acceptance within ten minutes.",
          scope: "narrower",
          status: "pending",
          decision: "This review covered a single shift. A comparable follow-up remains outstanding.",
          evidence: [7],
        },
      },
    ],
  };
}
export function trackTimes(d: Brief): ResponseTrack[] {
  return d.version === 2
    ? (d.responses ?? [])
    : [{ id: 0, name: "Response", acknowledge: d.acknowledge, notify: d.notify }];
}
export function duration(d: Brief, kind: "ack" | "notice" | "closure", response?: number) {
  const tracks = trackTimes(d);
  const id = response ?? (tracks.length === 1 ? tracks[0].id : undefined);
  const track = tracks.find((t) => t.id === id);
  const one = (type: Entry["kind"]) => {
    const rows = d.events.filter((e) => track && e.kind === type && (e.response ?? 0) === id);
    return rows.length === 1 ? rows[0] : undefined;
  };
  const start = one("alert"),
    end = one(kind);
  const target = track && kind !== "closure" ? (kind === "ack" ? track.acknowledge : track.notify) : null;
  const diff = start && end ? (Date.parse(end.time + "Z") - Date.parse(start.time + "Z")) / 60000 : NaN;
  const minutes = Number.isFinite(diff) && diff >= 0 ? diff : null;
  const jitter = (start?.uncertainty ?? 0) + (end?.uncertainty ?? 0);
  const lower = minutes === null ? null : minutes - jitter,
    upper = minutes === null ? null : minutes + jitter;
  let status = "Unverified";
  if (lower !== null && upper !== null && lower >= 0) {
    if (target === null) status = "Recorded";
    else if (upper <= target) status = "Within Target";
    else if (lower > target) status = "Late";
  }
  return { start, end, target, minutes, status, lower, upper };
}
export function coverage(d: Brief) {
  const all = d.objectives ?? [];
  const included = all.filter((o) => o.outcome !== "excluded");
  return {
    total: included.length,
    excluded: all.length - included.length,
    conclusive: included.filter((o) => ["gap", "met"].includes(o.outcome)).length,
    gaps: included.filter((o) => o.outcome === "gap").length,
  };
}
export function industrial(o: Objective) {
  return o.profile === "ot" || o.profile === "facilities";
}
export function confirmed(v: keyof typeof impacts) {
  return v === "affected" || v === "unaffected";
}
export function isPublic(d: Brief, e: Entry) {
  return d.version !== 2 || e.publish === true;
}
// Losing a required reference invalidates an earlier closure, even in a draft preview.
export function revisitClosures(d: RecordData): RecordData {
  const publicIds = new Set(d.events.filter((e) => isPublic(d, e)).map((e) => e.id));
  return {
    ...d,
    findings: d.findings.map((f) => {
      const r = f.followup;
      if (
        r?.status !== "closed" ||
        (r.scope === "same" && r.evidence.some((id) => publicIds.has(id) && !f.evidence.includes(id)))
      )
        return f;
      return { ...f, followup: { ...r, status: "pending" as const } };
    }),
  };
}
export function project(d: RecordData): Brief & { findings: Finding[] } {
  const events = d.events
    .filter((e) => isPublic(d, e))
    .map(({ id, time, team, kind, source, summary, response, uncertainty }) => ({
      id,
      time,
      team,
      kind,
      source,
      summary,
      ...(response ? { response } : {}),
      ...(uncertainty ? { uncertainty } : {}),
    }));
  const visible = new Set(events.map((e) => e.id));
  const keep = (ids: number[]) => ids.filter((id) => visible.has(id));
  const { name, objective, scope, outcome, acknowledge, notify } = d;
  const op = d.operations;
  const findings = revisitClosures(d).findings.map(
    ({ title, statement, impact, limits, owner, due, retest, evidence, objectiveId, followup }) => ({
      title,
      statement,
      impact,
      limits,
      owner,
      due,
      retest,
      evidence: keep(evidence),
      ...(objectiveId ? { objectiveId } : {}),
      ...(followup
        ? {
            followup: {
              baseline: followup.baseline,
              scope: followup.scope,
              status: followup.status,
              decision: followup.decision,
              evidence: keep(followup.evidence),
            },
          }
        : {}),
    }),
  );
  return {
    name,
    objective,
    scope,
    outcome,
    acknowledge,
    notify,
    events,
    findings,
    ...(d.version === 2
      ? {
          version: 2,
          responses: trackTimes(d)
            .filter((t) => events.some((e) => e.response === t.id))
            .map(({ id, name, acknowledge, notify }) => ({ id, name, acknowledge, notify })),
          objectives: (d.objectives ?? []).map(
            ({ id, service, objective, profile, basis, outcome, layers, reason, owner, evidence }) => ({
              id,
              service,
              objective,
              profile,
              basis,
              outcome,
              layers,
              reason,
              owner,
              evidence: keep(evidence),
            }),
          ),
          ...(op
            ? {
                operations: {
                  process: op.process,
                  owner: op.owner,
                  zone: op.zone,
                  continuity: op.continuity,
                  safety: op.safety,
                  confirmation: op.confirmation,
                },
              }
            : {}),
        }
      : {}),
  };
}

const targetInvalid = (n: number) => !Number.isInteger(n) || n < 1 || n > 1440;
const blank = (...v: string[]) => v.some((s) => !s.trim());
export function gaps(d: RecordData, final: boolean) {
  const problems: string[] = [];
  const v2 = d.version === 2;
  const objectives = d.objectives ?? [];
  const responses = trackTimes(d);
  const valid = new Set(d.events.map((e) => e.id));
  const visible = new Set(d.events.filter((e) => isPublic(d, e)).map((e) => e.id));
  const badRefs = (ids: number[]) => new Set(ids).size !== ids.length || ids.some((id) => !valid.has(id));
  const badIDs = (rows: { id: number }[], max = 9999999) =>
    rows.some((t) => !Number.isInteger(t.id) || t.id < 1 || t.id > max) ||
    new Set(rows.map((t) => t.id)).size !== rows.length;
  if (!d.name.trim()) problems.push("Name the engagement.");
  if ([d.acknowledge, d.notify].some(targetInvalid))
    problems.push("Set both response targets between 1 and 1,440 minutes.");
  if (badIDs(d.events, 999999) || d.events.length > 100 || d.findings.length > 30)
    problems.push("Use at most 100 unique events and 30 findings.");
  if (v2) {
    if (badIDs(responses) || responses.length > 30 || badIDs(objectives) || objectives.length > 30)
      problems.push("Use at most 30 distinct responses and 30 distinct objectives.");
    for (const t of responses) {
      if (targetInvalid(t.acknowledge) || targetInvalid(t.notify))
        problems.push("Set response targets between 1 and 1,440 minutes.");
      if (final && !t.name.trim()) problems.push("Name each response.");
    }
    if (final && !objectives.length) problems.push("Add a service objective in Engagement Brief.");
    for (const [i, o] of objectives.entries()) {
      const label = "Objective " + (i + 1);
      if (
        new Set(o.layers).size !== o.layers.length ||
        o.layers.some((n) => !Number.isInteger(n) || n < 1 || n > 7) ||
        badRefs(o.evidence)
      )
        problems.push(label + " has invalid layer or evidence references.");
      if (final) {
        if (blank(o.service, o.owner, o.objective) || !o.layers.length)
          problems.push(label + " needs a service, owner, objective and at least one OSI layer.");
        if (["unverified", "excluded"].includes(o.outcome) && !o.reason.trim())
          problems.push(label + " needs a reason for its status.");
        if (["met", "gap"].includes(o.outcome) && !o.evidence.some((id) => visible.has(id)))
          problems.push(label + " needs evidence approved for publication.");
      }
    }
    const sites = objectives.filter(industrial);
    const op = d.operations;
    if (op && !sites.length) problems.push("Link the operational review to an OT or facilities objective.");
    if (final && sites.length) {
      if (!op || blank(op.process, op.owner, op.authority))
        problems.push("Record the process, operations owner and stop authority in OT Exercise Review.");
      if (
        op &&
        [op.safety, op.continuity].some(confirmed) &&
        (!op.confirmation.trim() || sites.some((o) => o.basis !== "observed"))
      )
        problems.push("Confirmed operational impact requires observed OT evidence and an owner approval reference.");
    }
  }
  const seen = new Set<string>();
  for (const e of d.events) {
    const stamp = Date.parse(e.time + "Z");
    if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 16) !== e.time || stamp > Date.now())
      problems.push(ref(e.id) + " needs a time in the past.");
    if (!Number.isInteger(e.uncertainty ?? 0) || (e.uncertainty ?? 0) < 0 || (e.uncertainty ?? 0) > 1440)
      problems.push(ref(e.id) + " needs a clock uncertainty between 0 and 1,440 minutes.");
    const id = e.response ?? 0;
    if (v2 && (id || e.kind !== "observation") && !responses.some((t) => t.id === id))
      problems.push("Assign " + ref(e.id) + " to a response.");
    if (e.kind !== "observation") {
      const key = id + "-" + e.kind;
      if (seen.has(key)) problems.push("Keep one " + kinds[e.kind] + " event per response.");
      seen.add(key);
      const alert = d.events.find((a) => a.kind === "alert" && (a.response ?? 0) === id);
      if (alert && e.time < alert.time) problems.push(ref(e.id) + " precedes alert creation.");
    }
    if (final && blank(e.source, e.summary))
      problems.push("Complete the source and observation for " + ref(e.id) + ".");
  }
  if (final) {
    if (blank(d.authority, d.scope, d.safety, d.objective))
      problems.push("Complete the objective, scope, authorization and safety record.");
    if (Boolean(d.handover.trim()) !== Boolean(d.assigned.trim()))
      problems.push("Pair the handover note with its destination role.");
    if (!d.findings.length) problems.push("Add a finding with supporting evidence.");
  }
  d.findings.forEach((f, i) => {
    const num = i + 1;
    if (
      badRefs(f.evidence) ||
      badRefs(f.contrary ?? []) ||
      f.contrary?.some((id) => f.evidence.includes(id)) ||
      badRefs(f.followup?.evidence ?? [])
    )
      problems.push("Use distinct, valid supporting and contrary references in finding " + num + ".");
    if (v2 && (final || f.objectiveId) && !objectives.some((o) => o.id === f.objectiveId))
      problems.push("Choose a service objective for finding " + num + ".");
    if (!final) return;
    if (blank(f.title, f.statement, f.impact, f.limits, f.owner, f.due, f.retest))
      problems.push("Complete the client fields in finding " + num + ".");
    if (!f.evidence.some((id) => visible.has(id)))
      problems.push("Link evidence approved for publication to finding " + num + ".");
    const ai = [f.draft, f.attribution, f.explanation].map((v) => v.trim());
    if (ai.some(Boolean) && (!ai.every(Boolean) || (v2 && (!f.disposition || f.disposition === "pending"))))
      problems.push("Provide the draft, attribution, explanation and review decision for finding " + num + ".");
    const r = f.followup;
    if (r && blank(r.baseline, r.decision)) problems.push("Document the baseline and decision for retest " + num + ".");
    if (
      r?.status === "closed" &&
      (r.scope !== "same" || !r.evidence.some((id) => visible.has(id) && !f.evidence.includes(id)))
    )
      problems.push("Verified closure requires comparable scope and fresh public evidence for finding " + num + ".");
  });
  return problems;
}
export function withoutEvent(d: RecordData, id: number): RecordData {
  const drop = (ids: number[]) => ids.filter((n) => n !== id);
  return {
    ...d,
    events: d.events.filter((e) => e.id !== id),
    objectives: d.objectives?.map((o) => ({ ...o, evidence: drop(o.evidence) })),
    findings: d.findings.map((f) => ({
      ...f,
      evidence: drop(f.evidence),
      contrary: f.contrary && drop(f.contrary),
      followup: f.followup && { ...f.followup, evidence: drop(f.followup.evidence) },
    })),
  };
}
export type Explanation = { skill: string; state: "check" | "ok" | "unknown"; reason: string; ids: number[] };
const layerLimits = [
  "Link loss alone cannot establish physical damage.",
  "Local connectivity cannot establish end-to-end availability.",
  "A boundary design does not establish actual enforcement.",
  "Delivery does not establish application acceptance.",
  "A session record alone cannot identify the person in control.",
  "Check time conventions, units and how each party interpreted the record.",
  "A transaction establishes the outcome of that instance only.",
];

export function checks(d: RecordData, f: Review): Explanation[] {
  const output: Explanation[] = [];
  const add = (skill: string, state: Explanation["state"], reason: string, ids: number[] = []) =>
    output.push({ skill, state, reason, ids: [...new Set(ids)] });
  const o = d.objectives?.find((x) => x.id === f.objectiveId);
  const rows = d.events.filter((e) => f.evidence.includes(e.id));
  const cited = rows.map((e) => e.id);
  const offScope = o?.outcome === "excluded" || o?.outcome === "pending";
  // Language cues invite review. They do not classify intent or verify a claim.
  const wording = [f.draft, f.statement].join(" ");
  const realImpact = wording.match(
    /\b(?:real funds|production outage|physical damage|plant was offline|unsafe state|production stopped|actual loss)\b/i,
  )?.[0];
  const scopeCue =
    realImpact && o?.basis !== "observed" ? " Check “" + realImpact + "” against the exercise basis." : "";
  const guidance = o?.layers.map((n) => layerLimits[n - 1]).join(" ") ?? "";
  const scope = o
    ? o.service +
      " · " +
      profiles[o.profile] +
      " · " +
      bases[o.basis] +
      " · " +
      o.layers.map((n) => "L" + n + " " + layers[n - 1]).join(", ")
    : "";
  add(
    "Scope Reviewer",
    !o ? "unknown" : offScope || o.basis !== "observed" ? "check" : "ok",
    !o
      ? "Link an objective to check the exercise boundary."
      : scope +
          ". " +
          (offScope
            ? "This objective is excluded or has not been assessed. Limit conclusions accordingly."
            : o.basis !== "observed"
              ? "This basis cannot establish a production outcome. Compare each claim with the brief."
              : "Check the claim against the recorded scope and limits.") +
          scopeCue +
          " " +
          guidance,
    o?.evidence,
  );
  const tracks = trackTimes(d).filter((t) => rows.some((e) => (e.response ?? 0) === t.id));
  const timings = tracks.flatMap((t) =>
    (["ack", "notice"] as const).map((kind) => ({ track: t.name, kind, ...duration(d, kind, t.id) })),
  );
  add(
    "Clock Reviewer",
    !timings.length ? "unknown" : timings.some((t) => t.status !== "Within Target") ? "check" : "ok",
    timings
      .map(
        (t) =>
          t.track +
          " · " +
          kinds[t.kind] +
          ": " +
          (t.minutes === null
            ? "missing or ambiguous endpoints"
            : t.lower === t.upper
              ? t.minutes + " min"
              : t.lower + " to " + t.upper + " min") +
          " against " +
          t.target +
          " min (" +
          t.status +
          ").",
      )
      .join(" ") || "No response is linked to the cited events. Do not infer a response time.",
    timings.flatMap((t) => [t.start?.id, t.end?.id].filter((n): n is number => n !== undefined)),
  );
  const conflicts = f.contrary ?? [];
  const ai = Boolean(f.draft.trim());
  const unfinished =
    ai &&
    (!f.explanation.trim() ||
      !f.attribution.trim() ||
      (d.version === 2 && (!f.disposition || f.disposition === "pending")));
  add(
    "Evidence Reviewer",
    !rows.length ? "unknown" : conflicts.length || unfinished ? "check" : "ok",
    rows.length +
      " supporting and " +
      conflicts.length +
      " contrary records. " +
      (conflicts.length ? "Resolve the conflicting accounts before sign-off. " : "") +
      (unfinished
        ? "Complete the AI attribution, explanation and decision."
        : ai
          ? "Compare the draft with the human decision. Citations alone do not verify wording."
          : "No AI draft supplied. Check the wording against the original records."),
    [...cited, ...conflicts],
  );
  const op = d.operations;
  const risky = op && [op.safety, op.continuity].some(confirmed);
  const allowed = op && op.confirmation.trim() && d.objectives?.filter(industrial).every((q) => q.basis === "observed");
  add(
    "OT Impact Reviewer",
    !o || !industrial(o) || !op
      ? "unknown"
      : risky && !allowed
        ? "check"
        : op.safety === "unknown" || op.continuity === "unknown"
          ? "unknown"
          : "ok",
    !o || !industrial(o)
      ? "No OT or facilities objective is linked to this finding."
      : !op
        ? "Complete the operations owner review."
        : "Continuity · " +
          impacts[op.continuity] +
          ". Safety · " +
          impacts[op.safety] +
          ". " +
          (risky && !allowed
            ? "Confirmation requires observed evidence and an approval reference."
            : "An alert alone does not verify physical impact."),
    o && industrial(o) ? o.evidence : [],
  );
  const shared = rows.filter((e) => isPublic(d, e));
  const pending = shared.filter((e) => blank(e.source, e.summary));
  const contact = /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i;
  const contactRisk = [
    f.title,
    f.statement,
    f.impact,
    f.limits,
    f.owner,
    f.retest,
    ...shared.flatMap((e) => [e.source, e.summary]),
  ].some((s) => contact.test(s));
  add(
    "Publication Reviewer",
    !shared.length || pending.length || shared.length !== rows.length || contactRisk ? "check" : "ok",
    shared.length +
      " of " +
      rows.length +
      " supporting records will appear in the report. " +
      (pending.length ? "Complete each source alias and summary. " : "") +
      (contactRisk ? "A client field may contain an email address. Check whether an approved alias is needed. " : "") +
      "Check visible aliases and narrative for confidential information. Private notes and AI drafts are omitted.",
    cited,
  );
  const r = f.followup;
  const fresh =
    r?.evidence.filter((id) => !cited.includes(id) && d.events.some((e) => e.id === id && isPublic(d, e))) ?? [];
  add(
    "Retest Reviewer",
    !r ? "unknown" : r.scope !== "same" || !fresh.length || blank(r.baseline, r.decision) ? "check" : "ok",
    !r
      ? "No follow-up is recorded. A due date alone does not establish closure."
      : comparisons[r.scope] +
          " scope. " +
          fresh.length +
          " new public records. " +
          (r.scope !== "same"
            ? "Compare the original scope before closure."
            : fresh.length
              ? "Check the evidence against the original criterion and record the decision."
              : "A closure needs new evidence."),
    r?.evidence,
  );
  return output;
}
