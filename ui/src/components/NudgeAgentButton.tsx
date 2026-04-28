import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, BellRing } from "lucide-react";
import { issuesApi } from "../api/issues";
import { queryKeys } from "../lib/queryKeys";
import { cn } from "../lib/utils";

interface NudgeAgentButtonProps {
  issueId: string;
  /**
   * Customise the nudge message. Defaults to a polite "any update?" template
   * that reads as a real human follow-up rather than a programmatic ping.
   */
  template?: string;
  /** "icon" for tight contexts (rows), "button" for issue detail header. */
  variant?: "icon" | "button";
  className?: string;
  /** When the issue is not in_progress, render nothing instead of a disabled chip. */
  hideWhenIdle?: boolean;
  status?: string | null;
}

const DEFAULT_TEMPLATE =
  "Any update on this? Quick status would help — even 'still working on X, ETA Y' lands.";

const NUDGEABLE_STATUSES = new Set(["in_progress", "todo", "in_review", "blocked"]);

/**
 * One-click "polite poke" for issues currently owned by an agent.
 *
 * The operator stops being the polling layer: instead of opening the issue,
 * scrolling to the composer, typing a nudge — they tap a single icon and
 * a templated comment lands on the thread. The agent sees it via heartbeat
 * + answers on the same thread.
 *
 * Templates can be customised per-row (e.g., "blocker check" instead of
 * "any update") via the `template` prop. Posts as the current user via the
 * existing `/api/issues/:id/comments` endpoint — no new infra.
 */
export function NudgeAgentButton({
  issueId,
  template = DEFAULT_TEMPLATE,
  variant = "icon",
  className,
  hideWhenIdle = true,
  status,
}: NudgeAgentButtonProps) {
  const queryClient = useQueryClient();
  const [justNudged, setJustNudged] = useState(false);

  const nudge = useMutation({
    mutationFn: () => issuesApi.addComment(issueId, template),
    onSuccess: () => {
      setJustNudged(true);
      window.setTimeout(() => setJustNudged(false), 2400);
      queryClient.invalidateQueries({ queryKey: queryKeys.issues.detail(issueId) });
    },
  });

  if (hideWhenIdle && status && !NUDGEABLE_STATUSES.has(status)) {
    return null;
  }

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!nudge.isPending) nudge.mutate();
        }}
        disabled={nudge.isPending}
        title={justNudged ? "Nudge sent" : "Nudge agent for an update"}
        aria-label="Nudge agent for an update"
        className={cn(
          "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors",
          justNudged
            ? "text-emerald-500"
            : "text-muted-foreground/50 hover:bg-white/[0.06] hover:text-foreground",
          nudge.isPending && "opacity-50 cursor-wait",
          className,
        )}
      >
        {justNudged ? <BellRing className="h-3 w-3" /> : <Bell className="h-3 w-3" />}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => nudge.mutate()}
      disabled={nudge.isPending}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-border/60 px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-border hover:text-foreground hover:bg-white/[0.03]",
        justNudged && "border-emerald-500/40 text-emerald-500",
        nudge.isPending && "opacity-60 cursor-wait",
        className,
      )}
    >
      {justNudged ? <BellRing className="h-3 w-3" /> : <Bell className="h-3 w-3" />}
      <span>{justNudged ? "Nudged" : "Nudge agent"}</span>
    </button>
  );
}
