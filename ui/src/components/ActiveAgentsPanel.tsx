import { memo, useMemo } from "react";
import { Link } from "@/lib/router";
import { useQuery } from "@tanstack/react-query";
import type { Issue } from "@paperclipai/shared";
import { heartbeatsApi, type LiveRunForIssue } from "../api/heartbeats";
import type { TranscriptEntry } from "../adapters";
import { issuesApi } from "../api/issues";
import { queryKeys } from "../lib/queryKeys";
import { cn, relativeTime } from "../lib/utils";
import { extractRunProgress, formatTailEntry, type FormattedTailLine } from "../lib/run-progress";
import { ArrowUpRight, FileDiff, Hammer } from "lucide-react";
import { Identity } from "./Identity";
import { useLiveRunTranscripts } from "./transcript/useLiveRunTranscripts";

const MIN_DASHBOARD_RUNS = 4;
const DASHBOARD_RUN_CARD_LIMIT = 4;
const DASHBOARD_LOG_POLL_INTERVAL_MS = 15_000;
const DASHBOARD_LOG_READ_LIMIT_BYTES = 64_000;
const DASHBOARD_MAX_CHUNKS_PER_RUN = 80;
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
      {visibleRuns.length === 0 ? (
        <div className="rounded-xl border border-border p-4">
          <p className="text-sm text-muted-foreground">{emptyMessage}</p>
        </div>
      ) : (
        <div className={cn("grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3", gridClassName)}>
          {visibleRuns.map((run) => (
            <AgentRunCard
              key={run.id}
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
  run,
  issue,
  transcript,
  hasOutput,
  isActive,
  className,
}: {
  run: LiveRunForIssue;
  issue?: Issue;
  transcript: TranscriptEntry[];
  hasOutput: boolean;
  isActive: boolean;
  className?: string;
}) {
  const statusLabel = runStatusLabel(run);
  const isFailed = run.status === "failed" || run.status === "timed_out";
  const digest = useMemo(() => extractRunProgress(transcript), [transcript]);

  return (
    <div className={cn(
      "flex min-h-[280px] max-h-[460px] flex-col overflow-hidden rounded-xl border transition-colors",
      isActive
        ? "border-emerald-400/35 bg-emerald-400/[0.02]"
        : isFailed
          ? "border-rose-400/25 bg-rose-400/[0.015] hover:border-rose-400/35"
          : "border-border/40 bg-background/30 hover:border-border/60",
      className,
    )}>
      <div className="border-b border-border/40 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <Identity name={run.agentName} className="min-w-0 truncate" />
          <div className="flex shrink-0 items-center gap-2">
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
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border/60 bg-background/70 text-muted-foreground/80 transition-colors hover:border-border hover:bg-accent/50 hover:text-foreground"
              title="Open full run transcript"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {run.issueId && (
          <Link
            to={`/issues/${issue?.identifier ?? run.issueId}`}
            className={cn(
              "mt-3 block rounded-lg border px-3 py-2 no-underline transition-colors",
              isActive
                ? "border-emerald-400/20 bg-emerald-400/[0.025] hover:border-emerald-400/35"
                : "border-border/30 bg-background/30 hover:border-border/55 hover:bg-white/[0.02]",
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
              <span className="mt-0.5 block text-[12.5px] leading-snug text-foreground/80 line-clamp-2">
                {issue.title}
              </span>
            )}
          </Link>
        )}

        <div className="mt-2 numeric text-[11px] text-muted-foreground/55">
          {isActive
            ? run.startedAt ? `Running for ${relativeTime(run.startedAt)}` : "Queued"
            : run.finishedAt ? `Finished ${relativeTime(run.finishedAt)}` : relativeTime(run.createdAt)}
        </div>
      </div>

      <RunProgressBody
        digest={digest}
        isActive={isActive}
        hasOutput={hasOutput}
      />
    </div>
  );
});

function RunProgressBody({
  digest,
  isActive,
  hasOutput,
}: {
  digest: ReturnType<typeof extractRunProgress>;
  isActive: boolean;
  hasOutput: boolean;
}) {
  const showWaiting = !hasOutput && digest.tail.length === 0;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 pt-3">
      {showWaiting ? (
        <p className="text-[12px] italic text-muted-foreground/55">
          {isActive ? "Waiting for run output…" : "No run output captured."}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {digest.currentActivity && (
            <div className="rounded-lg border border-border/30 bg-background/40 px-3 py-2">
              <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground/55">
                {digest.activeTool ? "Now" : "Latest"}
              </div>
              <p className={cn(
                "mt-1 text-[12.5px] leading-snug text-foreground/85 line-clamp-3",
                digest.activeTool && "font-mono text-[12px] text-sky-300/85",
              )}>
                {digest.currentActivity}
              </p>
            </div>
          )}

          {(digest.toolCallCount > 0 || digest.fileChangeCount > 0) && (
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground/65">
              {digest.toolCallCount > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Hammer className="h-3 w-3 text-muted-foreground/50" />
                  <span className="numeric">{digest.toolCallCount}</span>
                  <span className="text-muted-foreground/45">tool{digest.toolCallCount === 1 ? "" : "s"}</span>
                </span>
              )}
              {digest.fileChangeCount > 0 && (
                <span className="inline-flex items-center gap-1">
                  <FileDiff className="h-3 w-3 text-muted-foreground/50" />
                  <span className="numeric">{digest.fileChangeCount}</span>
                  <span className="text-muted-foreground/45">file change{digest.fileChangeCount === 1 ? "" : "s"}</span>
                </span>
              )}
            </div>
          )}

          {digest.tail.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {digest.tail.map((entry, idx) => (
                <ProgressTailLine
                  key={`${entry.kind}-${entry.ts}-${idx}`}
                  formatted={formatTailEntry(entry)}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

const TONE_DOT: Record<FormattedTailLine["tone"], string> = {
  assistant: "bg-foreground/45",
  thinking: "bg-violet-300/55",
  tool: "bg-sky-300/65",
  result: "bg-emerald-300/55",
  diff: "bg-amber-300/60",
  stderr: "bg-rose-300/65",
  user: "bg-cyan-300/55",
  info: "bg-muted-foreground/35",
};

const TONE_LABEL: Record<FormattedTailLine["tone"], string> = {
  assistant: "text-foreground/55",
  thinking: "text-violet-300/65",
  tool: "text-sky-300/75",
  result: "text-emerald-300/65",
  diff: "text-amber-300/65",
  stderr: "text-rose-300/75",
  user: "text-cyan-300/65",
  info: "text-muted-foreground/50",
};

const TONE_PREVIEW: Record<FormattedTailLine["tone"], string> = {
  assistant: "text-foreground/80",
  thinking: "italic text-foreground/65",
  tool: "font-mono text-foreground/75",
  result: "text-foreground/70",
  diff: "font-mono text-foreground/70",
  stderr: "text-rose-300/80",
  user: "text-foreground/75",
  info: "text-muted-foreground/65",
};

function ProgressTailLine({ formatted }: { formatted: FormattedTailLine }) {
  return (
    <li className="flex items-start gap-2 text-[11.5px] leading-snug">
      <span className={cn("mt-1.5 inline-block h-1 w-1 shrink-0 rounded-full", TONE_DOT[formatted.tone])} />
      <div className="min-w-0 flex-1">
        <span className={cn("text-[10px] uppercase tracking-[0.1em]", TONE_LABEL[formatted.tone])}>
          {formatted.label}
        </span>
        {formatted.preview && (
          <p className={cn("mt-0.5 line-clamp-2 break-words", TONE_PREVIEW[formatted.tone])}>
            {formatted.preview}
          </p>
        )}
      </div>
    </li>
  );
}
