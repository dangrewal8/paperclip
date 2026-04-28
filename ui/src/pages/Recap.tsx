import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/lib/router";
import { CheckCircle2, ArrowRight, BookOpenCheck } from "lucide-react";
import { issuesApi } from "../api/issues";
import { activityApi } from "../api/activity";
import { agentsApi } from "../api/agents";
import { projectsApi } from "../api/projects";
import { queryKeys } from "../lib/queryKeys";
import { useCompany } from "../context/CompanyContext";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import { SegmentedControl } from "../components/SegmentedControl";
import { StatusBadge } from "../components/StatusBadge";
import { timeAgo } from "../lib/timeAgo";
import { cn } from "../lib/utils";
import type { Issue, Agent, Project } from "@paperclipai/shared";
import {
  type Period,
  PERIOD_LABEL,
  CLOSED_STATUSES,
  bucketByPeriod,
  isWithinPeriod,
  pickSummaryFromActivity,
} from "../lib/recap";

function HeroSummary({
  count,
  byAgent,
  byProject,
  period,
  doneCount,
  cancelledCount,
}: {
  count: number;
  byAgent: Array<{ name: string; count: number }>;
  byProject: Array<{ name: string; count: number }>;
  period: Period;
  doneCount: number;
  cancelledCount: number;
}) {
  const headline = (() => {
    if (count === 0) return `Nothing closed yet — ${PERIOD_LABEL[period].toLowerCase()}.`;
    if (count === 1) return `1 issue closed ${PERIOD_LABEL[period].toLowerCase()}.`;
    return `${count} issues closed ${PERIOD_LABEL[period].toLowerCase()}.`;
  })();

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border/60 bg-background/40 p-4">
      <header className="flex flex-wrap items-baseline gap-2">
        <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/70">
          Recap · {PERIOD_LABEL[period]}
        </span>
      </header>
      <h1 className="text-[18px] font-medium tracking-tight text-foreground/90">{headline}</h1>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="flex flex-col gap-0.5 rounded-lg border border-border/60 bg-background/30 px-3 py-2.5">
          <span className="numeric text-[18px] font-medium leading-none tracking-tight text-foreground">
            {count}
          </span>
          <span className="text-[12px] font-medium text-foreground/85">Closed</span>
          <span className="text-[10.5px] text-muted-foreground/60">
            {doneCount} done · {cancelledCount} cancelled
          </span>
        </div>
        <div className="flex flex-col gap-0.5 rounded-lg border border-border/60 bg-background/30 px-3 py-2.5">
          <span className="numeric text-[18px] font-medium leading-none tracking-tight text-foreground">
            {byAgent.length}
          </span>
          <span className="text-[12px] font-medium text-foreground/85">Agents shipped</span>
          <span className="text-[10.5px] text-muted-foreground/60 truncate">
            {byAgent.length > 0
              ? `Top: ${byAgent[0]?.name} · ${byAgent[0]?.count}`
              : "no closures yet"}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 rounded-lg border border-border/60 bg-background/30 px-3 py-2.5">
          <span className="numeric text-[18px] font-medium leading-none tracking-tight text-foreground">
            {byProject.length}
          </span>
          <span className="text-[12px] font-medium text-foreground/85">Projects touched</span>
          <span className="text-[10.5px] text-muted-foreground/60 truncate">
            {byProject.length > 0
              ? `Top: ${byProject[0]?.name} · ${byProject[0]?.count}`
              : "—"}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 rounded-lg border border-border/60 bg-background/30 px-3 py-2.5">
          <span className="numeric text-[18px] font-medium leading-none tracking-tight text-foreground">
            {count > 0 ? `~${Math.max(1, Math.round(count * 0.4))}h` : "—"}
          </span>
          <span className="text-[12px] font-medium text-foreground/85">Time saved</span>
          <span className="text-[10.5px] text-muted-foreground/60">est. vs manual</span>
        </div>
      </div>
    </section>
  );
}

function RecapCard({
  issue,
  agentMap,
  projectMap,
  snippet,
}: {
  issue: Issue & { closedAt?: string | null };
  agentMap: Map<string, Agent>;
  projectMap: Map<string, Project>;
  snippet: string | null;
}) {
  const closedBy = issue.assigneeAgentId ? agentMap.get(issue.assigneeAgentId) : undefined;
  const project = issue.projectId ? projectMap.get(issue.projectId) : undefined;
  const closedTimeIso = issue.closedAt ?? issue.updatedAt;
  const issuePathId = issue.identifier ?? issue.id;

  return (
    <Link
      to={`/issues/${issuePathId}`}
      className={cn(
        "group flex flex-col gap-2 rounded-lg border border-border/60 bg-background/30 px-4 py-3 text-sm no-underline text-inherit transition-colors",
        "hover:border-border hover:bg-white/[0.03]",
      )}
    >
      <header className="flex items-baseline gap-2">
        <span className="numeric font-mono text-[11px] tabular-nums text-muted-foreground/80">
          {issue.identifier ?? issue.id.slice(0, 8)}
        </span>
        <span className="flex-1 truncate text-[13px] font-medium leading-snug text-foreground">
          {issue.title}
        </span>
        <StatusBadge status={issue.status} />
      </header>
      {snippet && (
        <p className="line-clamp-2 text-[12px] leading-[1.55] text-muted-foreground/85">
          {snippet}
        </p>
      )}
      <footer className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground/70">
        {closedBy && (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/[0.06] text-[8px] font-semibold uppercase">
              {closedBy.name
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0])
                .join("")}
            </span>
            <span className="text-foreground/85">{closedBy.name}</span>
          </span>
        )}
        {project && (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: project.color ?? "var(--muted-foreground)" }}
            />
            <span className="truncate max-w-[160px]">{project.name}</span>
          </span>
        )}
        {closedTimeIso && (
          <span className="numeric ml-auto">{timeAgo(closedTimeIso)}</span>
        )}
        <ArrowRight className="h-3 w-3 text-muted-foreground/30 transition-colors group-hover:text-muted-foreground/70" />
      </footer>
    </Link>
  );
}

function RecapSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="flex h-[88px] flex-col gap-2 rounded-lg border border-border/40 bg-background/20 px-4 py-3"
        >
          <div className="flex items-baseline gap-2">
            <div className="h-3 w-16 rounded bg-white/[0.04]" />
            <div className="h-3 flex-1 rounded bg-white/[0.04]" />
            <div className="h-3 w-12 rounded bg-white/[0.04]" />
          </div>
          <div className="h-2.5 w-3/4 rounded bg-white/[0.03]" />
          <div className="h-2.5 w-1/2 rounded bg-white/[0.03]" />
        </div>
      ))}
    </div>
  );
}

export function Recap() {
  const { selectedCompanyId } = useCompany();
  const { setBreadcrumbs } = useBreadcrumbs();
  const cid = selectedCompanyId;

  useEffect(() => {
    setBreadcrumbs([{ label: "Recap" }]);
  }, [setBreadcrumbs]);

  const [period, setPeriod] = useState<Period>("week");

  const { data: issues, isLoading: issuesLoading } = useQuery({
    queryKey: queryKeys.issues.list(cid!),
    queryFn: () => issuesApi.list(cid!),
    enabled: !!cid,
  });

  const { data: activity } = useQuery({
    queryKey: queryKeys.activity(cid!),
    queryFn: () => activityApi.list(cid!),
    enabled: !!cid,
  });

  const { data: agents } = useQuery({
    queryKey: queryKeys.agents.list(cid!),
    queryFn: () => agentsApi.list(cid!),
    enabled: !!cid,
  });

  const { data: projects } = useQuery({
    queryKey: queryKeys.projects.list(cid!),
    queryFn: () => projectsApi.list(cid!),
    enabled: !!cid,
  });

  const agentMap = useMemo(() => {
    const m = new Map<string, Agent>();
    for (const a of agents ?? []) m.set(a.id, a);
    return m;
  }, [agents]);

  const projectMap = useMemo(() => {
    const m = new Map<string, Project>();
    for (const p of projects ?? []) m.set(p.id, p);
    return m;
  }, [projects]);

  const enriched = useMemo(() => {
    if (!issues) return [] as Array<Issue & { closedAt?: string | null; snippet?: string | null }>;
    const closedIssues = issues.filter((i) => CLOSED_STATUSES.has(i.status));
    const enriched = closedIssues.map((i) => {
      const { snippet, closedAt } = pickSummaryFromActivity(i.id, activity);
      const updatedAtIso = i.updatedAt instanceof Date ? i.updatedAt.toISOString() : i.updatedAt;
      return { ...i, closedAt: closedAt ?? updatedAtIso, snippet: snippet ?? null };
    });
    // filter by period
    const filtered = enriched.filter((i) => isWithinPeriod(i.closedAt ?? i.updatedAt, period));
    // sort newest-first
    filtered.sort((a, b) => {
      const at = new Date(a.closedAt ?? a.updatedAt).getTime();
      const bt = new Date(b.closedAt ?? b.updatedAt).getTime();
      return bt - at;
    });
    return filtered;
  }, [issues, activity, period]);

  const summary = useMemo(() => {
    const byAgentMap = new Map<string, number>();
    const byProjectMap = new Map<string, number>();
    let doneCount = 0;
    let cancelledCount = 0;
    for (const i of enriched) {
      if (i.status === "done") doneCount += 1;
      else if (i.status === "cancelled") cancelledCount += 1;
      const aid = i.assigneeAgentId ?? null;
      if (aid) byAgentMap.set(aid, (byAgentMap.get(aid) ?? 0) + 1);
      const pid = i.projectId ?? null;
      if (pid) byProjectMap.set(pid, (byProjectMap.get(pid) ?? 0) + 1);
    }
    const byAgent = [...byAgentMap.entries()]
      .map(([id, count]) => ({ name: agentMap.get(id)?.name ?? "Agent", count }))
      .sort((a, b) => b.count - a.count);
    const byProject = [...byProjectMap.entries()]
      .map(([id, count]) => ({ name: projectMap.get(id)?.name ?? "Project", count }))
      .sort((a, b) => b.count - a.count);
    return { count: enriched.length, byAgent, byProject, doneCount, cancelledCount };
  }, [enriched, agentMap, projectMap]);

  const sections = useMemo(() => bucketByPeriod(enriched), [enriched]);

  const periodOptions = [
    { value: "today", label: "Today" },
    { value: "week", label: "Week" },
    { value: "month", label: "Month" },
    { value: "all", label: "All" },
  ] as const;

  return (
    <div className="space-y-5">
      <HeroSummary
        count={summary.count}
        byAgent={summary.byAgent}
        byProject={summary.byProject}
        period={period}
        doneCount={summary.doneCount}
        cancelledCount={summary.cancelledCount}
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/70">
            Period
          </span>
          <SegmentedControl<Period>
            value={period}
            onChange={setPeriod}
            ariaLabel="Recap period"
            options={periodOptions as unknown as { value: Period; label: string }[]}
          />
        </div>
        <span className="text-[11px] text-muted-foreground/60">
          <BookOpenCheck className="-mt-0.5 mr-1 inline h-3 w-3" />
          summaries from latest agent comment per issue
        </span>
      </div>

      {issuesLoading ? (
        <RecapSkeleton />
      ) : sections.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-border/60 bg-background/30 py-16 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-border/60 bg-background/40">
            <CheckCircle2 className="h-4 w-4 text-muted-foreground/60" />
          </div>
          <p className="text-[14px] font-medium text-foreground/90">
            Nothing closed in this window
          </p>
          <p className="max-w-sm text-[12px] text-muted-foreground">
            Try widening the period above. Closed issues automatically appear here with
            the latest agent comment as a one-glance summary.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {sections.map((section) => (
            <section key={section.key} className="flex flex-col gap-2">
              <header className="flex items-center gap-2 border-b border-border/30 pb-1.5">
                <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                  {section.label}
                </span>
                <span className="numeric text-[11px] font-mono text-muted-foreground/60">
                  {section.items.length}
                </span>
              </header>
              <div className="flex flex-col gap-2">
                {section.items.map((issue) => (
                  <RecapCard
                    key={issue.id}
                    issue={issue}
                    agentMap={agentMap}
                    projectMap={projectMap}
                    snippet={(issue as { snippet?: string | null }).snippet ?? null}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
