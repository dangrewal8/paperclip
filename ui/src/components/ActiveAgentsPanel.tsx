import { memo, useMemo } from "react";
import { Link } from "@/lib/router";
import { useQuery } from "@tanstack/react-query";
import type { Issue } from "@paperclipai/shared";
import { heartbeatsApi, type LiveRunForIssue } from "../api/heartbeats";
import type { TranscriptEntry } from "../adapters";
import { issuesApi } from "../api/issues";
import { queryKeys } from "../lib/queryKeys";
import { cn, relativeTime } from "../lib/utils";
import { ExternalLink } from "lucide-react";
import { Identity } from "./Identity";
import { RunChatSurface } from "./RunChatSurface";
import { useLiveRunTranscripts } from "./transcript/useLiveRunTranscripts";

const MIN_DASHBOARD_RUNS = 4;
const DASHBOARD_RUN_CARD_LIMIT = 4;
const DASHBOARD_LOG_POLL_INTERVAL_MS = 15_000;
const DASHBOARD_LOG_READ_LIMIT_BYTES = 64_000;
const DASHBOARD_MAX_CHUNKS_PER_RUN = 40;
const EMPTY_TRANSCRIPT: TranscriptEntry[] = [];

function isRunActive(run: LiveRunForIssue): boolean {
  return run.status === "queued" || run.status === "running";
}

function runStatusLabel(run: LiveRunForIssue): string {
  switch (run.status) {
    case "running": return "Working";
    case "queued": return "Queued";
    case "succeeded": return "Done";
    case "failed": return "Failed";
    case "timed_out": return "Timed out";
    case "cancelled": return "Cancelled";
    default: return run.status;
  }
}

interface ActiveAgentsPanelProps {
  companyId: string;
  title?: string;
  minRunCount?: number;
  fetchLimit?: number;
  cardLimit?: number;
  gridClassName?: string;
  cardClassName?: string;
  emptyMessage?: string;
  queryScope?: string;
  showMoreLink?: boolean;
}

export function ActiveAgentsPanel({
  companyId,
  title = "Agents",
  minRunCount = MIN_DASHBOARD_RUNS,
  fetchLimit,
  cardLimit = DASHBOARD_RUN_CARD_LIMIT,
  gridClassName,
  cardClassName,
  emptyMessage = "No recent agent runs.",
  queryScope = "dashboard",
  showMoreLink = true,
}: ActiveAgentsPanelProps) {
  const { data: liveRuns } = useQuery({
    queryKey: [...queryKeys.liveRuns(companyId), queryScope, { minRunCount, fetchLimit }],
    queryFn: () => heartbeatsApi.liveRunsForCompany(companyId, { minCount: minRunCount, limit: fetchLimit }),
  });

  const runs = liveRuns ?? [];
  const visibleRuns = useMemo(() => runs.slice(0, cardLimit), [cardLimit, runs]);
  const hiddenRunCount = Math.max(0, runs.length - visibleRuns.length);
  const { data: issues } = useQuery({
    queryKey: [...queryKeys.issues.list(companyId), "with-routine-executions"],
    queryFn: () => issuesApi.list(companyId, { includeRoutineExecutions: true }),
    enabled: visibleRuns.length > 0,
  });

  const issueById = useMemo(() => {
    const map = new Map<string, Issue>();
    for (const issue of issues ?? []) {
      map.set(issue.id, issue);
    }
    return map;
  }, [issues]);

  const { transcriptByRun, hasOutputForRun } = useLiveRunTranscripts({
    runs: visibleRuns,
    companyId,
    maxChunksPerRun: DASHBOARD_MAX_CHUNKS_PER_RUN,
    logPollIntervalMs: DASHBOARD_LOG_POLL_INTERVAL_MS,
    logReadLimitBytes: DASHBOARD_LOG_READ_LIMIT_BYTES,
    enableRealtimeUpdates: false,
  });

  return (
    <div>
      {title !== "" && (
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h3>
      )}
      {runs.length === 0 ? (
        <div className="rounded-xl border border-border p-4">
          <p className="text-sm text-muted-foreground">{emptyMessage}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {runs.map((run) => (
            <AgentRunCard
              key={run.id}
              companyId={companyId}
              run={run}
              issue={run.issueId ? issueById.get(run.issueId) : undefined}
              transcript={transcriptByRun.get(run.id) ?? EMPTY_TRANSCRIPT}
              hasOutput={hasOutputForRun(run.id)}
              isActive={isRunActive(run)}
              className={cardClassName}
            />
          ))}
        </div>
      )}
      {showMoreLink && hiddenRunCount > 0 && (
        <div className="mt-3 flex justify-end text-xs text-muted-foreground">
          <Link to="/dashboard/live" className="hover:text-foreground hover:underline">
            {hiddenRunCount} more active/recent run{hiddenRunCount === 1 ? "" : "s"}
          </Link>
        </div>
      )}
    </div>
  );
}

const AgentRunCard = memo(function AgentRunCard({
  companyId,
  run,
  issue,
  transcript,
  hasOutput,
  isActive,
  className,
}: {
  companyId: string;
  run: LiveRunForIssue;
  issue?: Issue;
  transcript: TranscriptEntry[];
  hasOutput: boolean;
  isActive: boolean;
  className?: string;
}) {
  const statusLabel = runStatusLabel(run);
  const isFailed = run.status === "failed" || run.status === "timed_out";

  return (
    <div className={cn(
      "flex min-h-[280px] max-h-[420px] flex-col overflow-hidden rounded-xl border transition-colors",
      isActive
        ? "border-emerald-400/35 bg-emerald-400/[0.02]"
        : isFailed
          ? "border-rose-400/25 bg-rose-400/[0.015] hover:border-rose-400/35"
          : "border-border/40 bg-background/30 hover:border-border/60",
    )}>
      {/* Header — agent identity + status */}
      <div className="border-b border-border/60 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Identity name={run.agentName} className="truncate" />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-normal",
              isActive
                ? "bg-emerald-400/10 text-emerald-400/85"
                : isFailed
                  ? "bg-rose-400/10 text-rose-400/85"
                  : "bg-muted/40 text-muted-foreground/75",
            )}>
              {isActive && (
                <span className="relative flex h-1.5 w-1.5 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/15 opacity-40" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400/55" />
                </span>
              )}
              {statusLabel}
            </span>
            <Link
              to={`/agents/${run.agentId}/runs/${run.id}`}
              className="inline-flex items-center justify-center h-7 w-7 rounded-md border border-border/70 bg-background/70 text-muted-foreground transition-colors hover:text-foreground hover:bg-accent/50"
              title="Open full run transcript"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Issue / task context */}
        {run.issueId && (
          <Link
            to={`/issues/${issue?.identifier ?? run.issueId}`}
            className={cn(
              "mt-3 block rounded-lg border px-3 py-2.5 no-underline transition-colors",
              isActive
                ? "border-emerald-400/25 bg-emerald-400/[0.03] hover:border-emerald-400/35"
                : "border-border/40 bg-background/30 hover:border-border/60 hover:bg-white/[0.02]",
            )}
            title={issue?.title ? `${issue?.identifier ?? run.issueId.slice(0, 8)} — ${issue.title}` : undefined}
          >
            <span className={cn(
              "block font-mono text-[11px] font-medium",
              isActive ? "text-emerald-400/85" : "text-muted-foreground/75",
            )}>
              {issue?.identifier ?? run.issueId.slice(0, 8)}
            </span>
            {issue?.title && (
              <span className="mt-0.5 block text-[13px] leading-snug text-foreground/80 line-clamp-2">
                {issue.title}
              </span>
            )}
          </Link>
        )}

        {/* Time context */}
        <div className="mt-2 text-[11px] text-muted-foreground/60 numeric">
          {isActive
            ? run.startedAt ? `Running for ${relativeTime(run.startedAt)}` : "Queued"
            : run.finishedAt ? `Finished ${relativeTime(run.finishedAt)}` : relativeTime(run.createdAt)}
        </div>
      </div>

      {/* Transcript area */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <RunChatSurface
          run={run}
          transcript={transcript}
          hasOutput={hasOutput}
          companyId={companyId}
        />
      </div>
    </div>
  );
});
