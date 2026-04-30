import { useMemo } from "react";
import { useParams } from "@/lib/router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { issuesApi } from "@/api/issues";
import { activityApi } from "@/api/activity";
import { approvalsApi } from "@/api/approvals";
import { heartbeatsApi } from "@/api/heartbeats";
import { authApi } from "@/api/auth";
import { queryKeys } from "@/lib/queryKeys";
import { useCompany } from "@/context/CompanyContext";
import { IssueSummaryRail } from "@/components/v2/IssueSummaryRail";
import { IssueChatThread } from "@/components/IssueChatThread";
import type { PendingAction } from "@/lib/pendingActions";
import type { LiveRunForIssue } from "@/api/heartbeats";

function toIso(value: string | Date | null | undefined): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value.toISOString();
}

interface IssueChatPanelProps {
  issueId: string;
}

function IssueChatPanel({ issueId }: IssueChatPanelProps) {
  const { data: comments = [] } = useQuery({
    queryKey: queryKeys.issues.comments(issueId),
    queryFn: () => issuesApi.listComments(issueId),
    enabled: !!issueId,
  });

  return (
    <IssueChatThread
      comments={comments}
      onAdd={async (body) => {
        await issuesApi.addComment(issueId, body);
      }}
      variant="embedded"
    />
  );
}

export function IssueDetailV2() {
  const { issueId = "" } = useParams<{ issueId: string }>();
  const { selectedCompanyId } = useCompany();
  const cid = selectedCompanyId;
  const qc = useQueryClient();

  const approveMut = useMutation({
    mutationFn: (approvalId: string) => approvalsApi.approve(approvalId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.issues.approvals(issueId) });
      if (cid) qc.invalidateQueries({ queryKey: queryKeys.approvals.list(cid) });
    },
  });

  const requestChangesMut = useMutation({
    mutationFn: (approvalId: string) => approvalsApi.requestRevision(approvalId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.issues.approvals(issueId) });
      if (cid) qc.invalidateQueries({ queryKey: queryKeys.approvals.list(cid) });
    },
  });

  const resolveBlockerMut = useMutation({
    mutationFn: () => issuesApi.update(issueId, { status: "in_progress" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.issues.detail(issueId) });
    },
  });

  const { data: session } = useQuery({
    queryKey: queryKeys.auth.session,
    queryFn: () => authApi.getSession(),
  });
  const currentUserId = session?.user?.id ?? session?.session?.userId ?? null;

  const { data: issue } = useQuery({
    queryKey: queryKeys.issues.detail(issueId),
    queryFn: () => issuesApi.get(issueId),
    enabled: !!issueId,
  });

  const { data: activity = [] } = useQuery({
    queryKey: queryKeys.issues.activity(issueId),
    queryFn: () => activityApi.forIssue(issueId),
    enabled: !!issueId,
  });

  const { data: approvalsForIssue = [] } = useQuery({
    queryKey: queryKeys.issues.approvals(issueId),
    queryFn: () => issuesApi.listApprovals(issueId),
    enabled: !!issueId,
  });

  const { data: liveRuns = [] } = useQuery({
    queryKey: queryKeys.liveRuns(cid ?? ""),
    queryFn: () => heartbeatsApi.liveRunsForCompany(cid!),
    enabled: !!cid,
    refetchInterval: 5000,
  });

  const issueRuns = useMemo(
    () => (issue ? liveRuns.filter((r: LiveRunForIssue) => r.issueId === issue.id) : []),
    [issue, liveRuns],
  );

  const railRuns = useMemo(
    () =>
      issueRuns.map((r) => ({
        id: r.id,
        agentName: r.agentName ?? "Agent",
        status: r.status,
        createdAt: toIso(r.createdAt),
        summary: null as string | null,
      })),
    [issueRuns],
  );

  const railActivity = useMemo(
    () =>
      activity.map((evt) => ({
        id: evt.id,
        action: evt.action,
        details: evt.details ?? undefined,
        createdAt: toIso(evt.createdAt),
      })),
    [activity],
  );

  const railApprovals = useMemo(
    () =>
      approvalsForIssue.map((a) => ({
        id: a.id,
        status: a.status,
        // Approval has no reviewerId in the shared type; pending-action derivation
        // gates on reviewer-match and will simply yield no actions until that
        // surface lands.
        reviewerId: null as string | null,
      })),
    [approvalsForIssue],
  );

  function handleAction(a: PendingAction) {
    if (a.kind === "approve" && a.approvalId) {
      approveMut.mutate(a.approvalId);
    } else if (a.kind === "request_changes" && a.approvalId) {
      requestChangesMut.mutate(a.approvalId);
    } else if (a.kind === "resolve_blocker") {
      resolveBlockerMut.mutate();
    }
  }

  if (!issue) {
    return (
      <div className="flex flex-col gap-4 p-6 lg:flex-row">
        <main className="flex-1 min-w-0" />
        <IssueSummaryRail
          issue={{
            id: issueId,
            title: "Loading",
            status: "todo",
            updatedAt: "",
            createdAt: "",
          }}
          runs={[]}
          activity={[]}
          approvals={[]}
          userId={currentUserId}
          onAction={handleAction}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-6 lg:flex-row">
      <main className="flex-1 min-w-0">
        <IssueChatPanel issueId={issue.id} />
      </main>
      <IssueSummaryRail
        issue={{
          id: issue.id,
          identifier: issue.identifier ?? null,
          title: issue.title,
          status: issue.status,
          priority: issue.priority ?? null,
          assigneeId: issue.assigneeUserId ?? null,
          updatedAt: toIso(issue.updatedAt),
          createdAt: toIso(issue.createdAt),
        }}
        runs={railRuns}
        activity={railActivity}
        approvals={railApprovals}
        userId={currentUserId}
        onAction={handleAction}
      />
    </div>
  );
}
