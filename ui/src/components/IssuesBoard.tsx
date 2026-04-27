import { useMemo, useState } from "react";
import { Link } from "@/lib/router";
import { StatusIcon } from "./StatusIcon";
import { Identity } from "./Identity";
import { timeAgo } from "../lib/timeAgo";
import { cn } from "../lib/utils";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { Issue, Agent, Project } from "@paperclipai/shared";

export type BoardGroupBy = "none" | "assignee" | "priority" | "project";

type BoardColumn = {
  id: string;
  label: string;
  match: (status: string) => boolean;
  dotClass: string;
  accentClass: string;
};

const COLUMNS: BoardColumn[] = [
  {
    id: "needs-review",
    label: "Needs Review",
    match: (s) => s === "in_review" || s === "awaiting_approval",
    dotClass: "bg-amber-400/70",
    accentClass: "text-foreground/65",
  },
  {
    id: "in-progress",
    label: "In Progress",
    match: (s) => s === "in_progress",
    dotClass: "bg-sky-400/70",
    accentClass: "text-foreground/65",
  },
  {
    id: "queued",
    label: "Queued",
    match: (s) => s === "todo" || s === "backlog",
    dotClass: "bg-muted-foreground/30",
    accentClass: "text-foreground/55",
  },
  {
    id: "blocked",
    label: "Blocked",
    match: (s) => s === "blocked",
    dotClass: "bg-rose-400/75",
    accentClass: "text-foreground/65",
  },
  {
    id: "completed",
    label: "Completed",
    match: (s) => s === "done" || s === "cancelled",
    dotClass: "bg-emerald-400/70",
    accentClass: "text-foreground/65",
  },
];

const PRIORITY_ICON: Record<string, string> = {
  urgent: "↑↑",
  high: "↑",
  medium: "→",
  low: "↓",
};

const PRIORITY_CLASS: Record<string, string> = {
  urgent: "text-rose-400/80",
  high: "text-amber-400/75",
  medium: "text-muted-foreground/65",
  low: "text-muted-foreground/45",
};

interface IssuesBoardProps {
  issues: Issue[];
  agents: Agent[] | undefined;
  projects?: Project[];
  liveIssueIds: Set<string>;
  issueLinkState: unknown;
  basePath?: string;
  /**
   * When set, rows split into horizontal swimlanes per group value. Each
   * swimlane is collapsible and shows per-column counts. Defaults to "none".
   */
  groupBy?: BoardGroupBy;
  /**
   * Optional inline-edit callback. When set, clicking the status circle on
   * a card opens a popover with status options instead of being a no-op.
   */
  onChangeStatus?: (issueId: string, next: string) => void;
}

function prettyPriority(p: string | null | undefined): string {
  if (!p) return "No priority";
  return p.charAt(0).toUpperCase() + p.slice(1);
}

/**
 * Kanban-style view for /:prefix/issues. Five columns driven by issue status,
 * cards rendered in a fixed 140px min-height so each column reads as a stack
 * of equal-height tiles. Pairs with `IssuesList` via the view toggle on
 * `Issues.tsx`.
 */
function IssueCard({
  issue,
  agentById,
  liveIssueIds,
  issueLinkState,
  basePath,
  onChangeStatus,
}: {
  issue: Issue;
  agentById: Map<string, Agent>;
  liveIssueIds: Set<string>;
  issueLinkState: unknown;
  basePath: string;
  onChangeStatus?: (issueId: string, next: string) => void;
}) {
  const assignee = issue.assigneeAgentId ? agentById.get(issue.assigneeAgentId) : undefined;
  const isLive = liveIssueIds.has(issue.id);
  const priorityIcon = PRIORITY_ICON[issue.priority ?? ""] ?? "";
  const priorityClass = PRIORITY_CLASS[issue.priority ?? ""] ?? "text-muted-foreground/40";
  const issuePathId = issue.identifier ?? issue.id;
  return (
    <Link
      to={`${basePath}/${issuePathId}`}
      state={issueLinkState as any}
      className={cn(
        "group relative flex min-h-[96px] flex-col gap-2 rounded-lg border border-border/60 bg-background/80 p-2.5 text-sm no-underline text-inherit transition-colors",
        "hover:border-border hover:bg-white/[0.02]",
        isLive && "border-emerald-400/35",
      )}
    >
      <div className="flex items-start gap-2">
        <span
          onClick={onChangeStatus ? (e) => { e.preventDefault(); e.stopPropagation(); } : undefined}
          className="shrink-0"
        >
          <StatusIcon
            status={issue.status}
            onChange={onChangeStatus ? (s) => onChangeStatus(issue.id, s) : undefined}
          />
        </span>
        <span className="line-clamp-2 flex-1 text-[13px] leading-snug text-foreground">
          {issue.title}
        </span>
      </div>
      <div className="mt-auto flex items-center gap-2 text-[11px] text-muted-foreground">
        <span className="numeric font-mono tracking-tight text-muted-foreground/80">
          {issue.identifier ?? issue.id.slice(0, 8)}
        </span>
        {priorityIcon && (
          <span className={cn("font-mono", priorityClass)} aria-label={`Priority ${issue.priority ?? "unknown"}`}>
            {priorityIcon}
          </span>
        )}
        {isLive && (
          <span className="inline-flex items-center gap-1 text-emerald-400/85">
            <span className="inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400/80" />
            <span className="numeric">live</span>
          </span>
        )}
        <span className="ml-auto flex items-center gap-1.5">
          {assignee ? (
            <Identity name={assignee.name} size="sm" className="[&>span:last-child]:hidden" />
          ) : (
            <span
              className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-dashed border-border/70 text-[8px] text-muted-foreground/50"
              title="Unassigned"
              aria-label="Unassigned"
            >
              —
            </span>
          )}
          <span className="numeric text-muted-foreground/70">{timeAgo(issue.updatedAt)}</span>
        </span>
      </div>
    </Link>
  );
}

function issueSwimlaneKey(issue: Issue, groupBy: BoardGroupBy): { key: string; label: string } {
  switch (groupBy) {
    case "assignee":
      return {
        key: issue.assigneeAgentId ?? issue.assigneeUserId ?? "__unassigned__",
        label: "",
      };
    case "priority":
      return { key: issue.priority ?? "__none__", label: prettyPriority(issue.priority) };
    case "project":
      return { key: issue.projectId ?? "__none__", label: "" };
    default:
      return { key: "__all__", label: "All" };
  }
}

export function IssuesBoard({
  issues,
  agents,
  projects,
  liveIssueIds,
  issueLinkState,
  basePath = "/issues",
  groupBy = "none",
  onChangeStatus,
}: IssuesBoardProps) {
  const agentById = useMemo(() => {
    const map = new Map<string, Agent>();
    for (const a of agents ?? []) map.set(a.id, a);
    return map;
  }, [agents]);
  const projectById = useMemo(() => {
    const map = new Map<string, Project>();
    for (const p of projects ?? []) map.set(p.id, p);
    return map;
  }, [projects]);

  const sortedIssues = useMemo(
    () =>
      [...issues].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      ),
    [issues],
  );

  // Single-level column bucketing (no swimlanes).
  const columnBuckets = useMemo(() => {
    const map: Record<string, Issue[]> = {};
    for (const col of COLUMNS) map[col.id] = [];
    for (const issue of sortedIssues) {
      const col = COLUMNS.find((c) => c.match(issue.status));
      if (col) map[col.id].push(issue);
    }
    return map;
  }, [sortedIssues]);

  // Two-level bucketing: swimlane (row) → column → items.
  const swimlanes = useMemo(() => {
    if (groupBy === "none") return null;
    type Lane = {
      key: string;
      label: string;
      order: number;
      columns: Record<string, Issue[]>;
      total: number;
    };
    const laneByKey = new Map<string, Lane>();
    const assigneeOrder = new Map<string, number>();
    (agents ?? []).forEach((a, idx) => assigneeOrder.set(a.id, idx));
    const priorityRank: Record<string, number> = {
      urgent: 0,
      high: 1,
      medium: 2,
      low: 3,
    };
    for (const issue of sortedIssues) {
      const { key } = issueSwimlaneKey(issue, groupBy);
      let lane = laneByKey.get(key);
      if (!lane) {
        let label: string;
        let order = 100;
        switch (groupBy) {
          case "assignee": {
            const id = issue.assigneeAgentId ?? issue.assigneeUserId;
            const agent = id ? agentById.get(id) : undefined;
            label = agent?.name ?? issue.assigneeUserId ?? "Unassigned";
            order = agent ? assigneeOrder.get(agent.id) ?? 50 : 999;
            break;
          }
          case "priority":
            label = prettyPriority(issue.priority);
            order = priorityRank[issue.priority ?? ""] ?? 99;
            break;
          case "project": {
            const pid = issue.projectId;
            const project = pid ? projectById.get(pid) : undefined;
            label = project?.name ?? "No project";
            order = project ? 10 : 999;
            break;
          }
          default:
            label = "All";
        }
        const cols: Record<string, Issue[]> = {};
        for (const c of COLUMNS) cols[c.id] = [];
        lane = { key, label, order, columns: cols, total: 0 };
        laneByKey.set(key, lane);
      }
      const col = COLUMNS.find((c) => c.match(issue.status));
      if (col) {
        lane.columns[col.id].push(issue);
        lane.total += 1;
      }
    }
    return Array.from(laneByKey.values()).sort((a, b) => a.order - b.order);
  }, [groupBy, sortedIssues, agents, agentById, projectById]);

  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const toggleLane = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const columnHeaderRow = (
    <div className="sticky top-0 z-10 flex gap-3 bg-background/95 px-1 pb-2 backdrop-blur">
      {COLUMNS.map((col) => (
        <div key={col.id} className="flex w-[260px] shrink-0 items-center gap-2 px-2">
          <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", col.dotClass)} />
          <span className={cn("text-[10px] font-medium uppercase tracking-widest font-mono", col.accentClass)}>
            {col.label}
          </span>
          <span className="numeric ml-auto text-[10px] font-mono text-muted-foreground/50">
            {(swimlanes
              ? swimlanes.reduce((sum, lane) => sum + lane.columns[col.id].length, 0)
              : columnBuckets[col.id].length) || 0}
          </span>
        </div>
      ))}
    </div>
  );

  // Single-level (no group-by) render.
  if (!swimlanes) {
    return (
      <div className="flex h-full min-h-0 flex-1 gap-3 overflow-x-auto pb-4">
        {COLUMNS.map((col) => {
          const items = columnBuckets[col.id] ?? [];
          return (
            <section
              key={col.id}
              aria-label={col.label}
              className="flex w-[260px] shrink-0 flex-col rounded-xl border border-border/60 bg-background/40"
            >
              <header className="flex items-center gap-2 border-b border-border/40 px-3 py-2.5">
                <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", col.dotClass)} />
                <span className={cn("text-[10px] font-medium uppercase tracking-widest font-mono", col.accentClass)}>
                  {col.label}
                </span>
                <span className="numeric ml-auto text-[10px] font-mono text-muted-foreground/50">
                  {items.length}
                </span>
              </header>
              <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-2">
                {items.length === 0 ? (
                  <div className="flex min-h-[80px] items-center justify-center text-[11px] italic text-muted-foreground/40">
                    Empty
                  </div>
                ) : (
                  items.map((issue) => (
                    <IssueCard
                      key={issue.id}
                      issue={issue}
                      agentById={agentById}
                      liveIssueIds={liveIssueIds}
                      issueLinkState={issueLinkState}
                      basePath={basePath}
                      onChangeStatus={onChangeStatus}
                    />
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>
    );
  }

  // Swimlanes: sticky column headers, then one row per lane.
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-x-auto overflow-y-auto pb-4">
      {columnHeaderRow}
      <div className="flex flex-col gap-4">
        {swimlanes.map((lane) => {
          const isCollapsed = collapsed.has(lane.key);
          return (
            <section key={lane.key} aria-label={`Swimlane ${lane.label}`} className="flex flex-col gap-2">
              <header className="sticky left-0 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleLane(lane.key)}
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-white/[0.04] hover:text-foreground"
                  aria-expanded={!isCollapsed}
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                  <span className="text-foreground">{lane.label}</span>
                  <span className="numeric text-muted-foreground/60 tabular-nums">
                    {lane.total}
                  </span>
                </button>
                <span className="ml-1 flex-1 border-t border-border/30" />
              </header>
              {!isCollapsed && (
                <div className="flex gap-3 px-1">
                  {COLUMNS.map((col) => {
                    const items = lane.columns[col.id] ?? [];
                    return (
                      <div
                        key={col.id}
                        className="flex w-[260px] shrink-0 flex-col gap-2 rounded-xl border border-border/40 bg-background/30 p-2"
                      >
                        {items.length === 0 ? (
                          <div className="flex min-h-[60px] items-center justify-center text-[10px] italic text-muted-foreground/40">
                            —
                          </div>
                        ) : (
                          items.map((issue) => (
                            <IssueCard
                              key={issue.id}
                              issue={issue}
                              agentById={agentById}
                              liveIssueIds={liveIssueIds}
                              issueLinkState={issueLinkState}
                              basePath={basePath}
                            />
                          ))
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
