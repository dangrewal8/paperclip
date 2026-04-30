import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Agent } from "@paperclipai/shared";
import { issuesApi } from "@/api/issues";
import { approvalsApi } from "@/api/approvals";
import { activityApi } from "@/api/activity";
import { agentsApi } from "@/api/agents";
import { projectsApi } from "@/api/projects";
import { accessApi } from "@/api/access";
import { queryKeys } from "@/lib/queryKeys";
import { buildCompanyUserProfileMap } from "@/lib/company-members";
import { useCompany } from "@/context/CompanyContext";
import { useBreadcrumbs } from "@/context/BreadcrumbContext";
import { DashboardHero } from "@/components/v2/DashboardHero";
import { NextActionsPanel } from "@/components/NextActionsPanel";
import { ActiveAgentsPanel } from "@/components/ActiveAgentsPanel";
import { ActivityRow } from "@/components/ActivityRow";

const DASHBOARD_ACTIVITY_LIMIT = 10;

function readPayloadIssueIds(payload: unknown): string[] {
  if (!payload || typeof payload !== "object") return [];
  const out: string[] = [];
  const record = payload as Record<string, unknown>;

  const single = record.issueId;
  if (typeof single === "string" && single.length > 0) out.push(single);

  const many = record.issueIds;
  if (Array.isArray(many)) {
    for (const v of many) {
      if (typeof v === "string" && v.length > 0) out.push(v);
    }
  }

  return out;
}

export function DashboardV2() {
  const { selectedCompanyId } = useCompany();
  const { setBreadcrumbs } = useBreadcrumbs();
  const cid = selectedCompanyId;

  useEffect(() => {
    setBreadcrumbs([{ label: "Dashboard" }]);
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
  const { data: agents = [] } = useQuery({
    queryKey: queryKeys.agents.list(cid ?? ""),
    queryFn: () => agentsApi.list(cid!),
    enabled: !!cid,
  });
  const { data: projects = [] } = useQuery({
    queryKey: queryKeys.projects.list(cid ?? ""),
    queryFn: () => projectsApi.list(cid!),
    enabled: !!cid,
  });
  const { data: companyMembers } = useQuery({
    queryKey: queryKeys.access.companyUserDirectory(cid ?? ""),
    queryFn: () => accessApi.listUserDirectory(cid!),
    enabled: !!cid,
  });
  const { data: activity = [] } = useQuery({
    queryKey: [...queryKeys.activity(cid ?? ""), { limit: DASHBOARD_ACTIVITY_LIMIT }],
    queryFn: () => activityApi.list(cid!, { limit: DASHBOARD_ACTIVITY_LIMIT }),
    enabled: !!cid,
  });

  const blocking = useMemo(() => {
    const blocked = issues.filter((i) => i.status === "blocked");
    const inReview = issues.filter((i) => i.status === "in_review");
    const pendingApprovalIssueIds = new Set(
      approvals
        .filter((a) => ["pending", "pending_approval", "revision_requested"].includes(a.status))
        .flatMap((a) => readPayloadIssueIds(a.payload)),
    );
    const fromApprovals = issues.filter((i) => pendingApprovalIssueIds.has(i.id));
    const seen = new Set<string>();
    return [...blocked, ...inReview, ...fromApprovals].filter((i) =>
      seen.has(i.id) ? false : (seen.add(i.id), true),
    );
  }, [issues, approvals]);

  const agentMap = useMemo(() => {
    const map = new Map<string, Agent>();
    for (const a of agents) map.set(a.id, a);
    return map;
  }, [agents]);

  const userProfileMap = useMemo(
    () => buildCompanyUserProfileMap(companyMembers?.users),
    [companyMembers?.users],
  );

  const entityNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const i of issues) map.set(`issue:${i.id}`, i.identifier ?? i.id.slice(0, 8));
    for (const a of agents) map.set(`agent:${a.id}`, a.name);
    for (const p of projects) map.set(`project:${p.id}`, p.name);
    return map;
  }, [issues, agents, projects]);

  const entityTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const i of issues) map.set(`issue:${i.id}`, i.title);
    return map;
  }, [issues]);

  const recentActivity = useMemo(() => activity.slice(0, DASHBOARD_ACTIVITY_LIMIT), [activity]);

  return (
    <div className="flex flex-col gap-4 p-6">
      <DashboardHero
        issues={blocking}
        hrefFor={(i) => `/issues/${i.identifier ?? i.id}`}
      />
      <NextActionsPanel />
      {cid && (
        <section className="rounded-xl border border-border/20 bg-background/20 p-4">
          <header className="mb-3 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground/55">
            Active Agents
          </header>
          <ActiveAgentsPanel companyId={cid} title="" showMoreLink={false} />
        </section>
      )}
      <section className="rounded-xl border border-border/20 bg-background/20 p-4">
        <header className="mb-3 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground/55">
          Recent Activity
        </header>
        {recentActivity.length === 0 ? (
          <p className="text-[12px] text-muted-foreground/65">No recent activity.</p>
        ) : (
          <div className="rounded-lg border border-border/40 divide-y divide-border/40 overflow-hidden">
            {recentActivity.map((event) => (
              <ActivityRow
                key={event.id}
                event={event}
                agentMap={agentMap}
                userProfileMap={userProfileMap}
                entityNameMap={entityNameMap}
                entityTitleMap={entityTitleMap}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
