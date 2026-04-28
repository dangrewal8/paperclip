import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/lib/router";
import {
  CircleCheck,
  CircleAlert,
  Clock,
  DollarSign,
} from "lucide-react";
import { activityApi } from "../api/activity";
import { heartbeatsApi } from "../api/heartbeats";
import { dashboardApi } from "../api/dashboard";
import { agentsApi } from "../api/agents";
import { queryKeys } from "../lib/queryKeys";
import { useCompany } from "../context/CompanyContext";
import { cn, formatCents } from "../lib/utils";
import {
  DAY_MS,
  computeDigestHeadline,
  deltaColor,
  deltaIcon,
  inWindow,
  startOfDay,
} from "../lib/daily-digest";

const HEARTBEAT_LIMIT = 200;

interface DigestStat {
  key: string;
  label: string;
  value: string | number;
  delta?: number;
  deltaLabel?: string;
  hint?: string;
}


/**
 * Daily digest ribbon — landing-pad readout for "what happened today".
 *
 * Pulls existing endpoints (no new API needed):
 *   - /api/companies/:id/activity     → issue moves + comments
 *   - /api/companies/:id/heartbeats   → run outcomes
 *   - /api/companies/:id/dashboard    → cost summary + agent counts
 *   - /api/companies/:id/agents       → name resolution for "top agent"
 *
 * Compares today (since 00:00 local) to "yesterday window" (24h ending at
 * 00:00 local) to surface deltas. No glow / no chroma stack — uniform tile
 * treatment matching NextActionsPanel rules: tone signal lives only in the
 * tiny delta arrow.
 */
export function DailyDigest() {
  const { selectedCompanyId } = useCompany();
  const cid = selectedCompanyId;

  const { data: activity } = useQuery({
    queryKey: queryKeys.activity(cid!),
    queryFn: () => activityApi.list(cid!),
    enabled: !!cid,
  });

  const { data: runs } = useQuery({
    queryKey: [...queryKeys.heartbeats(cid!), "limit", HEARTBEAT_LIMIT, "digest"],
    queryFn: () => heartbeatsApi.list(cid!, undefined, HEARTBEAT_LIMIT),
    enabled: !!cid,
  });

  const { data: dashboard } = useQuery({
    queryKey: queryKeys.dashboard(cid!),
    queryFn: () => dashboardApi.summary(cid!),
    enabled: !!cid,
  });

  const { data: agents } = useQuery({
    queryKey: queryKeys.agents.list(cid!),
    queryFn: () => agentsApi.list(cid!),
    enabled: !!cid,
  });

  const summary = useMemo(() => {
    const now = new Date();
    const todayStart = startOfDay(now);
    const yesterdayStart = todayStart - DAY_MS;

    // Activity (issue moves + comments)
    const acts = activity ?? [];
    const todayActs = acts.filter((a) => inWindow(a.createdAt, todayStart, todayStart + DAY_MS));
    const yestActs = acts.filter((a) => inWindow(a.createdAt, yesterdayStart, todayStart));
    const todayDoneCount = todayActs.filter(
      (a) => a.action === "issue.updated" && (a.details?.status === "done" || a.details?.status === "in_review"),
    ).length;
    const yestDoneCount = yestActs.filter(
      (a) => a.action === "issue.updated" && (a.details?.status === "done" || a.details?.status === "in_review"),
    ).length;
    const todayCommentCount = todayActs.filter((a) => a.action === "issue.comment_added").length;

    // Runs
    const allRuns = runs ?? [];
    const todayRuns = allRuns.filter((r) => inWindow(r.createdAt, todayStart, todayStart + DAY_MS));
    const yestRuns = allRuns.filter((r) => inWindow(r.createdAt, yesterdayStart, todayStart));
    const todayOk = todayRuns.filter((r) => r.status === "succeeded").length;
    const todayFail = todayRuns.filter((r) => r.status === "failed").length;
    const yestOk = yestRuns.filter((r) => r.status === "succeeded").length;
    const yestFail = yestRuns.filter((r) => r.status === "failed").length;

    // Top agent today (most successful runs)
    const okByAgent = new Map<string, number>();
    for (const r of todayRuns) {
      if (r.status !== "succeeded") continue;
      okByAgent.set(r.agentId, (okByAgent.get(r.agentId) ?? 0) + 1);
    }
    let topAgentId: string | null = null;
    let topAgentCount = 0;
    for (const [id, count] of okByAgent) {
      if (count > topAgentCount) {
        topAgentId = id;
        topAgentCount = count;
      }
    }
    const topAgentName = topAgentId
      ? agents?.find((a) => a.id === topAgentId)?.name ?? null
      : null;

    // Spend
    const monthSpend = dashboard?.costs.monthSpendCents ?? 0;

    // Currently blocked count (point-in-time, not a delta)
    const blocked = dashboard?.tasks.blocked ?? 0;
    const inProgress = dashboard?.tasks.inProgress ?? 0;

    return {
      todayDoneCount,
      yestDoneCount,
      doneDelta: todayDoneCount - yestDoneCount,
      todayCommentCount,
      todayOk,
      todayFail,
      yestOk,
      yestFail,
      okDelta: todayOk - yestOk,
      failDelta: todayFail - yestFail,
      topAgentName,
      topAgentCount,
      monthSpend,
      blocked,
      inProgress,
    };
  }, [activity, runs, dashboard, agents]);

  const stats: DigestStat[] = useMemo(() => [
    {
      key: "moved",
      label: "Moved today",
      value: summary.todayDoneCount,
      delta: summary.doneDelta,
      deltaLabel: `${summary.doneDelta >= 0 ? "+" : ""}${summary.doneDelta} vs yesterday`,
      hint: `${summary.todayCommentCount} comment${summary.todayCommentCount === 1 ? "" : "s"}`,
    },
    {
      key: "ran",
      label: "Runs succeeded",
      value: summary.todayOk,
      delta: summary.okDelta,
      deltaLabel: `${summary.okDelta >= 0 ? "+" : ""}${summary.okDelta} vs yesterday`,
      hint: `${summary.todayFail} failed`,
    },
    {
      key: "blocked",
      label: "Blocked now",
      value: summary.blocked,
      hint: `${summary.inProgress} in progress`,
    },
    {
      key: "agent",
      label: "Top agent today",
      value: summary.topAgentName ?? "—",
      hint: summary.topAgentCount > 0 ? `${summary.topAgentCount} run${summary.topAgentCount === 1 ? "" : "s"} ok` : "no runs yet",
    },
    {
      key: "spend",
      label: "Month spend",
      value: formatCents(summary.monthSpend),
      hint: "MTD",
    },
  ], [summary]);

  // Headline copy — neutral inventory style, comma/middot separators, no imperatives.
  const headline = useMemo(() => computeDigestHeadline(summary), [summary]);

  if (!cid) return null;

  return (
    <section
      aria-label="Daily digest"
      className="flex flex-col gap-3 rounded-xl border border-border/60 bg-background/40 p-4"
    >
      <header className="flex flex-wrap items-baseline gap-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground/80">
          Today
        </span>
        <span className="text-[12px] text-muted-foreground/60">
          {new Date().toLocaleDateString(undefined, {
            weekday: "long",
            month: "short",
            day: "numeric",
          })}
        </span>
      </header>

      <h2 className="numeric text-[12.5px] font-normal tracking-tight text-foreground/65">{headline}</h2>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map((s) => {
          const DIcon = s.delta != null ? deltaIcon(s.delta) : null;
          const dColor = s.delta != null ? deltaColor(s.delta) : "";
          return (
            <div
              key={s.key}
              className="flex flex-col gap-1 rounded-lg border border-border/35 bg-background/20 px-3 py-3"
            >
              <div className="flex items-baseline gap-1.5">
                <span className="numeric text-[17px] font-medium leading-none tracking-tight text-foreground/85">
                  {s.value}
                </span>
                {DIcon && (
                  <DIcon className={cn("h-3 w-3", dColor)} aria-label={s.deltaLabel} />
                )}
              </div>
              <span className="text-[11px] font-normal text-foreground/65">{s.label}</span>
              {s.hint && (
                <span className="text-[10px] text-muted-foreground/50 truncate">{s.hint}</span>
              )}
              {s.deltaLabel && (
                <span className={cn("numeric text-[10px] font-mono", dColor)}>
                  {s.deltaLabel}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <footer className="flex flex-wrap items-center gap-3 border-t border-border/30 pt-2.5 text-[11px] text-muted-foreground/70">
        <Link
          to="/activity"
          className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
        >
          <Clock className="h-3 w-3" />
          <span>Full activity log</span>
        </Link>
        <Link
          to="/agents"
          className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
        >
          <CircleCheck className="h-3 w-3" />
          <span>Agent runs</span>
        </Link>
        <Link
          to="/costs"
          className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
        >
          <DollarSign className="h-3 w-3" />
          <span>Cost detail</span>
        </Link>
        {summary.todayFail > 0 && (
          <Link
            to="/inbox/unread"
            className="inline-flex items-center gap-1 text-rose-400/75 hover:text-rose-400 transition-colors"
          >
            <CircleAlert className="h-3 w-3" />
            <span>{summary.todayFail} failed run{summary.todayFail === 1 ? "" : "s"}</span>
          </Link>
        )}
      </footer>
    </section>
  );
}
