import { cn } from "../lib/utils";

export type StatusTone =
  | "running"
  | "idle"
  | "error"
  | "warning"
  | "muted"
  | "pending";

interface StatusDotProps {
  tone: StatusTone;
  label?: string;
  className?: string;
  pulse?: boolean;
  size?: "sm" | "md";
}

const TONE_STYLES: Record<StatusTone, { dot: string; text: string }> = {
  running: {
    dot: "bg-emerald-500",
    text: "text-emerald-600 dark:text-emerald-400",
  },
  idle: {
    dot: "bg-muted-foreground/50",
    text: "text-muted-foreground",
  },
  error: {
    dot: "bg-red-500",
    text: "text-red-600 dark:text-red-400",
  },
  warning: {
    dot: "bg-amber-500",
    text: "text-amber-600 dark:text-amber-400",
  },
  muted: {
    dot: "bg-muted-foreground/35",
    text: "text-muted-foreground",
  },
  pending: {
    dot: "bg-sky-500",
    text: "text-sky-600 dark:text-sky-400",
  },
};

/**
 * Solid status dot + optional label.
 *
 * Flat and calm by design — no glow, no gradient. Clinical-dashboard register
 * (see docs/superpowers/plans/2026-04-21-ui-redesign-mv.md R-series research).
 */
export function StatusDot({ tone, label, className, pulse, size = "md" }: StatusDotProps) {
  const s = TONE_STYLES[tone];
  const diameter = size === "sm" ? "h-1.5 w-1.5" : "h-2 w-2";
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className={cn("relative inline-flex shrink-0", diameter)}>
        {pulse && (
          <span
            className={cn(
              "absolute inline-flex h-full w-full animate-ping rounded-full opacity-70",
              s.dot,
            )}
          />
        )}
        <span className={cn("relative inline-flex rounded-full", diameter, s.dot)} />
      </span>
      {label && (
        <span className={cn("text-[12px] font-medium leading-none", s.text)}>{label}</span>
      )}
    </span>
  );
}
