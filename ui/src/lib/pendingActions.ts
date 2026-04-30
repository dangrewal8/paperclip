export interface PendingActionsIssue {
  id: string;
  identifier?: string | null;
  title: string;
  status: string;
  priority?: string | null;
  assigneeId?: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface PendingActionsApproval {
  id: string;
  status: string;
  /** Either user that opened the request. The current operator can act on any
   *  pending approval where they are NOT the requester. The Approval domain
   *  type has no per-reviewer assignment, so ownership is by exclusion. */
  requestedByUserId?: string | null;
  requestedByAgentId?: string | null;
}

export interface PendingActionsRun {
  id: string;
  status: string;
}

export interface PendingActionsInputs {
  issue: PendingActionsIssue;
  userId: string | null;
  approvals: PendingActionsApproval[];
  runs: PendingActionsRun[];
}

export type PendingActionKind = "approve" | "request_changes" | "resolve_blocker" | "reply_to_agent";

export interface PendingAction {
  kind: PendingActionKind;
  label: string;
  hint?: string;
  approvalId?: string;
}

const PENDING_APPROVAL_STATUSES = new Set([
  "pending",
  "pending_approval",
  "revision_requested",
]);

export function derivePendingActions(inputs: PendingActionsInputs): PendingAction[] {
  const out: PendingAction[] = [];
  const { issue, userId, approvals } = inputs;
  if (!userId) return out;

  // Any pending approval the operator did not open themselves is actionable.
  // Approvals don't track a per-reviewer assignment in this product; any
  // permitted operator can approve or request revision.
  const actionable = approvals.filter(
    (a) =>
      PENDING_APPROVAL_STATUSES.has(a.status) &&
      a.requestedByUserId !== userId,
  );
  for (const a of actionable) {
    out.push({ kind: "approve", label: "Approve", approvalId: a.id });
    out.push({ kind: "request_changes", label: "Request changes", approvalId: a.id });
  }

  if (issue.status === "blocked" && issue.assigneeId === userId) {
    out.push({ kind: "resolve_blocker", label: "Resolve blocker", hint: "Mark unblocked when ready" });
  }

  return out;
}
