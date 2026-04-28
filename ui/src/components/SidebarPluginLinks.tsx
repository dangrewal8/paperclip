import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  MessageCircle,
  Inbox as InboxIcon,
  Activity,
  BookOpen,
  Command as CommandIcon,
  Brain,
  Puzzle,
  type LucideIcon,
} from "lucide-react";
import { pluginsApi } from "@/api/plugins";
import { queryKeys } from "@/lib/queryKeys";
import { useCompany } from "@/context/CompanyContext";
import { normalizeCompanyPrefix } from "@/lib/company-routes";
import { SidebarNavItem } from "./SidebarNavItem";

type SidebarPluginGroup = "primary" | "tools";

type PluginChrome = {
  icon: LucideIcon;
  group: SidebarPluginGroup;
};

/**
 * Host-owned presentation for MV plugin sidebar entries. We render these as
 * native `SidebarNavItem`s (NavLink-based) instead of mounting plugin
 * `<a href>` components so clicks don't trigger full page reloads and so the
 * styling matches the rest of the sidebar.
 *
 * Plugins not listed here fall back to rendering in the "primary" group with a
 * generic puzzle-piece icon.
 */
const PLUGIN_CHROME: Record<string, PluginChrome> = {
  "mv-agent-chat": { icon: MessageCircle, group: "primary" },
  "mv-review-board": { icon: InboxIcon, group: "primary" },
  "mv-observability": { icon: Activity, group: "tools" },
  "mv-skills-library": { icon: BookOpen, group: "tools" },
  "mv-cmdbar": { icon: CommandIcon, group: "tools" },
  "mv-agents-knowledge": { icon: Brain, group: "tools" },
};

interface SidebarPluginLinksProps {
  group: SidebarPluginGroup;
}

export function SidebarPluginLinks({ group }: SidebarPluginLinksProps) {
  const { selectedCompany } = useCompany();
  const { data } = useQuery({
    queryKey: queryKeys.plugins.uiContributions,
    queryFn: () => pluginsApi.listUiContributions(),
  });

  const items = useMemo(() => {
    if (!data) return [];
    // Plugin page routes are single-segment slugs (`chat`, `review`, …) that
    // collide with `extractCompanyPrefixFromPath`'s heuristic — it treats any
    // unknown root as a company prefix and skips re-prefixing, so NavLink
    // would send you to `/chat` instead of `/MISA/chat`. Build the fully
    // qualified path here using the active company prefix.
    const prefix = selectedCompany?.issuePrefix
      ? normalizeCompanyPrefix(selectedCompany.issuePrefix)
      : null;
    const rows: { key: string; label: string; to: string; icon: LucideIcon }[] = [];
    for (const contribution of data) {
      const chrome = PLUGIN_CHROME[contribution.pluginKey] ?? {
        icon: Puzzle,
        group: "primary" as SidebarPluginGroup,
      };
      if (chrome.group !== group) continue;

      const sidebarSlot = contribution.slots.find((s) => s.type === "sidebar");
      const pageSlot = contribution.slots.find((s) => s.type === "page");
      if (!sidebarSlot || !pageSlot?.routePath) continue;

      rows.push({
        key: contribution.pluginKey,
        label: sidebarSlot.displayName,
        to: prefix ? `/${prefix}/${pageSlot.routePath}` : `/${pageSlot.routePath}`,
        icon: chrome.icon,
      });
    }
    rows.sort((a, b) => a.label.localeCompare(b.label));
    return rows;
  }, [data, group, selectedCompany]);

  if (items.length === 0) return null;

  return (
    <>
      {items.map((item) => (
        <SidebarNavItem key={item.key} to={item.to} label={item.label} icon={item.icon} />
      ))}
    </>
  );
}

/**
 * Count of plugin sidebar links that render in the given group. Used by
 * `SidebarSection` headers to surface a small count pill next to the label.
 * Uses the same react-query cache key as `SidebarPluginLinks`, so there's no
 * extra network traffic.
 */
export function useSidebarPluginCount(group: SidebarPluginGroup): number {
  const { data } = useQuery({
    queryKey: queryKeys.plugins.uiContributions,
    queryFn: () => pluginsApi.listUiContributions(),
  });

  return useMemo(() => {
    if (!data) return 0;
    let count = 0;
    for (const contribution of data) {
      const chrome = PLUGIN_CHROME[contribution.pluginKey] ?? { group: "primary" as SidebarPluginGroup };
      if (chrome.group !== group) continue;
      const hasSidebar = contribution.slots.some((s) => s.type === "sidebar");
      const hasPage = contribution.slots.some((s) => s.type === "page" && s.routePath);
      if (hasSidebar && hasPage) count++;
    }
    return count;
  }, [data, group]);
}
