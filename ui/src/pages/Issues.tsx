import { useEffect, useMemo, useCallback, useState, useRef } from "react";
import { useLocation, useSearchParams } from "@/lib/router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { issuesApi } from "../api/issues";
import { agentsApi } from "../api/agents";
import { projectsApi } from "../api/projects";
import { heartbeatsApi } from "../api/heartbeats";
import { useCompany } from "../context/CompanyContext";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import { collectLiveIssueIds } from "../lib/liveIssueIds";
import { queryKeys } from "../lib/queryKeys";
import { createIssueDetailLocationState } from "../lib/issueDetailBreadcrumb";
import { EmptyState } from "../components/EmptyState";
import { IssuesList } from "../components/IssuesList";
import { IssuesBoard } from "../components/IssuesBoard";
import { IssueRow } from "../components/IssueRow";
import { FilterChip, FilterChipRow } from "../components/FilterChip";
import { SegmentedControl } from "../components/SegmentedControl";
import { SavedViews } from "../components/SavedViews";
import { timeAgo } from "../lib/timeAgo";
import { Input } from "@/components/ui/input";
import { CircleDot, List, LayoutGrid, User, Flag, Folder, Activity, Search } from "lucide-react";
import type { Agent, Issue, Project } from "@paperclipai/shared";

const ISSUES_VIEW_MODE_KEY = "mv:issues-view-mode";
type IssuesViewMode = "list" | "board";
type GroupBy = "none" | "assignee" | "status" | "priority" | "project";

function readIssuesViewMode(): IssuesViewMode {
  if (typeof window === "undefined") return "list";
  const raw = window.localStorage.getItem(ISSUES_VIEW_MODE_KEY);
  return raw === "board" ? "board" : "list";
}

const WORKSPACE_FILTER_ISSUE_LIMIT = 1000;

export function buildIssuesSearchUrl(currentHref: string, search: string): string | null {
  const url = new URL(currentHref);
  const currentSearch = url.searchParams.get("q") ?? "";
  if (currentSearch === search) return null;

  if (search.length > 0) {
    url.searchParams.set("q", search);
  } else {
    url.searchParams.delete("q");
  }

  return `${url.pathname}${url.search}${url.hash}`;
}

function writeParam(key: string, value: string | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

function statusLabel(s: string): string {
  return s.replace(/_/g, " ");
}

function agentNameOf(agents: Agent[] | undefined, id: string | null | undefined): string | null {
  if (!id || !agents) return null;
  return agents.find((a) => a.id === id)?.name ?? null;
}

function projectNameOf(projects: Project[] | undefined, id: string | null | undefined): string | null {
  if (!id || !projects) return null;
  return projects.find((p) => p.id === id)?.name ?? null;
}

export function IssuesLegacy() {
  const { selectedCompanyId } = useCompany();
  const { setBreadcrumbs } = useBreadcrumbs();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const initialSearch = searchParams.get("q") ?? "";
  const participantAgentId = searchParams.get("participantAgentId") ?? undefined;

  // URL-driven filter + group state
  const statusFilter = searchParams.get("status") ?? null;
  const priorityFilter = searchParams.get("priority") ?? null;
  const assigneeFilter = searchParams.get("assignee") ?? null;
  const projectFilter = searchParams.get("project") ?? null;
  const workspaceIdFilter = searchParams.get("workspaceId") ?? null;
  const groupBy = ((): GroupBy => {
    const g = searchParams.get("group");
    if (g === "assignee" || g === "status" || g === "priority" || g === "project") return g;
    return "none";
  })();

  const [, setRev] = useState(0);
  const bump = () => setRev((n) => n + 1);

  const [groupedSearchDraft, setGroupedSearchDraft] = useState(initialSearch);
  const [groupedSearch, setGroupedSearch] = useState(initialSearch);
  const groupedSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearchChange = useCallback((search: string) => {
    const nextUrl = buildIssuesSearchUrl(window.location.href, search);
    if (!nextUrl) return;
    window.history.replaceState(window.history.state, "", nextUrl);
  }, []);

  const handleGroupedSearchInput = useCallback((value: string) => {
    setGroupedSearchDraft(value);
    if (groupedSearchTimerRef.current) clearTimeout(groupedSearchTimerRef.current);
    groupedSearchTimerRef.current = setTimeout(() => {
      setGroupedSearch(value);
      handleSearchChange(value);
    }, 250);
  }, [handleSearchChange]);

  const { data: agents } = useQuery({
    queryKey: queryKeys.agents.list(selectedCompanyId!),
    queryFn: () => agentsApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId,
  });

  const { data: projects } = useQuery({
    queryKey: queryKeys.projects.list(selectedCompanyId!),
    queryFn: () => projectsApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId,
  });

  const { data: liveRuns } = useQuery({
    queryKey: queryKeys.liveRuns(selectedCompanyId!),
    queryFn: () => heartbeatsApi.liveRunsForCompany(selectedCompanyId!),
    enabled: !!selectedCompanyId,
    refetchInterval: 5000,
  });

  const liveIssueIds = useMemo(() => collectLiveIssueIds(liveRuns), [liveRuns]);

  const issueLinkState = useMemo(
    () =>
      createIssueDetailLocationState(
        "Issues",
        `${location.pathname}${location.search}${location.hash}`,
        "issues",
      ),
    [location.pathname, location.search, location.hash],
  );

  useEffect(() => {
    setBreadcrumbs([{ label: "Issues" }]);
  }, [setBreadcrumbs]);

  const { data: issues, isLoading, error } = useQuery({
    queryKey: [
      ...queryKeys.issues.list(selectedCompanyId!),
      "participant-agent",
      participantAgentId ?? "__all__",
      "workspace",
      workspaceIdFilter ?? "__all__",
      "with-routine-executions",
    ],
    queryFn: () => issuesApi.list(selectedCompanyId!, {
      participantAgentId,
      workspaceId: workspaceIdFilter ?? undefined,
      includeRoutineExecutions: true,
      ...(workspaceIdFilter ? { limit: WORKSPACE_FILTER_ISSUE_LIMIT } : {}),
    }),
    enabled: !!selectedCompanyId,
  });

  const updateIssue = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      issuesApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.issues.list(selectedCompanyId!) });
    },
  });

  const handleStatusChange = useCallback(
    (id: string, next: string) => updateIssue.mutate({ id, data: { status: next } }),
    [updateIssue],
  );
  const handleUpdateIssue = useCallback(
    (id: string, data: Record<string, unknown>) => updateIssue.mutate({ id, data }),
    [updateIssue],
  );

  const [viewMode, setViewMode] = useState<IssuesViewMode>(readIssuesViewMode);
  const handleSetViewMode = useCallback((mode: IssuesViewMode) => {
    setViewMode(mode);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ISSUES_VIEW_MODE_KEY, mode);
    }
  }, []);

  const filteredIssues = useMemo(() => {
    const rows = issues ?? [];
    return rows.filter((i: Issue) => {
      if (statusFilter && i.status !== statusFilter) return false;
      if (priorityFilter && i.priority !== priorityFilter) return false;
      if (assigneeFilter && i.assigneeAgentId !== assigneeFilter && i.assigneeUserId !== assigneeFilter) return false;
      if (projectFilter && i.projectId !== projectFilter) return false;
      return true;
    });
  }, [issues, statusFilter, priorityFilter, assigneeFilter, projectFilter]);

  const setFilterParam = useCallback((key: string, value: string | null) => {
    writeParam(key, value);
    bump();
  }, []);

  const setGroupBy = useCallback((next: GroupBy) => {
    writeParam("group", next === "none" ? null : next);
    bump();
  }, []);

  const applySavedSearch = useCallback((search: string) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.search = search ? (search.startsWith("?") ? search : `?${search}`) : "";
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    bump();
  }, []);

  const viewToggle = (
    <SegmentedControl<IssuesViewMode>
      value={viewMode}
      onChange={handleSetViewMode}
      ariaLabel="View mode"
      options={[
        { value: "list", label: "List", icon: <List className="h-3 w-3" /> },
        { value: "board", label: "Board", icon: <LayoutGrid className="h-3 w-3" /> },
      ]}
    />
  );

  const groupByControl = (
    <SegmentedControl<GroupBy>
      value={groupBy}
      onChange={setGroupBy}
      ariaLabel="Group by"
      options={[
        { value: "none", label: "None" },
        { value: "assignee", label: "Assignee", icon: <User className="h-3 w-3" /> },
        { value: "status", label: "Status", icon: <Activity className="h-3 w-3" /> },
        { value: "priority", label: "Priority", icon: <Flag className="h-3 w-3" /> },
        { value: "project", label: "Project", icon: <Folder className="h-3 w-3" /> },
      ]}
    />
  );

  const activeFilters: Array<{ key: string; label: string; value: string; valueLabel: string }> = [];
  if (statusFilter) activeFilters.push({ key: "status", label: "Status", value: statusFilter, valueLabel: statusLabel(statusFilter) });
  if (priorityFilter) activeFilters.push({ key: "priority", label: "Priority", value: priorityFilter, valueLabel: priorityFilter });
  if (assigneeFilter) {
    activeFilters.push({
      key: "assignee",
      label: "Assignee",
      value: assigneeFilter,
      valueLabel: agentNameOf(agents, assigneeFilter) ?? assigneeFilter.slice(0, 8),
    });
  }
  if (projectFilter) {
    activeFilters.push({
      key: "project",
      label: "Project",
      value: projectFilter,
      valueLabel: projectNameOf(projects, projectFilter) ?? projectFilter.slice(0, 8),
    });
  }

  const currentSearch = (() => {
    if (typeof window === "undefined") return "";
    return window.location.search.replace(/^\?/, "");
  })();

  const filterBar = (
    <div className="flex flex-col gap-2 border-b border-border/40 pb-3">
      <SavedViews currentSearch={currentSearch} onApply={applySavedSearch} />
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/70">
        Filters
      </span>
      <FilterChipRow>
        {activeFilters.length === 0 ? (
          <span className="text-[11px] italic text-muted-foreground/50">None active</span>
        ) : (
          activeFilters.map((f) => (
            <FilterChip
              key={f.key}
              label={f.label}
              value={f.valueLabel}
              tone="active"
              onRemove={() => setFilterParam(f.key, null)}
            />
          ))
        )}
        {activeFilters.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setFilterParam("status", null);
              setFilterParam("priority", null);
              setFilterParam("assignee", null);
              setFilterParam("project", null);
            }}
            className="ml-1 text-[11px] text-muted-foreground hover:text-foreground underline underline-offset-2 decoration-muted-foreground/40"
          >
            Clear all
          </button>
        )}
      </FilterChipRow>
      <div className="ml-auto flex items-center gap-2">
        <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/70">
          Group
        </span>
        {groupByControl}
        {viewToggle}
      </div>
    </div>
    </div>
  );

  const normalizedGroupSearch = groupedSearch.trim().toLowerCase();

  const groupSearchFilteredIssues = useMemo(() => {
    if (!normalizedGroupSearch) return filteredIssues;
    return filteredIssues.filter(
      (i) =>
        i.title.toLowerCase().includes(normalizedGroupSearch) ||
        (i.identifier?.toLowerCase().includes(normalizedGroupSearch) ?? false),
    );
  }, [filteredIssues, normalizedGroupSearch]);

  const groupedSections = useMemo(() => {
    if (groupBy === "none") return null;
    const groups = new Map<string, { label: string; items: Issue[] }>();
    for (const issue of groupSearchFilteredIssues) {
      let key: string;
      let label: string;
      switch (groupBy) {
        case "assignee": {
          const aid = issue.assigneeAgentId ?? issue.assigneeUserId ?? "__unassigned__";
          key = aid;
          label = agentNameOf(agents, issue.assigneeAgentId) ?? issue.assigneeUserId ?? "Unassigned";
          break;
        }
        case "status":
          key = issue.status ?? "__unknown__";
          label = statusLabel(issue.status ?? "Unknown");
          break;
        case "priority":
          key = issue.priority ?? "__none__";
          label = issue.priority ? issue.priority.charAt(0).toUpperCase() + issue.priority.slice(1) : "No priority";
          break;
        case "project": {
          const pid = issue.projectId ?? "__none__";
          key = pid;
          label = projectNameOf(projects, issue.projectId) ?? "No project";
          break;
        }
        default:
          key = "__all__";
          label = "All";
      }
      if (!groups.has(key)) groups.set(key, { label, items: [] });
      groups.get(key)!.items.push(issue);
    }
    return Array.from(groups.entries()).map(([key, v]) => ({ key, ...v }));
  }, [groupSearchFilteredIssues, groupBy, agents, projects]);

  // Bail out only after all hooks have run (Rules of Hooks).
  if (!selectedCompanyId) {
    return <EmptyState icon={CircleDot} message="Select a company to view issues." />;
  }

  // Board view — filters + swimlanes. Status grouping is the implicit column axis
  // so we map "status" groupBy to "none" (avoids a redundant single-lane render).
  if (viewMode === "board") {
    const boardGroupBy: "none" | "assignee" | "priority" | "project" =
      groupBy === "status" || groupBy === "none" ? "none" : groupBy;
    return (
      <div className="flex h-full min-h-0 flex-col gap-3">
        {filterBar}
        <IssuesBoard
          issues={filteredIssues}
          agents={agents}
          projects={projects}
          liveIssueIds={liveIssueIds}
          issueLinkState={issueLinkState}
          groupBy={boardGroupBy}
          onChangeStatus={handleStatusChange}
        />
      </div>
    );
  }

  // List view.
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {filterBar}
      {groupedSections ? (
        <div className="flex flex-col gap-5 overflow-y-auto">
          <div className="relative w-48 sm:w-64 md:w-80">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={groupedSearchDraft}
              onChange={(e) => handleGroupedSearchInput(e.target.value)}
              placeholder="Search issues..."
              className="pl-7 text-xs sm:text-sm"
              aria-label="Search issues"
            />
          </div>
          {groupedSections.map((g) => (
            <section key={g.key} className="flex flex-col">
              <header className="flex items-center gap-2 border-b border-border/40 pb-1.5">
                <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                  {g.label}
                </span>
                <span className="numeric text-[11px] text-muted-foreground/60 tabular-nums">
                  {g.items.length}
                </span>
              </header>
              <div className="flex flex-col">
                {g.items.map((issue) => {
                  const assigneeName =
                    agentNameOf(agents, issue.assigneeAgentId) ??
                    issue.assigneeUserId ??
                    null;
                  const isLive = liveIssueIds.has(issue.id);
                  return (
                    <IssueRow
                      key={issue.id}
                      issue={issue}
                      issueLinkState={issueLinkState}
                      onChangeStatus={(next) =>
                        updateIssue.mutate({ id: issue.id, data: { status: next } })
                      }
                      trailingMeta={
                        <span className="flex items-center gap-2">
                          {isLive && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300/75">
                              <span className="inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400/55" />
                              <span>live</span>
                            </span>
                          )}
                          {assigneeName && (
                            <span className="text-muted-foreground/70 text-xs truncate max-w-[140px]">
                              {assigneeName}
                            </span>
                          )}
                          <span>{timeAgo(issue.updatedAt)}</span>
                        </span>
                      }
                    />
                  );
                })}
              </div>
            </section>
          ))}
          {groupedSections.length === 0 && (
            <div className="flex items-center justify-center border border-border/60 py-12 text-[12px] italic text-muted-foreground/60">
              No issues match current filters{normalizedGroupSearch ? " or search" : ""}.
            </div>
          )}
        </div>
      ) : (
        <IssuesList
          issues={filteredIssues}
          isLoading={isLoading}
          error={error as Error | null}
          agents={agents}
          projects={projects}
          liveIssueIds={liveIssueIds}
          viewStateKey="paperclip:issues-view"
          issueLinkState={issueLinkState}
          initialAssignees={assigneeFilter ? [assigneeFilter] : undefined}
          initialSearch={initialSearch}
          onSearchChange={handleSearchChange}
          enableRoutineVisibilityFilter
          onUpdateIssue={handleUpdateIssue}
          searchFilters={participantAgentId ? { participantAgentId } : undefined}
        />
      )}
    </div>
  );
}

import { useNewUi } from "@/context/NewUiFlagContext";
import { IssuesV2 } from "./v2/IssuesV2";

export function Issues() {
  const newUi = useNewUi();
  return newUi ? <IssuesV2 /> : <IssuesLegacy />;
}
