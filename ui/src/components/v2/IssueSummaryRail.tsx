import { useMemo } from "react";
import { TldrCard } from "./TldrCard";
import { PendingActionsCard } from "./PendingActionsCard";
import { RecentActivityCard } from "./RecentActivityCard";
import { derivePendingActions, type PendingAction } from "@/lib/pendingActions";
import type { TldrInputs } from "@/lib/issueSummary";
import type { RecentEntry } from "@/lib/recentEntry";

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
  activity: RecentEntry[];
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
  // TldrCard expects only the structured activity events (action + details).
  // Filter the union down to that subset; comments/runs are surfaced
  // through their own dedicated paths in the rail.
  const tldrActivity = useMemo(
    () =>
      activity
        .filter((entry): entry is Extract<RecentEntry, { kind: "activity" }> => entry.kind === "activity")
        .map((entry) => ({
          id: entry.id,
          action: entry.action,
          details: entry.details ?? undefined,
          createdAt: entry.createdAt,
        })),
    [activity],
  );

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
      activity: tldrActivity,
      approvals,
    }),
    [issue, runs, tldrActivity, approvals],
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
      <RecentActivityCard entries={activity} />
    </aside>
  );
}
