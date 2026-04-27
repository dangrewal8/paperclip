import { X } from "lucide-react";
import { cn } from "../lib/utils";
import type { ReactNode } from "react";

/**
 * Attio/Jira/Linear-style filter chip. Inline-X dismissible; active filters
 * stack horizontally above a grid or list. Pair with `FilterChipRow` which
 * provides the "+ Add filter" trailing slot.
 *
 * Size is explicitly small — rounded-md (not pill) so chips read as data
 * filters, not decorative badges. Low-chroma tint on active so they don't
 * scream at the user.
 */
export function FilterChip({
  label,
  value,
  onRemove,
  onClick,
  icon,
  tone = "neutral",
  className,
}: {
  label: string;
  value?: ReactNode;
  onRemove?: () => void;
  onClick?: () => void;
  icon?: ReactNode;
  tone?: "neutral" | "active";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "group inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition-colors",
        tone === "active"
          ? "border-white/15 bg-white/[0.06] text-foreground"
          : "border-border/60 bg-background/40 text-muted-foreground hover:border-border hover:text-foreground",
        onClick && "cursor-pointer",
        className,
      )}
      onClick={onClick}
    >
      {icon && <span className="text-muted-foreground/80">{icon}</span>}
      <span className="font-medium text-muted-foreground/70">{label}</span>
      {value != null && <span className="text-foreground">{value}</span>}
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove filter ${label}`}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="ml-0.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded-sm text-muted-foreground/60 hover:bg-white/[0.08] hover:text-foreground"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}

export function FilterChipRow({
  children,
  className,
  addLabel = "+ Add filter",
  onAdd,
}: {
  children?: ReactNode;
  className?: string;
  addLabel?: string;
  onAdd?: () => void;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {children}
      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center rounded-md border border-dashed border-border/60 px-2 py-0.5 text-[11px] text-muted-foreground/70 transition-colors hover:border-border hover:text-foreground"
        >
          {addLabel}
        </button>
      )}
    </div>
  );
}
