import { useEffect, useMemo, useState } from "react";
import { useParams } from "@/lib/router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { issuesApi } from "@/api/issues";
import { activityApi } from "@/api/activity";
import { approvalsApi } from "@/api/approvals";
import { heartbeatsApi } from "@/api/heartbeats";
import { authApi } from "@/api/auth";
import { agentsApi } from "@/api/agents";
import { accessApi } from "@/api/access";
import { queryKeys } from "@/lib/queryKeys";
import { useCompany } from "@/context/CompanyContext";
import { IssueSummaryRail } from "@/components/v2/IssueSummaryRail";
import { IssueDetailLegacy } from "../IssueDetail";
import type { PendingAction } from "@/lib/pendingActions";
import type { LiveRunForIssue } from "@/api/heartbeats";
import { mergeRecentEntries, type RecentEntry } from "@/lib/recentEntry";
import { buildCompanyUserLabelMap } from "@/lib/company-members";
import { ChevronRight, X } from "lucide-react";
import { useLiveRunTranscripts } from "@/components/transcript/useLiveRunTranscripts";
import { extractRunProgress } from "@/lib/run-progress";

function toIso(value: string | Date | null | undefined): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value.toISOString();
}

/**
 * v2 wrapper: render the legacy IssueDetail unchanged (preserves the rich
 * agent chat thread, runs, votes, attachments, mentions, timeline) and
 * augment with a fixed-position summary rail panel on the right edge of the
 * viewport. The rail floats over the legacy layout so we don't fight column
 * widths or break the existing chat. Collapsible to a thin tab on narrow
 * viewports or when the operator wants more horizontal room.
 */
export function IssueDetailV2() {
  const { issueId = "" } = useParams<{ issueId: string }>();
  const { selectedCompanyId } = useCompany();
  const cid = selectedCompanyId;
  const qc = useQueryClient();
  // Default closed — the legacy IssueDetail already pins a Properties panel to
  // the right edge. Auto-expanding the rail overlays it. Users open the rail
  // explicitly via the thin "Summary" tab when they want it. Persist the
  // user's last choice across navigations so they don't have to re-open it
  // on every issue.
  const [railOpen, setRailOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("paperclip:newUi:railOpen") === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        "paperclip:newUi:railOpen",
        railOpen ? "true" : "false",
      );
    } catch {
      // storage unavailable — in-memory only
    }
  }, [railOpen]);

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

  const { data: comments = [] } = useQuery({
    queryKey: queryKeys.issues.comments(issueId),
    queryFn: () => issuesApi.listComments(issueId, { order: "desc", limit: 50 }),
    enabled: !!issueId,
  });

  const { data: agents = [] } = useQuery({
    queryKey: queryKeys.agents.list(cid ?? ""),
    queryFn: () => agentsApi.list(cid!),
    enabled: !!cid,
  });

  const { data: companyMembers } = useQuery({
    queryKey: queryKeys.access.companyUserDirectory(cid ?? ""),
    queryFn: () => accessApi.listUserDirectory(cid!),
    enabled: !!cid,
  });

  const agentNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of agents) map.set(a.id, a.name);
    return map;
  }, [agents]);

  const userLabelMap = useMemo(
    () => buildCompanyUserLabelMap(companyMembers?.users),
    [companyMembers?.users],
  );

  const issueRuns = useMemo(
    () => (issue ? liveRuns.filter((r: LiveRunForIssue) => r.issueId === issue.id) : []),
    [issue, liveRuns],
  );

  const activeIssueRuns = useMemo(
    () => issueRuns.filter((r) => r.status === "running" || r.status === "queued"),
    [issueRuns],
  );

  const { transcriptByRun: issueRunTranscripts } = useLiveRunTranscripts({
    runs: activeIssueRuns,
    companyId: cid ?? null,
    maxChunksPerRun: 60,
    enableRealtimeUpdates: false,
  });

  const liveActivityByRun = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const run of activeIssueRuns) {
      const transcript = issueRunTranscripts.get(run.id) ?? [];
      const digest = extractRunProgress(transcript);
      map.set(run.id, digest.currentActivity);
    }
    return map;
  }, [activeIssueRuns, issueRunTranscripts]);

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

  const recentEntries = useMemo<RecentEntry[]>(() => {
    // Defensive: API responses can shift between array and wrapped shapes
    // depending on backend version + cache state. Guard before .map.
    const safeActivity = Array.isArray(activity) ? activity : [];
    const safeComments = Array.isArray(comments) ? comments : [];
    const safeIssueRuns = Array.isArray(issueRuns) ? issueRuns : [];

    const activityEntries: RecentEntry[] = safeActivity.map((evt) => ({
      kind: "activity" as const,
      id: evt.id,
      action: evt.action,
      details: evt.details ?? null,
      createdAt: toIso(evt.createdAt),
    }));

    const commentEntries: RecentEntry[] = safeComments.map((c) => {
      const authorName = c.authorAgentId
        ? agentNameMap.get(c.authorAgentId) ?? "Agent"
        : c.authorUserId
          ? userLabelMap.get(c.authorUserId) ?? "User"
          : "Unknown";
      return {
        kind: "comment" as const,
        id: c.id,
        authorName,
        body: c.body,
        createdAt: toIso(c.createdAt),
      };
    });

    const runEntries: RecentEntry[] = safeIssueRuns.map((r) => ({
      kind: "run" as const,
      id: r.id,
      agentName: r.agentName ?? "Agent",
      status: r.status,
      createdAt: toIso(r.finishedAt ?? r.startedAt ?? r.createdAt),
      summary: r.nextAction ?? null,
      liveActivity: liveActivityByRun.get(r.id) ?? null,
    }));

    return mergeRecentEntries([activityEntries, commentEntries, runEntries], 5);
  }, [activity, comments, issueRuns, agentNameMap, userLabelMap, liveActivityByRun]);

  const railApprovals = useMemo(
    () =>
      approvalsForIssue.map((a) => ({
        id: a.id,
        status: a.status,
        requestedByUserId: a.requestedByUserId ?? null,
        requestedByAgentId: a.requestedByAgentId ?? null,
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

  return (
    <>
      <IssueDetailLegacy />
      {issue && railOpen && (
        <aside
          className="fixed right-3 top-24 z-40 hidden max-h-[calc(100vh-7rem)] w-80 flex-col gap-2.5 overflow-y-auto rounded-xl border border-border/30 bg-background/95 p-2.5 shadow-2xl shadow-black/40 backdrop-blur-xl xl:flex"
          aria-label="Issue summary"
        >
          <header className="flex items-center justify-between px-1 pb-1">
            <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground/55">
              Summary
            </span>
            <button
              onClick={() => setRailOpen(false)}
              className="rounded p-0.5 text-muted-foreground/40 transition-colors hover:bg-white/[0.04] hover:text-muted-foreground/75"
              aria-label="Hide summary panel"
            >
              <X className="h-3 w-3" />
            </button>
          </header>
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
            activity={recentEntries}
            approvals={railApprovals}
            userId={currentUserId}
            onAction={handleAction}
          />
        </aside>
      )}
      {issue && !railOpen && (
        <button
          onClick={() => setRailOpen(true)}
          className="fixed right-0 top-32 z-30 hidden items-center gap-1 rounded-l-md border border-r-0 border-border/30 bg-background/85 px-2 py-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground/65 backdrop-blur-xl transition-colors hover:bg-white/[0.04] hover:text-foreground/85 xl:inline-flex"
          aria-label="Show summary panel"
        >
          <ChevronRight className="h-3 w-3 rotate-180" />
          Summary
        </button>
      )}
    </>
  );
}
