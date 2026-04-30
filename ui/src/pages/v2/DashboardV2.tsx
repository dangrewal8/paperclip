import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { issuesApi } from "@/api/issues";
import { approvalsApi } from "@/api/approvals";
import { queryKeys } from "@/lib/queryKeys";
import { useCompany } from "@/context/CompanyContext";
import { useBreadcrumbs } from "@/context/BreadcrumbContext";
import { DashboardHero } from "@/components/v2/DashboardHero";
import { NextActionsPanel } from "@/components/NextActionsPanel";

function readPayloadIssueId(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const id = (payload as Record<string, unknown>).issueId;
  return typeof id === "string" && id.length > 0 ? id : null;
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

  const blocking = useMemo(() => {
    const blocked = issues.filter((i) => i.status === "blocked");
    const inReview = issues.filter((i) => i.status === "in_review");
    const pendingApprovalIssueIds = new Set(
      approvals
        .filter((a) => ["pending", "pending_approval", "revision_requested"].includes(a.status))
        .map((a) => readPayloadIssueId(a.payload))
        .filter((id): id is string => !!id),
    );
    const fromApprovals = issues.filter((i) => pendingApprovalIssueIds.has(i.id));
    const seen = new Set<string>();
    return [...blocked, ...inReview, ...fromApprovals].filter((i) =>
      seen.has(i.id) ? false : (seen.add(i.id), true),
    );
  }, [issues, approvals]);

  return (
    <div className="flex flex-col gap-4 p-6">
      <DashboardHero
        issues={blocking}
        hrefFor={(i) => `/issues/${i.identifier ?? i.id}`}
      />
      <NextActionsPanel />
    </div>
  );
}
