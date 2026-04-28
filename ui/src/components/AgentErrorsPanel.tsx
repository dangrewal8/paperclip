import { useMemo, useState } from "react";
import { Link } from "@/lib/router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { HeartbeatRun } from "@paperclipai/shared";
import { agentsApi } from "../api/agents";
import { queryKeys } from "../lib/queryKeys";
import { Identity } from "./Identity";
import { StatusBadge } from "./StatusBadge";
import { relativeTime } from "../lib/utils";
import { AlertTriangle, ExternalLink, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AgentErrorsPanelProps {
  runs: HeartbeatRun[];
  agentNames: Map<string, string>;
  issueIdentifiers?: Map<string, string>;
  issueTitles?: Map<string, string>;
}

function readIssueId(run: HeartbeatRun): string | null {
  const ctx = run.contextSnapshot;
  if (!ctx) return null;
  const id = ctx.issueId;
  return typeof id === "string" && id.length > 0 ? id : null;
}

function buildRetryPayload(run: HeartbeatRun): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  const context = run.contextSnapshot as Record<string, unknown> | null;
  if (!context) return payload;
  if (typeof context.issueId === "string" && context.issueId) payload.issueId = context.issueId;
  if (typeof context.taskId === "string" && context.taskId) payload.taskId = context.taskId;
  if (typeof context.taskKey === "string" && context.taskKey) payload.taskKey = context.taskKey;
  return payload;
}

export function AgentErrorsPanel({
  runs,
  agentNames,
  issueIdentifiers,
  issueTitles,
}: AgentErrorsPanelProps) {
  const queryClient = useQueryClient();
  const [retryingRunIds, setRetryingRunIds] = useState<Set<string>>(new Set());
  const [retriedRunIds, setRetriedRunIds] = useState<Set<string>>(new Set());

  const retryRun = useMutation({
    mutationFn: async (run: HeartbeatRun) => {
      const result = await agentsApi.wakeup(run.agentId, {
        source: "on_demand",
        triggerDetail: "manual",
        reason: "retry_failed_run",
        payload: buildRetryPayload(run),
      });
      if (!("id" in result)) {
        throw new Error(result.message ?? "Retry was skipped.");
      }
      return { newRun: result, originalRun: run };
    },
    onMutate: (run) => {
      setRetryingRunIds((prev) => new Set(prev).add(run.id));
    },
    onSuccess: ({ originalRun }) => {
      setRetriedRunIds((prev) => new Set(prev).add(originalRun.id));
      queryClient.invalidateQueries({ queryKey: queryKeys.heartbeats(originalRun.companyId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.heartbeats(originalRun.companyId, originalRun.agentId) });
    },
    onSettled: (_data, _error, run) => {
      if (!run) return;
      setRetryingRunIds((prev) => {
        const next = new Set(prev);
        next.delete(run.id);
        return next;
      });
    },
  });

  const failedRuns = useMemo(
    () =>
      runs
        .filter((r) => r.status === "failed" || r.status === "timed_out")
        .sort(
          (a, b) =>
            new Date(b.finishedAt ?? b.createdAt).getTime() -
            new Date(a.finishedAt ?? a.createdAt).getTime(),
        )
        .slice(0, 20),
    [runs],
  );

  const visibleRuns = failedRuns.filter((r) => !retriedRunIds.has(r.id));

  if (visibleRuns.length === 0) return null;

  return (
    <div>
      <header className="mb-3 flex flex-wrap items-baseline gap-2.5">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/70">
          <AlertTriangle className="h-3 w-3 text-rose-400/75" />
          Agent errors
        </span>
        <span className="text-[11px] text-muted-foreground/55">
          {visibleRuns.length} recent failure{visibleRuns.length !== 1 ? "s" : ""}
        </span>
      </header>
      <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.015] divide-y divide-border/25 overflow-hidden">
        {visibleRuns.map((run) => {
          const agentName = agentNames.get(run.agentId) ?? run.agentId.slice(0, 8);
          const issueId = readIssueId(run);
          const issueIdent = issueId ? issueIdentifiers?.get(issueId) : null;
          const issueTitle = issueId ? issueTitles?.get(issueId) : null;
          const errorDisplay = run.error || run.errorCode || "Unknown error";
          const timeStr = run.finishedAt
            ? relativeTime(run.finishedAt)
            : relativeTime(run.createdAt);
          const isRetrying = retryingRunIds.has(run.id);

          return (
            <div key={run.id} className="px-4 py-3 transition-colors hover:bg-white/[0.02]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Identity name={agentName} size="sm" />
                    <StatusBadge status={run.status} />
                    <span className="text-[11px] text-muted-foreground/65 numeric">{timeStr}</span>
                  </div>
                  <p className="mt-1.5 text-[13px] text-foreground/80 break-words line-clamp-2">
                    {errorDisplay}
                    {run.errorCode && run.error && (
                      <span className="ml-1.5 text-[11px] text-muted-foreground/55">
                        ({run.errorCode})
                      </span>
                    )}
                  </p>
                  {issueIdent && (
                    <Link
                      to={`/issues/${issueIdent}`}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground/65 hover:text-foreground/85 no-underline"
                    >
                      <span className="font-mono">{issueIdent}</span>
                      {issueTitle && (
                        <span className="truncate max-w-[200px]">· {issueTitle}</span>
                      )}
                    </Link>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => retryRun.mutate(run)}
                    disabled={isRetrying}
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1" />
                    {isRetrying ? "Retrying…" : "Retry"}
                  </Button>
                  <Link
                    to={`/agents/${run.agentId}/runs/${run.id}`}
                    className="inline-flex items-center justify-center h-7 w-7 rounded-md border border-border/35 bg-background/30 text-muted-foreground/75 transition-colors hover:text-foreground/90 hover:border-border/60 hover:bg-white/[0.02]"
                    title="Open run details"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
