import { useMemo } from "react";
import { Link } from "@/lib/router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CircleDot,
  Eye,
  Activity,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { issuesApi } from "../api/issues";
import { heartbeatsApi } from "../api/heartbeats";
import { approvalsApi } from "../api/approvals";
import { queryKeys } from "../lib/queryKeys";
import { useCompany } from "../context/CompanyContext";
import { cn } from "../lib/utils";
import { timeAgo } from "../lib/timeAgo";
import { toneDot, type Tone } from "../lib/status-colors";

interface ActionTile {
  key: string;
  label: string;
  count: number;
  hint?: string;
  href: string;
  icon: typeof CircleDot;
  tone: Tone;
}

/**
 * "What's next" ribbon — Linear-style triage banner that gives the operator
 * a one-glance read on (a) what agents are doing right now and (b) the
 * next things that need their attention. Each tile is a deep link into the
 * filtered view so a click on "3 blocked" jumps to those 3 issues.
 *
 * Data sources are existing paperclip APIs, no new endpoints — this is
 * purely a presentation layer over data the rest of the app already fetches.
 */
export function NextActionsPanel({ companyPrefix }: { companyPrefix?: string | null }) {
  const { selectedCompanyId } = useCompany();
  const cid = selectedCompanyId;
  const prefix = companyPrefix ?? "";

  const { data: liveRuns } = useQuery({
    queryKey: queryKeys.liveRuns(cid!),
    queryFn: () => heartbeatsApi.liveRunsForCompany(cid!),
    enabled: !!cid,
    refetchInterval: 5000,
  });

  const { data: issues } = useQuery({
    queryKey: queryKeys.issues.list(cid!),
    queryFn: () => issuesApi.list(cid!),
    enabled: !!cid,
  });

  const { data: approvals } = useQuery({
    queryKey: queryKeys.approvals.list(cid!),
    queryFn: () => approvalsApi.list(cid!),
    enabled: !!cid,
  });

  const summary = useMemo(() => {
    const liveByAgent = new Map<string, { name: string; count: number }>();
    for (const r of liveRuns ?? []) {
      if (r.status !== "running") continue;
      const cur = liveByAgent.get(r.agentId) ?? { name: r.agentName, count: 0 };
      cur.count += 1;
      liveByAgent.set(r.agentId, cur);
    }
    const liveAgentCount = liveByAgent.size;
    const liveRunCount = (liveRuns ?? []).filter((r) => r.status === "running").length;
    const queuedRunCount = (liveRuns ?? []).filter((r) => r.status === "queued").length;

    const i = issues ?? [];
    const blocked = i.filter((x) => x.status === "blocked");
    const inReview = i.filter((x) => x.status === "in_review");
    const inProgress = i.filter((x) => x.status === "in_progress");
    const todo = i.filter((x) => x.status === "todo");
    const done = i.filter((x) => x.status === "done");
    const pendingApprovals = (approvals ?? []).filter((a) =>
      ["pending", "pending_approval", "revision_requested"].includes(a.status),
    );

    const newest = [...inProgress, ...inReview, ...blocked].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )[0];

    return {
      liveAgentCount,
      liveRunCount,
      queuedRunCount,
      blocked: blocked.length,
      inReview: inReview.length,
      inProgress: inProgress.length,
      todo: todo.length,
      done: done.length,
      pendingApprovals: pendingApprovals.length,
      newestIssue: newest,
    };
  }, [liveRuns, issues, approvals]);

  const issuesBase = prefix ? `/${prefix}/issues` : "/issues";

  const tiles: ActionTile[] = useMemo(() => [
    {
      key: "blocked",
      label: "Blocked",
      count: summary.blocked,
      hint: "needs your attention",
      href: `${issuesBase}?status=blocked`,
      icon: AlertTriangle,
      tone: summary.blocked > 0 ? "danger" : "muted",
    },
    {
      key: "review",
      label: "In review",
      count: summary.inReview,
      hint: "waiting on you",
      href: `${issuesBase}?status=in_review`,
      icon: Eye,
      tone: summary.inReview > 0 ? "warn" : "muted",
    },
    {
      key: "approvals",
      label: "Approvals",
      count: summary.pendingApprovals,
      hint: "pending sign-off",
      href: `/approvals`,
      icon: CheckCircle2,
      tone: summary.pendingApprovals > 0 ? "warn" : "muted",
    },
    {
      key: "in-progress",
      label: "In progress",
      count: summary.inProgress,
      hint: "agents working",
      href: `${issuesBase}?status=in_progress`,
      icon: Activity,
      tone: summary.inProgress > 0 ? "active" : "muted",
    },
    {
      key: "todo",
      label: "Queued",
      count: summary.todo,
      hint: "ready to start",
      href: `${issuesBase}?status=todo`,
      icon: CircleDot,
      tone: summary.todo > 0 ? "ok" : "muted",
    },
  ], [summary, issuesBase]);

  // Headline copy — neutral inventory of non-zero counts, not a directive.
  const headline = useMemo(() => {
    const parts: string[] = [];
    if (summary.blocked > 0) parts.push(`${summary.blocked} blocked`);
    if (summary.pendingApprovals > 0) parts.push(`${summary.pendingApprovals} awaiting approval`);
    if (summary.inReview > 0) parts.push(`${summary.inReview} in review`);
    if (summary.inProgress > 0) parts.push(`${summary.inProgress} in flight`);
    if (summary.todo > 0) parts.push(`${summary.todo} queued`);
    if (parts.length === 0) return "All clear.";
    return parts.join(" · ");
  }, [summary]);

  if (!cid) return null;

  return (
    <section
      aria-label="Next actions"
      className="flex flex-col gap-3 rounded-xl border border-border/40 bg-background/30 p-4"
    >
      <header className="flex flex-wrap items-baseline gap-2">
        <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/70">
          What's next
        </span>
        {summary.liveRunCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground/75">
            <span className="relative inline-flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/30 opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400/80" />
            </span>
            <span className="numeric">
              {summary.liveAgentCount} agent{summary.liveAgentCount === 1 ? "" : "s"} live ·{" "}
              {summary.liveRunCount} run{summary.liveRunCount === 1 ? "" : "s"}
              {summary.queuedRunCount > 0 ? ` · ${summary.queuedRunCount} queued` : ""}
            </span>
          </span>
        ) : (
          <span className="text-[11px] text-muted-foreground/55">idle</span>
        )}
      </header>

      <h2 className="numeric text-[12.5px] font-normal tracking-tight text-foreground/65">{headline}</h2>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.key}
              to={tile.href}
              className="group flex items-center gap-2.5 rounded-lg border border-border/35 bg-background/20 px-3 py-2.5 text-sm no-underline text-inherit transition-colors hover:border-border/55 hover:bg-white/[0.02]"
            >
              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", toneDot[tile.tone])} />
              <span className="flex flex-1 flex-col gap-0.5 min-w-0">
                <span className="flex items-baseline gap-1.5">
                  <span className="numeric text-[15px] font-medium leading-none tracking-tight text-foreground/85">
                    {tile.count}
                  </span>
                  <span className="text-[11px] font-normal text-foreground/65">{tile.label}</span>
                </span>
                {tile.hint && (
                  <span className="text-[10px] text-muted-foreground/45 truncate">{tile.hint}</span>
                )}
              </span>
              <Icon className="h-3 w-3 text-muted-foreground/25 group-hover:text-muted-foreground/55" />
            </Link>
          );
        })}
      </div>

      {summary.newestIssue && (
        <footer className="flex items-center justify-between gap-2 border-t border-border/25 pt-2.5">
          <span className="flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground/75">
            <span className="text-muted-foreground/50">Most recent</span>
            <span className="numeric font-mono text-muted-foreground/65">
              {summary.newestIssue.identifier ?? summary.newestIssue.id.slice(0, 8)}
            </span>
            <span className="truncate text-foreground/80">{summary.newestIssue.title}</span>
            <span className="numeric text-muted-foreground/50">
              {timeAgo(summary.newestIssue.updatedAt)}
            </span>
          </span>
          <Link
            to={`${issuesBase}/${summary.newestIssue.identifier ?? summary.newestIssue.id}`}
            className="inline-flex items-center gap-1 rounded-md border border-border/35 px-2 py-1 text-[11px] text-muted-foreground/75 transition-colors hover:border-border/60 hover:text-foreground/90 hover:bg-white/[0.02]"
          >
            <span>Jump in</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </footer>
      )}
    </section>
  );
}
