import { IssueReferenceActivitySummary } from "@/components/IssueReferenceActivitySummary";
import { relativeTime } from "@/lib/utils";

// Replace this interface with the IssueReferenceActivitySummary event type
// if a public type exists for it. Otherwise leave this minimal shape and pass
// through anything required at runtime via the event source.
interface ActivityEvent {
  id: string;
  action: string;
  details?: unknown;
  createdAt: string;
}

interface Props {
  events: ActivityEvent[];
  limit?: number;
}

export function RecentActivityCard({ events, limit = 5 }: Props) {
  const recent = [...events]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, limit);

  return (
    <section className="rounded-xl border border-border/20 bg-background/20 p-3">
      <header className="mb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground/55">
        Recent things done
      </header>
      {recent.length === 0 ? (
        <p className="text-[12px] text-muted-foreground/65">Nothing yet.</p>
      ) : (
        <ul className="flex flex-col gap-1.5 text-[11.5px] text-foreground/75">
          {recent.map((e) => (
            <li key={e.id} className="flex items-start gap-2">
              <IssueReferenceActivitySummary event={e as never} />
              <span className="ml-auto shrink-0 text-muted-foreground/45">
                {relativeTime(e.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
