export interface SmartGroupsIssue {
  id: string;
  identifier?: string | null;
  title: string;
  status: string;
  priority?: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface SmartGroupsApproval {
  id: string;
  status: string;
}

export interface SmartGroupsInputs {
  issues: SmartGroupsIssue[];
  approvals: SmartGroupsApproval[];
  now: Date;
}

export type SmartGroupKey = "blocked" | "in_review" | "approvals" | "stale";

export interface SmartGroup {
  key: SmartGroupKey;
  label: string;
  count: number;
  filter: { status?: string; staleDays?: number; needsApproval?: boolean };
}

const STALE_MS = 14 * 24 * 60 * 60 * 1000;

export function deriveSmartGroups(inputs: SmartGroupsInputs): SmartGroup[] {
  const out: SmartGroup[] = [];
  const { issues, approvals, now } = inputs;

  const blocked = issues.filter((i) => i.status === "blocked").length;
  if (blocked > 0) {
    out.push({ key: "blocked", label: `${blocked} blocked, awaiting you`, count: blocked, filter: { status: "blocked" } });
  }

  const inReview = issues.filter((i) => i.status === "in_review").length;
  if (inReview > 0) {
    out.push({ key: "in_review", label: `${inReview} in review`, count: inReview, filter: { status: "in_review" } });
  }

  const pending = approvals.filter((a) =>
    ["pending", "pending_approval", "revision_requested"].includes(a.status),
  ).length;
  if (pending > 0) {
    out.push({ key: "approvals", label: `${pending} approval${pending === 1 ? "" : "s"} pending`, count: pending, filter: { needsApproval: true } });
  }

  const stale = issues.filter(
    (i) =>
      i.status !== "done" && i.status !== "cancelled" &&
      now.getTime() - new Date(i.updatedAt).getTime() > STALE_MS,
  ).length;
  if (stale > 0) {
    out.push({ key: "stale", label: `${stale} stale > 14 days`, count: stale, filter: { staleDays: 14 } });
  }

  return out;
}
