import { useMemo, useState } from "react";
import { Link } from "@/lib/router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { HeartbeatRun } from "@paperclipai/shared";
import { agentsApi } from "../api/agents";
import { inboxDismissalsApi } from "../api/inboxDismissals";
import { isInboxEntityDismissed } from "../lib/inbox";
import { queryKeys } from "../lib/queryKeys";
import { Identity } from "./Identity";
import { StatusBadge } from "./StatusBadge";
import { relativeTime } from "../lib/utils";
import { AlertTriangle, ExternalLink, RotateCcw, X, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AgentErrorsPanelProps {
  runs: HeartbeatRun[];
  agentNames: Map<string, string>;
  issueIdentifiers?: Map<string, string>;
  issueTitles?: Map<string, string>;
  /** Issue statuses keyed by issueId — used for auto-suppression of done/cancelled issues */
  issueStatuses?: Map<string, string>;
  /** Server-persisted dismiss state from useInboxDismissals */
  dismissedAtByKey?: ReadonlyMap<string, number>;
  /** Dismiss callback from useInboxDismissals */
  onDismiss?: (itemKey: string) => void;
  /** Company ID — required to call dismiss API directly for bulk dismiss */
  companyId?: string;
}

const DONE_STATUSES = new Set(["done", "cancelled"]);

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
  issueStatuses,
  dismissedAtByKey,
  onDismiss,
  companyId,
}: AgentErrorsPanelProps) {
  const queryClient = useQueryClient();
  const [retryingRunIds, setRetryingRunIds] = useState<Set<string>>(new Set());
  const [retriedRunIds, setRetriedRunIds] = useState<Set<string>>(new Set());
  const [showDismissed, setShowDismissed] = useState(false);
  const [bulkDismissingCode, setBulkDismissingCode] = useState<string | null>(null);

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

  const dismissRunMutation = useMutation({
    mutationFn: async ({ run }: { run: HeartbeatRun }) => {
      const key = `run:${run.id}`;
      if (onDismiss) {
        onDismiss(key);
        return;
      }
      if (companyId) {
        await inboxDismissalsApi.dismiss(companyId, key);
        queryClient.invalidateQueries({ queryKey: queryKeys.inboxDismissals(companyId) });
      }
    },
  });

  const bulkDismissMutation = useMutation({
    mutationFn: async ({ errorCode, runs: targetRuns }: { errorCode: string; runs: HeartbeatRun[] }) => {
      setBulkDismissingCode(errorCode);
      const cid = companyId ?? targetRuns[0]?.companyId;
      if (!cid) return;
      await Promise.all(
        targetRuns.map((r) => {
          const key = `run:${r.id}`;
          if (onDismiss) {
            onDismiss(key);
            return Promise.resolve();
          }
          return inboxDismissalsApi.dismiss(cid, key);
        }),
      );
      if (!onDismiss) {
        queryClient.invalidateQueries({ queryKey: queryKeys.inboxDismissals(cid) });
      }
    },
    onSettled: () => setBulkDismissingCode(null),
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

  const categorizedRuns = useMemo(() => {
    const active: HeartbeatRun[] = [];
    const suppressed: HeartbeatRun[] = [];

    for (const r of failedRuns) {
      if (retriedRunIds.has(r.id)) continue;

      const isDismissed =
        dismissedAtByKey != null &&
        isInboxEntityDismissed(dismissedAtByKey, `run:${r.id}`, r.createdAt);

      const issueId = readIssueId(r);
      const isAutoSuppressed =
        issueId != null &&
        issueStatuses != null &&
        DONE_STATUSES.has(issueStatuses.get(issueId) ?? "");

      if (isDismissed || isAutoSuppressed) {
        suppressed.push(r);
      } else {
        active.push(r);
      }
    }

    return { active, suppressed };
  }, [failedRuns, retriedRunIds, dismissedAtByKey, issueStatuses]);

  // Group active runs by errorCode for bulk dismiss affordance
  const errorCodeGroups = useMemo(() => {
    const groups = new Map<string, HeartbeatRun[]>();
    for (const r of categorizedRuns.active) {
      const code = r.errorCode;
      if (!code) continue;
      const existing = groups.get(code) ?? [];
      existing.push(r);
      groups.set(code, existing);
    }
    return groups;
  }, [categorizedRuns.active]);

  const visibleRuns = showDismissed
    ? [...categorizedRuns.active, ...categorizedRuns.suppressed]
    : categorizedRuns.active;

  const hasSuppressed = categorizedRuns.suppressed.length > 0;

  if (visibleRuns.length === 0 && !hasSuppressed) return null;
  if (categorizedRuns.active.length === 0 && !showDismissed) {
    // Only suppressed runs — show a minimal "all clear" with toggle
    return (
      <div>
        <header className="mb-3 flex flex-wrap items-baseline gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/70">
            <AlertTriangle className="h-3 w-3 text-rose-400/75" />
            Agent errors
          </span>
          <button
            onClick={() => setShowDismissed(true)}
            className="text-[11px] text-muted-foreground/55 hover:text-foreground/75 transition-colors"
          >
            {categorizedRuns.suppressed.length} suppressed · show
          </button>
        </header>
      </div>
    );
  }

  return (
    <div>
      <header className="mb-3 flex flex-wrap items-baseline gap-2.5">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/70">
          <AlertTriangle className="h-3 w-3 text-rose-400/75" />
          Agent errors
        </span>
        <span className="text-[11px] text-muted-foreground/55">
          {categorizedRuns.active.length} recent failure{categorizedRuns.active.length !== 1 ? "s" : ""}
        </span>
        {hasSuppressed && (
          <button
            onClick={() => setShowDismissed((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground/45 hover:text-foreground/65 transition-colors"
          >
            {showDismissed ? (
              <><EyeOff className="h-3 w-3" /> hide dismissed</>
            ) : (
              <><Eye className="h-3 w-3" /> {categorizedRuns.suppressed.length} dismissed</>
            )}
          </button>
        )}
        {/* Bulk dismiss buttons for repeated error codes */}
        {[...errorCodeGroups.entries()]
          .filter(([, group]) => group.length >= 2)
          .map(([code, group]) => (
            <button
              key={code}
              onClick={() => bulkDismissMutation.mutate({ errorCode: code, runs: group })}
              disabled={bulkDismissingCode === code}
              className="text-[11px] text-rose-400/60 hover:text-rose-300/80 transition-colors disabled:opacity-50"
            >
              Dismiss all {code} ({group.length})
            </button>
          ))}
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
          const isDismissed =
            dismissedAtByKey != null &&
            isInboxEntityDismissed(dismissedAtByKey, `run:${run.id}`, run.createdAt);
          const isAutoSuppressed =
            issueId != null &&
            issueStatuses != null &&
            DONE_STATUSES.has(issueStatuses.get(issueId) ?? "");
          const isMuted = isDismissed || isAutoSuppressed;

          return (
            <div
              key={run.id}
              className={`px-4 py-3 transition-colors hover:bg-white/[0.02] ${isMuted ? "opacity-40" : ""}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Identity name={agentName} size="sm" />
                    <StatusBadge status={run.status} />
                    <span className="text-[11px] text-muted-foreground/65 numeric">{timeStr}</span>
                    {isAutoSuppressed && (
                      <span className="text-[10px] text-muted-foreground/45 italic">issue closed</span>
                    )}
                    {isDismissed && !isAutoSuppressed && (
                      <span className="text-[10px] text-muted-foreground/45 italic">dismissed</span>
                    )}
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
                  {!isMuted && onDismiss != null || (!isMuted && companyId != null) ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 text-muted-foreground/50 hover:text-foreground/80"
                      onClick={() => dismissRunMutation.mutate({ run })}
                      title="Dismiss"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  ) : null}
                  {!isMuted && (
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
                  )}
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
