import { useMemo } from "react";
import { TldrCard } from "./TldrCard";
import { PendingActionsCard } from "./PendingActionsCard";
import { RecentActivityCard } from "./RecentActivityCard";
import { derivePendingActions, type PendingAction } from "@/lib/pendingActions";
import type { TldrInputs } from "@/lib/issueSummary";

interface IssueWithAssignee {
  id: string;
  identifier?: string | null;
  title: string;
  status: TldrInputs["issue"]["status"];
  priority?: TldrInputs["issue"]["priority"];
  assigneeId?: string | null;
  updatedAt: string;
  createdAt: string;
}

interface Props {
  issue: IssueWithAssignee;
  runs: TldrInputs["runs"];
  activity: { id: string; action: string; details?: Record<string, unknown> | null; createdAt: string }[];
  approvals: {
    id: string;
    status: string;
    requestedByUserId?: string | null;
    requestedByAgentId?: string | null;
  }[];
  userId: string | null;
  onAction: (action: PendingAction) => void;
}

export function IssueSummaryRail({ issue, runs, activity, approvals, userId, onAction }: Props) {
  const tldrInputs: TldrInputs = useMemo(
    () => ({
      issue: {
        id: issue.id,
        identifier: issue.identifier ?? null,
        title: issue.title,
        status: issue.status,
        priority: issue.priority ?? null,
        updatedAt: issue.updatedAt,
        createdAt: issue.createdAt,
      },
      runs,
      activity,
      approvals,
    }),
    [issue, runs, activity, approvals],
  );

  const actions = useMemo(
    () =>
      derivePendingActions({
        issue: {
          id: issue.id,
          identifier: issue.identifier ?? null,
          title: issue.title,
          status: issue.status,
          priority: issue.priority ?? null,
          assigneeId: issue.assigneeId ?? null,
          updatedAt: issue.updatedAt,
          createdAt: issue.createdAt,
        },
        userId,
        approvals,
        runs: runs.map((r) => ({ id: r.id, status: r.status })),
      }),
    [issue, userId, approvals, runs],
  );

  return (
    <aside className="flex w-full flex-col gap-2.5 lg:max-w-sm">
      <PendingActionsCard actions={actions} onAct={onAction} />
      <TldrCard {...tldrInputs} />
      <RecentActivityCard events={activity} />
    </aside>
  );
}
