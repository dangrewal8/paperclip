import { Input } from "@/components/ui/input";
import { GitBranch, LayoutGrid, List, Search } from "lucide-react";

export type GroupBy =
  | "project"
  | "status"
  | "priority"
  | "assignee"
  | "deadline"
  | "cluster"
  | "none";
export type ViewMode = "list" | "board" | "tree";

interface Props {
  search: string;
  onSearch: (s: string) => void;
  groupBy: GroupBy;
  onGroupBy: (g: GroupBy) => void;
  viewMode: ViewMode;
  onViewMode: (v: ViewMode) => void;
}

const GROUPS: { key: GroupBy; label: string }[] = [
  { key: "project", label: "Project" },
  { key: "status", label: "Status" },
  { key: "priority", label: "Priority" },
  { key: "assignee", label: "Assignee" },
  { key: "deadline", label: "Deadline" },
  { key: "cluster", label: "Cluster" },
  { key: "none", label: "None" },
];

const VIEWS: { key: ViewMode; Icon: typeof List }[] = [
  { key: "list", Icon: List },
  { key: "board", Icon: LayoutGrid },
  { key: "tree", Icon: GitBranch },
];

export function IssuesToolbar({
  search,
  onSearch,
  groupBy,
  onGroupBy,
  viewMode,
  onViewMode,
}: Props) {
  return (
    <div className="flex flex-col gap-2 border-b border-border/15 px-3 py-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/45" />
          <Input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="status:blocked priority:high  ·  search title"
            className="h-8 pl-7 text-[12.5px]"
          />
        </div>
        <div className="flex items-center gap-0.5 rounded-md border border-border/20 p-0.5">
          {VIEWS.map(({ key: m, Icon }) => (
            <button
              key={m}
              onClick={() => onViewMode(m)}
              className={`rounded p-1 transition-colors ${
                viewMode === m
                  ? "bg-white/[0.05] text-foreground/85"
                  : "text-muted-foreground/55 hover:text-foreground/75"
              }`}
              aria-label={`${m} view`}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {GROUPS.map((g) => (
          <button
            key={g.key}
            onClick={() => onGroupBy(g.key)}
            className={`rounded-md px-2 py-0.5 text-[11px] transition-colors ${
              groupBy === g.key
                ? "bg-white/[0.05] text-foreground/85"
                : "text-muted-foreground/60 hover:text-foreground/75"
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>
    </div>
  );
}
