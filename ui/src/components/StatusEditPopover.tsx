import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Check } from "lucide-react";
import { ISSUE_STATUSES, type IssueStatus } from "@paperclipai/shared";
import { StatusIcon } from "./StatusIcon";
import { cn } from "../lib/utils";
import { issueStatusText } from "../lib/status-colors";

const STATUS_LABEL: Record<IssueStatus, string> = {
  backlog: "Backlog",
  todo: "Todo",
  in_progress: "In progress",
  in_review: "In review",
  done: "Done",
  blocked: "Blocked",
  cancelled: "Cancelled",
};

const ORDER: IssueStatus[] = [
  "todo",
  "in_progress",
  "in_review",
  "done",
  "blocked",
  "backlog",
  "cancelled",
];

/**
 * Click-to-edit status. Wraps a `StatusIcon` (so it drops into IssueRow's
 * existing trigger slot without layout shift) and pops a small radio list of
 * status options. Optimistic update is the caller's responsibility — this
 * component is presentational + invokes `onChange` once the user picks.
 *
 * Keyboard:
 *   - Enter / Space on trigger → opens
 *   - Arrow + Enter inside list → moves selection
 *   - Esc → closes
 */
export function StatusEditPopover({
  current,
  onChange,
  disabled,
  className,
}: {
  current: string;
  onChange: (next: IssueStatus) => void;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  if (disabled) {
    return <StatusIcon status={current} className={className} />;
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Status: ${STATUS_LABEL[current as IssueStatus] ?? current}. Click to change.`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen(true);
          }}
          className={cn(
            "inline-flex h-4 w-4 items-center justify-center rounded-full transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            className,
          )}
        >
          <StatusIcon status={current} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={6}
        className="w-44 p-1"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col gap-px">
          {ORDER.map((s) => {
            const isCurrent = s === current;
            return (
              <button
                key={s}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isCurrent) onChange(s);
                  setOpen(false);
                }}
                className={cn(
                  "group flex items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-[12.5px] transition-colors",
                  isCurrent
                    ? "bg-white/[0.06] text-foreground"
                    : "text-foreground/85 hover:bg-white/[0.04] hover:text-foreground",
                )}
              >
                <StatusIcon status={s} />
                <span className={cn("flex-1", issueStatusText[s])}>{STATUS_LABEL[s]}</span>
                {isCurrent && <Check className="h-3 w-3 text-muted-foreground/70" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
