import { formatIssueActivityAction } from "@/lib/activity-format";
import { mergeRecentEntries, type RecentEntry } from "@/lib/recentEntry";
import { relativeTime } from "@/lib/utils";

interface Props {
  entries: RecentEntry[];
  limit?: number;
}

const TRUNCATE_AT = 80;

function truncate(text: string, max = TRUNCATE_AT): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max).trimEnd()}…`;
}

function isRunActive(status: string): boolean {
  return status === "running" || status === "queued";
}

function renderEntryLine(entry: RecentEntry): string {
  switch (entry.kind) {
    case "activity":
      return formatIssueActivityAction(entry.action, entry.details ?? null);
    case "comment":
      return `${entry.authorName} commented: "${truncate(entry.body)}"`;
    case "run": {
      const active = isRunActive(entry.status);
      if (active && entry.liveActivity) {
        return `${entry.agentName}: ${truncate(entry.liveActivity, 120)}`;
      }
      const head = `${entry.agentName} ${active ? "is " : ""}${entry.status}`;
      return entry.summary ? `${head} — ${truncate(entry.summary)}` : head;
    }
  }
}

export function RecentActivityCard({ entries, limit = 5 }: Props) {
  const recent = mergeRecentEntries([entries], limit);

  return (
    <section className="rounded-xl border border-border/20 bg-background/20 p-3">
      <header className="mb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground/55">
        Recent
      </header>
      {recent.length === 0 ? (
        <p className="text-[12px] text-muted-foreground/65">Nothing yet.</p>
      ) : (
        <ul className="flex flex-col gap-1.5 text-[11.5px] text-foreground/75">
          {recent.map((entry) => (
            <li key={`${entry.kind}:${entry.id}`} className="flex items-start gap-2">
              <span className="min-w-0 flex-1 truncate">
                {renderEntryLine(entry)}
              </span>
              <span className="shrink-0 text-muted-foreground/45">
                {relativeTime(entry.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
