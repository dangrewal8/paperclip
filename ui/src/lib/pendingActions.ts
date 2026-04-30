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
  reviewerId?: string | null;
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

export function derivePendingActions(inputs: PendingActionsInputs): PendingAction[] {
  const out: PendingAction[] = [];
  const { issue, userId, approvals } = inputs;
  if (!userId) return out;

  const myApprovals = approvals.filter(
    (a) =>
      a.reviewerId === userId &&
      ["pending", "pending_approval", "revision_requested"].includes(a.status),
  );
  for (const a of myApprovals) {
    out.push({ kind: "approve", label: "Approve", approvalId: a.id });
    out.push({ kind: "request_changes", label: "Request changes", approvalId: a.id });
  }

  if (issue.status === "blocked" && issue.assigneeId === userId) {
    out.push({ kind: "resolve_blocker", label: "Resolve blocker", hint: "Mark unblocked when ready" });
  }

  return out;
}
