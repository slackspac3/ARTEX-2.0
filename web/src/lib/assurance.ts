import { PRODUCT_NAME } from "@/config/brand";
import { ApiError, apiFetch } from "@/lib/api-fetch";

export const stages = {
  pending: "Awaiting Review",
  recommended: "Recommended",
  approved: "Approved",
  returned: "Returned",
  changed: "Changed",
} as const;
export type Stage = keyof typeof stages;
export const reasons = {
  supported: "Evidence supports the conclusion.",
  independent: "An independent reviewer confirmed support.",
  insufficient: "Supporting evidence is incomplete.",
  conflict: "The sources disagree.",
  sensitive: "Sensitive information needs review.",
} as const;
export type Access = {
  managed: boolean;
  authenticated: boolean;
  setupRequired?: boolean;
  username?: string;
  accountId?: string;
  workspace: string;
  role: "Reviewer" | "Publisher" | "Executive" | "Auditor" | "Administrator" | "Local";
  expires?: string;
  reviewDays?: number;
  auditDays?: number;
};
export type ReviewItem = {
  id: string;
  severity: string;
  stage: Stage;
  verified: boolean;
  active: boolean;
  evidence: boolean;
  rationale: boolean;
  contrary: boolean;
  links: number;
  revision: string;
  report: "current" | "outdated" | "missing";
  previous: string;
  recorded?: string;
  reason?: keyof typeof reasons;
  sameSigner: boolean;
  eligible: boolean;
};
export type Snapshot = {
  asOf: string;
  workspace: string;
  counts: Record<Stage | "total" | "outdated" | "unlinked", number>;
  items?: ReviewItem[];
  next?: string;
};
export type Audit = {
  id: string;
  at: string;
  role: string;
  actor: string;
  finding: string;
  action: string;
  outcome: string;
  requestId?: string;
  httpStatus?: number;
};

export function explain(item: ReviewItem) {
  const checks = [
    { label: "Linked Records", pass: item.links > 0, value: String(item.links) },
    { label: "Evidence Statement", pass: item.evidence, value: item.evidence ? "Present" : "Missing" },
    {
      label: "Report Version",
      pass: item.report === "current",
      value: { current: "Current", outdated: "Outdated", missing: "Missing" }[item.report],
    },
    { label: "Automated Check", pass: item.verified, value: item.verified ? "Verified" : "Unverified" },
    { label: "Confidence Rationale", pass: item.rationale, value: item.rationale ? "Present" : "Missing" },
    { label: "Counterevidence", pass: !item.contrary, value: item.contrary ? "Needs Review" : "None Recorded" },
    { label: "Disposition", pass: item.active, value: item.active ? "Active" : "Closed or Excluded" },
  ];
  return checks;
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(`/assurance/${path}`, { ...init, cache: "no-store" });
  if (!res.ok) {
    const error = new ApiError("Review request failed.", res.status);
    if (path === "engagements" && res.status === 400)
      Object.assign(error, { validation: await res.json().catch(() => null) });
    throw error;
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

// Reconstruct the export from allowlisted aggregate fields, even if a
// future summary response adds sensitive detail.
export function executiveReport(snapshot: Snapshot) {
  const { workspace, asOf, counts: c } = snapshot;
  const counts = {
    total: c.total,
    approved: c.approved,
    recommended: c.recommended,
    returned: c.returned,
    changed: c.changed,
    pending: c.pending,
    unlinked: c.unlinked,
    outdated: c.outdated,
  };
  if (
    !/^[a-z][a-z0-9-]{1,39}$/.test(workspace) ||
    !Object.values(counts).every((n) => Number.isSafeInteger(n) && n >= 0) ||
    c.total !== c.approved + c.recommended + c.returned + c.changed + c.pending ||
    c.unlinked > c.total ||
    c.outdated > c.total
  ) {
    throw new Error("Invalid summary.");
  }
  return {
    title: `${PRODUCT_NAME} Executive Review Summary`,
    workspace,
    asOf: new Date(asOf).toISOString(),
    counts,
    scope:
      "All current findings in this workspace. The five review stages are mutually exclusive. Unlinked and outdated counts can overlap.",
    interpretation:
      "Approved means two people signed off on the current record. A changed record needs fresh review. An expired decision stops counting. Approval does not establish accuracy or remediation.",
  };
}
