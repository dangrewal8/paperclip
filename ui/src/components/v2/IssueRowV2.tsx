import { Link } from "@/lib/router";
import { StatusIcon } from "@/components/StatusIcon";
import { priorityColor, priorityColorDefault } from "@/lib/status-colors";
import { relativeTime } from "@/lib/utils";

interface Props {
  identifier?: string | null;
  id: string;
  title: string;
  status: string;
  priority?: string | null;
  assigneeName?: string | null;
  updatedAt: string;
  href: string;
  hasLiveRun?: boolean;
}

export function IssueRowV2(p: Props) {
  return (
    <Link
      to={p.href}
      className="group grid grid-cols-[auto_minmax(0,1fr)_auto_auto_auto_auto] items-center gap-3 rounded-md px-3 py-2 text-sm no-underline text-inherit transition-colors hover:bg-white/[0.025]"
    >
      <StatusIcon status={p.status} className="h-3.5 w-3.5" />
      <span className="flex min-w-0 items-baseline gap-2">
        <span className="numeric font-mono text-[11px] text-muted-foreground/55 shrink-0">
          {p.identifier ?? p.id.slice(0, 8)}
        </span>
        <span className="truncate text-foreground/80">{p.title}</span>
      </span>
      <span
        className={`text-[10.5px] uppercase tracking-tight ${
          p.priority ? (priorityColor[p.priority] ?? priorityColorDefault) : priorityColorDefault
        }`}
      >
        {p.priority ?? ""}
      </span>
      <span className="text-[11px] text-muted-foreground/65 truncate max-w-[10ch]">
        {p.assigneeName ?? ""}
      </span>
      <span className="numeric text-[11px] text-muted-foreground/45 shrink-0">
        {relativeTime(p.updatedAt)}
      </span>
      {p.hasLiveRun && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/55" />}
    </Link>
  );
}
