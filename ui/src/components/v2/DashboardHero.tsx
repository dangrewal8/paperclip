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
  /** Maximum rows to render before collapsing into a "+N more" overflow. Default 7. */
  maxVisible?: number;
  /** Optional overflow link target. Defaults to /issues?status=blocked. */
  allHref?: string;
}

export function DashboardHero({ issues, hrefFor, maxVisible = 7, allHref }: Props) {
  const visible = issues.slice(0, maxVisible);
  const overflow = Math.max(0, issues.length - visible.length);
  const overflowHref = allHref ?? "/issues?status=blocked";

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border/20 bg-background/20 p-4">
      <header className="flex items-baseline justify-between gap-2">
        <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground/55">
          Blocking you
        </span>
        {issues.length > 0 && (
          <span className="numeric text-[10.5px] text-muted-foreground/55">
            {issues.length} total
          </span>
        )}
      </header>
      {issues.length === 0 ? (
        <p className="text-[13px] text-muted-foreground/65">All clear.</p>
      ) : (
        <>
          <ol className="flex flex-col gap-1.5 list-decimal list-inside text-[13px]">
            {visible.map((i) => (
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
          {overflow > 0 && (
            <Link
              to={overflowHref}
              className="text-[11px] text-muted-foreground/65 hover:text-foreground/85 transition-colors no-underline px-2"
            >
              + {overflow} more blocked — view all →
            </Link>
          )}
        </>
      )}
    </section>
  );
}
