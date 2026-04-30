import {
  Inbox,
  CircleDot,
  Target,
  LayoutDashboard,
  DollarSign,
  History,
  Search,
  SquarePen,
  Network,
  Boxes,
  Repeat,
  GitBranch,
  Settings,
  CheckCircle2,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { SidebarSection } from "./SidebarSection";
import { SidebarNavItem } from "./SidebarNavItem";
import { SidebarProjects } from "./SidebarProjects";
import { SidebarAgents } from "./SidebarAgents";
import { SidebarPluginLinks, useSidebarPluginCount } from "./SidebarPluginLinks";
import { SidebarSavedViews } from "./SidebarSavedViews";
import { useDialog } from "../context/DialogContext";
import { useCompany } from "../context/CompanyContext";
import { heartbeatsApi } from "../api/heartbeats";
import { instanceSettingsApi } from "../api/instanceSettings";
import { queryKeys } from "../lib/queryKeys";
import { useInboxBadge } from "../hooks/useInboxBadge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { NavLink } from "@/lib/router";
import { PluginSlotOutlet } from "@/plugins/slots";
import { SidebarCompanyMenu } from "./SidebarCompanyMenu";

export function Sidebar() {
  const { openNewIssue } = useDialog();
  const { selectedCompanyId, selectedCompany } = useCompany();
  const inboxBadge = useInboxBadge(selectedCompanyId);
  const { data: experimentalSettings } = useQuery({
    queryKey: queryKeys.instance.experimentalSettings,
    queryFn: () => instanceSettingsApi.getExperimental(),
  });
  const showWorkspacesLink = experimentalSettings?.enableIsolatedWorkspaces === true;
  const { data: liveRuns } = useQuery({
    queryKey: queryKeys.liveRuns(selectedCompanyId!),
    queryFn: () => heartbeatsApi.liveRunsForCompany(selectedCompanyId!),
    enabled: !!selectedCompanyId,
    refetchInterval: 10_000,
  });
  const liveRunCount = liveRuns?.length ?? 0;
  const toolsCount = useSidebarPluginCount("tools");

  function openSearch() {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }));
  }

  const pluginContext = {
    companyId: selectedCompanyId,
    companyPrefix: selectedCompany?.issuePrefix ?? null,
  };

  return (
    <aside className="w-60 h-full min-h-0 bg-background flex flex-col">
      {/* Top bar: brand dot + company name + search — flush with nav rhythm */}
      <div className="flex items-center gap-2 px-3 h-12 shrink-0">
        {selectedCompany?.brandColor ? (
          <div
            className="h-5 w-5 rounded-md shrink-0"
            style={{ backgroundColor: selectedCompany.brandColor }}
            aria-hidden="true"
          />
        ) : (
          <div
            className="h-5 w-5 rounded-md shrink-0 bg-gradient-to-br from-white/[0.08] to-white/[0.02] border border-white/[0.06]"
            aria-hidden="true"
          />
        )}
        <span
          className="flex-1 truncate text-[13px] font-medium text-foreground tracking-tight"
          title={selectedCompany?.name}
        >
          {selectedCompany?.name ?? "Select company"}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="h-6 w-6 text-muted-foreground/80 shrink-0 hover:bg-white/[0.06]"
          onClick={openSearch}
          title="Search (⌘K)"
        >
          <Search className="h-3.5 w-3.5" />
        </Button>
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto scrollbar-auto-hide flex flex-col gap-3 px-3 py-2">
        {liveRunCount > 0 && <LiveAgentsPill liveRuns={liveRuns ?? []} />}
        <div className="flex flex-col gap-0.5">
          {/* New Issue button aligned with nav items */}
          <button
            onClick={() => openNewIssue()}
            className="group flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium leading-[18px] text-muted-foreground transition-colors hover:bg-white/[0.04] hover:text-foreground"
          >
            <SquarePen className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">New Issue</span>
            <span className="ml-auto hidden text-[9px] font-mono uppercase tracking-widest text-muted-foreground/40 group-hover:inline">
              N
            </span>
          </button>
          <SidebarNavItem to="/dashboard" label="Dashboard" icon={LayoutDashboard} liveCount={liveRunCount} />
          <SidebarNavItem
            to="/inbox"
            label="Inbox"
            icon={Inbox}
            badge={inboxBadge.inbox}
            badgeTone={inboxBadge.failedRuns > 0 ? "danger" : "default"}
            alert={inboxBadge.failedRuns > 0}
          />
          <SidebarPluginLinks group="primary" />
        </div>

        <SidebarSection label="Work" count={4}>
          <SidebarNavItem to="/issues" label="Issues" icon={CircleDot} />
          <SidebarSavedViews />
          <SidebarNavItem to="/recap" label="Recap" icon={CheckCircle2} />
          <SidebarNavItem to="/routines" label="Routines" icon={Repeat} />
          <SidebarNavItem to="/goals" label="Goals" icon={Target} />
          {showWorkspacesLink ? (
            <SidebarNavItem to="/workspaces" label="Workspaces" icon={GitBranch} />
          ) : null}
        </SidebarSection>

        <SidebarProjects />

        <SidebarAgents />

        {toolsCount > 0 && (
          <SidebarSection label="Tools" count={toolsCount}>
            <SidebarPluginLinks group="tools" />
          </SidebarSection>
        )}

        <SidebarSection label="Company" count={5}>
          <SidebarNavItem to="/org" label="Org" icon={Network} />
          <SidebarNavItem to="/skills" label="Skills" icon={Boxes} />
          <SidebarNavItem to="/costs" label="Costs" icon={DollarSign} />
          <SidebarNavItem to="/activity" label="Activity" icon={History} />
          <SidebarNavItem to="/company/settings" label="Settings" icon={Settings} />
        </SidebarSection>

        <PluginSlotOutlet
          slotTypes={["sidebarPanel"]}
          context={pluginContext}
          className="flex flex-col gap-3"
          itemClassName="rounded-lg border border-border p-3"
          missingBehavior="placeholder"
        />
      </nav>
    </aside>
  );
}

/**
 * Always-visible indicator at the top of the sidebar showing how many agents
 * are currently running, with a small avatar stack. Clicking navigates to the
 * Dashboard, which surfaces live runs in more detail. Naive-inspired "N tasks
 * active" floating pill — adapted for paperclip's dark chrome.
 */
function LiveAgentsPill({
  liveRuns,
}: {
  liveRuns: ReadonlyArray<{ agentId: string; agentName: string }>;
}) {
  const uniqueAgents: { id: string; name: string }[] = [];
  const seen = new Set<string>();
  for (const run of liveRuns) {
    if (seen.has(run.agentId)) continue;
    seen.add(run.agentId);
    uniqueAgents.push({ id: run.agentId, name: run.agentName });
    if (uniqueAgents.length >= 3) break;
  }
  const extra = Math.max(0, new Set(liveRuns.map((r) => r.agentId)).size - uniqueAgents.length);

  return (
    <NavLink
      to="/dashboard"
      className="group flex items-center gap-2 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.06] px-2.5 py-1.5 text-[12px] font-medium transition-colors mb-1"
    >
      <span className="flex -space-x-1.5">
        {uniqueAgents.map((agent) => (
          <Avatar key={agent.id} size="xs" className="ring-2 ring-background">
            <AvatarFallback className="text-[9px]">
              {agent.name.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        ))}
      </span>
      <span className="flex flex-1 items-center gap-2">
        <span className="relative inline-flex h-1.5 w-1.5 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/20 opacity-50" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400/55" />
        </span>
        <span className="numeric text-foreground/75">
          {liveRuns.length} live
          {extra > 0 && ` · +${extra}`}
        </span>
      </span>
    </NavLink>
  );
}
