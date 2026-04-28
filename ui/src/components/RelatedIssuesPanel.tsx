import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/lib/router";
import { Layers, Users, FileText } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Issue } from "@paperclipai/shared";
import { issuesApi } from "../api/issues";
import { agentsApi } from "../api/agents";
import { projectsApi } from "../api/projects";
import { queryKeys } from "../lib/queryKeys";
import { useCompany } from "../context/CompanyContext";
import { clusterIssues, type ClusterKind } from "../lib/issue-clusters";
import { StatusIcon } from "./StatusIcon";
import { cn } from "../lib/utils";

interface RelatedIssuesPanelProps {
  focal: Issue;
  basePath?: string;
}

const KIND_ICON: Record<ClusterKind, LucideIcon> = {
  project: Layers,
  "agent-thread": Users,
  lexical: FileText,
};

/**
 * Auto-derived cluster of issues related to the focal issue. Three buckets:
 *   - same project, recent + active
 *   - shared agent thread
 *   - lexically similar (identifier prefix or title overlap)
 *
 * Subtree (parent/child) relationships are intentionally NOT shown here —
 * the existing IssueProperties sub-issues section already covers that.
 *
 * Returns null when no clusters fire so the IssueDetail rail doesn't render
 * an empty section.
 */
export function RelatedIssuesPanel({ focal, basePath = "/issues" }: RelatedIssuesPanelProps) {
  const { selectedCompanyId } = useCompany();
  const cid = selectedCompanyId;

  const { data: allIssues } = useQuery({
    queryKey: queryKeys.issues.list(cid!),
    queryFn: () => issuesApi.list(cid!),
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

  const clusters = useMemo(() => {
    if (!allIssues) return [];
    return clusterIssues(focal, allIssues, agents ?? [], projects ?? []);
  }, [focal, allIssues, agents, projects]);

  if (clusters.length === 0) return null;

  return (
    <section
      aria-label="Related issues"
      className="flex flex-col gap-3 rounded-xl border border-border/35 bg-background/20 p-4"
    >
      <header className="flex flex-wrap items-baseline gap-2.5">
        <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/70">
          Related
        </span>
        <span className="text-[11px] text-muted-foreground/55">
          auto-derived clusters
        </span>
      </header>

      <div className="flex flex-col gap-3.5">
        {clusters.map((cluster) => {
          const Icon = KIND_ICON[cluster.kind];
          return (
            <div key={cluster.kind} className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-foreground/80">
                  <Icon className="h-3 w-3 text-muted-foreground/60" />
                  {cluster.label}
                </span>
                <span className="numeric text-[10.5px] text-muted-foreground/55">
                  {cluster.rationale}
                </span>
              </div>
              <ul className="flex flex-col gap-0.5">
                {cluster.issues.map((issue) => {
                  const ident = issue.identifier ?? issue.id.slice(0, 8);
                  return (
                    <li key={issue.id}>
                      <Link
                        to={`${basePath}/${ident}`}
                        className={cn(
                          "group flex items-center gap-2 rounded-md px-2 py-1.5 no-underline text-inherit",
                          "transition-colors hover:bg-white/[0.02]",
                        )}
                      >
                        <span className="shrink-0">
                          <StatusIcon status={issue.status} />
                        </span>
                        <span className="numeric font-mono text-[11px] text-muted-foreground/65">
                          {ident}
                        </span>
                        <span className="truncate text-[12.5px] text-foreground/80 group-hover:text-foreground">
                          {issue.title}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
