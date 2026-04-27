import { cn } from "../lib/utils";

export interface Participant {
  id: string;
  name: string;
  kind?: "agent" | "user" | "system";
}

/**
 * Avatar stack for multi-actor context bars (thread header, Kanban card,
 * issue row). Overlap by -6px. +N chip when over `maxShown`.
 *
 * Color-biases the ring by actor kind: emerald for agents, sky for users.
 */
export function ParticipantStack({
  participants,
  maxShown = 3,
  size = "sm",
  className,
}: {
  participants: ReadonlyArray<Participant>;
  maxShown?: number;
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  const shown = participants.slice(0, maxShown);
  const extra = Math.max(0, participants.length - shown.length);
  const dims =
    size === "xs" ? "h-4 w-4 text-[8px]" : size === "md" ? "h-6 w-6 text-[10px]" : "h-5 w-5 text-[9px]";
  return (
    <span className={cn("inline-flex items-center -space-x-1.5", className)}>
      {shown.map((p) => {
        const initials = p.name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0])
          .join("")
          .toUpperCase();
        const ring =
          p.kind === "agent"
            ? "ring-emerald-500/30"
            : p.kind === "system"
              ? "ring-amber-500/30"
              : "ring-sky-500/30";
        return (
          <span
            key={p.id}
            title={p.name}
            aria-label={p.name}
            className={cn(
              "inline-flex items-center justify-center rounded-full bg-background/90 font-semibold uppercase ring-2 ring-background",
              "text-muted-foreground",
              dims,
              ring,
            )}
          >
            {initials || "?"}
          </span>
        );
      })}
      {extra > 0 && (
        <span
          className={cn(
            "inline-flex items-center justify-center rounded-full bg-background/90 font-semibold text-muted-foreground ring-2 ring-background",
            dims,
          )}
          title={`+${extra} more`}
        >
          +{extra}
        </span>
      )}
    </span>
  );
}
