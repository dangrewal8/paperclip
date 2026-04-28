import { cn } from "../lib/utils";
import type { ReactNode } from "react";

/**
 * Small monospace keyboard-key chip. Use in tooltips, empty states, and
 * footer hints to surface bindings without taking much space.
 *
 * Prefer `<Kbd>N</Kbd>` for single-char keys; `<KbdCombo keys={["⌘","K"]} />`
 * for combos.
 */
export function Kbd({
  children,
  size = "sm",
  className,
}: {
  children: ReactNode;
  size?: "xs" | "sm";
  className?: string;
}) {
  return (
    <kbd
      className={cn(
        "inline-flex items-center justify-center rounded border border-border/70 bg-background/80 font-mono font-medium text-muted-foreground",
        size === "xs"
          ? "h-4 min-w-4 px-1 text-[9px]"
          : "h-5 min-w-5 px-1.5 text-[10px]",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

export function KbdCombo({
  keys,
  size = "sm",
  className,
}: {
  keys: ReadonlyArray<string>;
  size?: "xs" | "sm";
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)}>
      {keys.map((k, i) => (
        <Kbd key={`${k}-${i}`} size={size}>
          {k}
        </Kbd>
      ))}
    </span>
  );
}

/**
 * A "hint" row: label + one or more key chips, dim + small.
 *
 * Example: <KbdHint label="New issue" keys={["N"]} />
 */
export function KbdHint({
  label,
  keys,
  className,
}: {
  label: string;
  keys: ReadonlyArray<string>;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[11px] text-muted-foreground", className)}>
      <span>{label}</span>
      <KbdCombo keys={keys} size="xs" />
    </span>
  );
}
