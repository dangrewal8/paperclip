import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { issuesApi } from "@/api/issues";
import { approvalsApi } from "@/api/approvals";
import { heartbeatsApi } from "@/api/heartbeats";
import { queryKeys } from "@/lib/queryKeys";
import { useCompany } from "@/context/CompanyContext";
import { useBreadcrumbs } from "@/context/BreadcrumbContext";
import { deriveSmartGroups } from "@/lib/smartGroups";
import {
  IssuesToolbar,
  type GroupBy,
  type ViewMode,
} from "@/components/v2/IssuesToolbar";
import { SmartGroupCards } from "@/components/v2/SmartGroupCards";
import { IssuesVirtualList } from "@/components/v2/IssuesVirtualList";

function asIso(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  return new Date(value as string | number).toISOString();
}

export function IssuesV2() {
  const { selectedCompanyId } = useCompany();
  const { setBreadcrumbs } = useBreadcrumbs();
  const cid = selectedCompanyId;

  useEffect(() => {
    setBreadcrumbs([{ label: "Issues" }]);
  }, [setBreadcrumbs]);

  const { data: issues = [] } = useQuery({
    queryKey: queryKeys.issues.list(cid ?? ""),
    queryFn: () => issuesApi.list(cid!),
    enabled: !!cid,
  });
  const { data: approvals = [] } = useQuery({
    queryKey: queryKeys.approvals.list(cid ?? ""),
    queryFn: () => approvalsApi.list(cid!),
    enabled: !!cid,
  });
  const { data: liveRuns = [] } = useQuery({
    queryKey: queryKeys.liveRuns(cid ?? ""),
    queryFn: () => heartbeatsApi.liveRunsForCompany(cid!),
    enabled: !!cid,
    refetchInterval: 5000,
  });

  const [search, setSearch] = useState("");
  const [groupBy, setGroupBy] = useState<GroupBy>("status");
  const [viewMode, setViewMode] = useState<ViewMode>("list");

  const smartGroups = useMemo(
    () =>
      deriveSmartGroups({
        issues: issues.map((i) => ({
          id: i.id,
          identifier: i.identifier,
          title: i.title,
          status: i.status,
          priority: i.priority,
          updatedAt: asIso(i.updatedAt),
          createdAt: asIso(i.createdAt),
        })),
        approvals: approvals.map((a) => ({ id: a.id, status: a.status })),
        now: new Date(),
      }),
    [issues, approvals],
  );

  const liveByIssue = useMemo(() => {
    const m = new Set<string>();
    liveRuns.forEach((r) => {
      if (r.issueId) m.add(r.issueId);
    });
    return m;
  }, [liveRuns]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return issues;
    const tokens = q.split(/\s+/);
    return issues.filter((i) => {
      for (const t of tokens) {
        if (t.startsWith("status:")) {
          if (i.status !== t.slice(7)) return false;
          continue;
        }
        if (t.startsWith("priority:")) {
          if ((i.priority ?? "") !== t.slice(9)) return false;
          continue;
        }
        if (
          !i.title.toLowerCase().includes(t) &&
          !(i.identifier ?? "").toLowerCase().includes(t)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [issues, search]);

  return (
    <div className="flex h-full flex-col">
      <IssuesToolbar
        search={search}
        onSearch={setSearch}
        groupBy={groupBy}
        onGroupBy={setGroupBy}
        viewMode={viewMode}
        onViewMode={setViewMode}
      />
      <SmartGroupCards
        groups={smartGroups}
        onSelect={(g) => {
          if (g.filter.status) setSearch(`status:${g.filter.status}`);
          if (g.filter.needsApproval) setSearch("status:in_review");
        }}
      />
      <IssuesVirtualList
        issues={filtered.map((i) => ({
          id: i.id,
          identifier: i.identifier,
          title: i.title,
          status: i.status,
          priority: i.priority,
          assigneeName: null,
          updatedAt: asIso(i.updatedAt),
          hasLiveRun: liveByIssue.has(i.id),
        }))}
        hrefFor={(i) => `/issues/${i.identifier ?? i.id}`}
      />
    </div>
  );
}
