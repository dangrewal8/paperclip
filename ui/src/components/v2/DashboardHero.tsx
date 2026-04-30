import { Link } from "@/lib/router";
import { issueStatusTone, toneText } from "@/lib/status-colors";

interface BlockingIssue {
  id: string;
  identifier?: string | null;
  title: string;
  status: string;
  priority?: string | null;
}

interface Props {
  issues: BlockingIssue[];
  hrefFor: (i: BlockingIssue) => string;
}

export function DashboardHero({ issues, hrefFor }: Props) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border/20 bg-background/20 p-4">
      <header>
        <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground/55">
          Blocking you
        </span>
      </header>
      {issues.length === 0 ? (
        <p className="text-[13px] text-muted-foreground/65">All clear.</p>
      ) : (
        <ol className="flex flex-col gap-1.5 list-decimal list-inside text-[13px]">
          {issues.map((i) => (
            <li key={i.id} className="flex items-center gap-2 truncate">
              <Link
                to={hrefFor(i)}
                className="flex flex-1 items-center gap-2 truncate text-foreground/85 no-underline hover:bg-white/[0.025] rounded px-2 py-1 -mx-2"
              >
                <span className="numeric font-mono text-[11px] text-muted-foreground/55 shrink-0">
                  {i.identifier ?? i.id.slice(0, 8)}
                </span>
                <span className="truncate">{i.title}</span>
                <span className={`ml-auto text-[10.5px] uppercase tracking-tight ${toneText[issueStatusTone(i.status)]}`}>
                  {i.status.replace("_", " ")}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
