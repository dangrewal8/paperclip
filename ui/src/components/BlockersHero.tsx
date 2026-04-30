import { useEffect, useMemo, useRef } from "react";
import { Link } from "@/lib/router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { issuesApi } from "../api/issues";
import { authApi } from "../api/auth";
import { queryKeys } from "../lib/queryKeys";
import { useCompany } from "../context/CompanyContext";
import { cn } from "../lib/utils";
import type { Issue } from "@paperclipai/shared";

const PRIORITY_RANK: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const PRIORITY_DOT: Record<string, string> = {
  critical: "bg-rose-400/60",
  high: "bg-amber-400/60",
  medium: "bg-amber-400/40",
  low: "bg-sky-400/45",
};

const PRIORITY_LABEL: Record<string, string> = {
  critical: "P0",
  high: "P1",
  medium: "P2",
  low: "P3",
};

const MAX_VISIBLE = 7;
const REMINDER_KEY = "mv:blockers-reminder-shown";

function isMine(issue: Issue, userId: string | null): boolean {
  if (!userId) return false;
  if (issue.assigneeUserId === userId) return true;
  // Issues assigned to no agent + no specific user but blocked are operator-action items
  if (issue.status === "blocked" && !issue.assigneeAgentId && !issue.assigneeUserId) return true;
  return false;
}

function rankIssue(issue: Issue): number {
  // Blocked first, then todo. Within each, by priority.
  const statusBucket = issue.status === "blocked" ? 0 : issue.status === "todo" ? 1 : 2;
  const prio = PRIORITY_RANK[issue.priority ?? ""] ?? 99;
  return statusBucket * 100 + prio;
}

/**
 * "Blocking you" hero — the first thing the operator sees on the dashboard.
 *
 * Surfaces issues where the human is the bottleneck: blocked issues that have
 * no agent assignee, OR todo/blocked issues directly assigned to the current
 * user. Ranked by status (blocked > todo) then priority. Each row exposes a
 * one-click "I did it" affordance that pushes the issue to in_review so an
 * agent can pick it back up immediately.
 *
 * Three reminder mechanisms compose:
 *   1. The panel itself is impossible to miss (top of dashboard, warm tint).
 *   2. document.title prefix shows count even when this tab isn't focused.
 *   3. A sonner toast fires once per session on first dashboard mount.
 */
export function BlockersHero() {
  const { selectedCompanyId, selectedCompany } = useCompany();
  const queryClient = useQueryClient();
  const cid = selectedCompanyId;
  const prefix = selectedCompany?.issuePrefix ?? "";
  const issuesBase = prefix ? `/${prefix}/issues` : "/issues";

  const { data: session } = useQuery({
    queryKey: queryKeys.auth.session,
    queryFn: () => authApi.getSession(),
  });

  const { data: issues } = useQuery({
    queryKey: queryKeys.issues.list(cid!),
    queryFn: () => issuesApi.list(cid!),
    enabled: !!cid,
  });

  const userId = session?.user?.id ?? session?.session?.userId ?? null;

  const blockers = useMemo(() => {
    const all = issues ?? [];
    const mine = all.filter(
      (i) =>
        isMine(i, userId) &&
        (i.status === "blocked" || i.status === "todo"),
    );
    return mine.sort((a, b) => rankIssue(a) - rankIssue(b));
  }, [issues, userId]);

  const visible = blockers.slice(0, MAX_VISIBLE);
  const overflowCount = Math.max(0, blockers.length - MAX_VISIBLE);

  // Reminder #2: tab title prefix. Cleans up on unmount AND when the count
  // returns to zero so the next-mounted component gets a clean title to work
  // from.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const baseTitle = document.title.replace(/^\(\d+\)\s+/, "");
    if (blockers.length > 0) {
      document.title = `(${blockers.length}) ${baseTitle}`;
    } else if (document.title !== baseTitle) {
      document.title = baseTitle;
    }
    return () => {
      const stripped = document.title.replace(/^\(\d+\)\s+/, "");
      if (document.title !== stripped) document.title = stripped;
    };
  }, [blockers.length]);

  // Reminder #3: one-shot session toast on first dashboard view.
  // Reset the ref guard when the company switches so each company gets its
  // own one-toast greeting.
  const reminderFiredRef = useRef(false);
  useEffect(() => {
    reminderFiredRef.current = false;
  }, [cid]);
  useEffect(() => {
    if (reminderFiredRef.current) return;
    if (blockers.length === 0) return;
    if (typeof window === "undefined") return;
    let alreadyShown: string | null = null;
    try {
      alreadyShown = window.sessionStorage.getItem(REMINDER_KEY);
    } catch {
      // Sandboxed iframes / privacy mode — proceed without persistence.
    }
    if (alreadyShown) {
      reminderFiredRef.current = true;
      return;
    }
    reminderFiredRef.current = true;
    try {
      window.sessionStorage.setItem(REMINDER_KEY, "1");
    } catch {
      // Same as above — best-effort only.
    }
    const top = blockers[0];
    toast(`${blockers.length} blocking you right now`, {
      description: `Top of queue: ${top.identifier ?? top.id.slice(0, 8)} ${top.title}`,
      action: {
        label: "Open",
        onClick: () => {
          window.location.assign(`${issuesBase}/${top.identifier ?? top.id}`);
        },
      },
      duration: 8000,
    });
  }, [blockers, issuesBase, cid]);

  const updateIssue = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      issuesApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.issues.list(cid!) });
    },
  });

  const handleMarkDone = (issue: Issue) => {
    updateIssue.mutate(
      { id: issue.id, data: { status: "in_review" } },
      {
        onSuccess: () => {
          toast.success(`${issue.identifier ?? issue.id.slice(0, 8)} → in review`);
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Update failed");
        },
      },
    );
  };

  if (!cid) return null;

  // Empty state — celebrate, don't show a card.
  if (blockers.length === 0) {
    if (!issues) return null; // still loading; show nothing rather than flashing empty
    return (
      <section
        aria-label="Your queue"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.02] px-4 py-3"
      >
        <span className="inline-flex items-center gap-2 text-[12.5px] text-foreground/75">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400/80" />
          Nothing blocking you. Ship something.
        </span>
        <Link
          to={issuesBase}
          className="text-[11px] text-muted-foreground/65 hover:text-foreground/85 transition-colors"
        >
          Browse all issues
        </Link>
      </section>
    );
  }

  return (
    <section
      aria-label="Blocking you right now"
      className="flex flex-col gap-2.5 rounded-xl border border-rose-400/25 bg-rose-400/[0.02] p-4"
    >
      <header className="flex flex-wrap items-baseline gap-2.5">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/75">
          <span className="inline-flex h-1.5 w-1.5 rounded-full bg-rose-400/60" />
          Blocking you
        </span>
        <span className="numeric text-[11px] text-muted-foreground/60">
          {blockers.length} item{blockers.length === 1 ? "" : "s"} need your attention
        </span>
      </header>

      <ol className="flex flex-col">
        {visible.map((issue, idx) => {
          const prioKey = issue.priority ?? "medium";
          const prioDot = PRIORITY_DOT[prioKey] ?? "bg-muted-foreground/40";
          const prioLabel = PRIORITY_LABEL[prioKey] ?? "P2";
          const idDisplay = issue.identifier ?? issue.id.slice(0, 8);
          const isBlocked = issue.status === "blocked";
          return (
            <li
              key={issue.id}
              className={cn(
                "group flex items-center gap-3 rounded-md px-2 py-2 transition-colors",
                "hover:bg-white/[0.02]",
              )}
            >
              <span className="numeric w-4 shrink-0 text-[11px] tabular-nums text-muted-foreground/45">
                {idx + 1}.
              </span>
              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", prioDot)} />
              <span className="numeric w-[28px] shrink-0 text-[10px] uppercase tracking-[0.08em] text-muted-foreground/65">
                {prioLabel}
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-full border px-1.5 py-[1px] text-[9.5px] uppercase tracking-[0.06em]",
                  isBlocked
                    ? "border-rose-400/30 text-rose-400/85"
                    : "border-border/40 text-muted-foreground/65",
                )}
              >
                {isBlocked ? "blocked" : "todo"}
              </span>
              <Link
                to={`${issuesBase}/${idDisplay}`}
                className="flex min-w-0 flex-1 items-center gap-2 no-underline text-inherit"
              >
                <span className="numeric font-mono text-[11px] text-muted-foreground/65">
                  {idDisplay}
                </span>
                <span className="truncate text-[13px] text-foreground/85 group-hover:text-foreground">
                  {issue.title}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => handleMarkDone(issue)}
                disabled={updateIssue.isPending}
                className="hidden shrink-0 items-center gap-1 rounded-md border border-border/35 px-2 py-1 text-[10.5px] text-muted-foreground/75 transition-colors hover:border-emerald-400/40 hover:bg-emerald-400/[0.04] hover:text-emerald-400/90 disabled:opacity-50 group-hover:inline-flex"
                title="Mark in review (agent will pick it up)"
              >
                <CheckCircle2 className="h-3 w-3" />
                I did it
              </button>
            </li>
          );
        })}
      </ol>

      {overflowCount > 0 && (
        <Link
          to={`${issuesBase}?status=blocked`}
          className="inline-flex items-center gap-1 self-start px-2 text-[11px] text-muted-foreground/70 transition-colors hover:text-foreground/90"
        >
          <span>+ {overflowCount} more</span>
          <ArrowRight className="h-3 w-3" />
        </Link>
      )}
    </section>
  );
}
