import { Plus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KbdHint } from "./Kbd";
import type { ReactNode } from "react";

export interface EmptyStateHint {
  label: string;
  keys: ReadonlyArray<string>;
}

interface EmptyStateProps {
  icon: LucideIcon;
  message: string;
  description?: ReactNode;
  action?: string;
  onAction?: () => void;
  hints?: ReadonlyArray<EmptyStateHint>;
}

/**
 * Clinical-register empty state: quiet iconography, one-line headline,
 * optional description, optional primary action, and an optional row of
 * keyboard-shortcut hints so dev users can discover bindings without
 * hunting through help.
 */
export function EmptyState({ icon: Icon, message, description, action, onAction, hints }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full border border-border/60 bg-background/40">
        <Icon className="h-4 w-4 text-muted-foreground/60" />
      </div>
      <p className="mb-1 text-[14px] font-medium text-foreground">{message}</p>
      {description && (
        <div className="mb-4 max-w-sm text-[12px] text-muted-foreground">{description}</div>
      )}
      {action && onAction && (
        <Button onClick={onAction}>
          <Plus className="mr-1.5 h-4 w-4" />
          {action}
        </Button>
      )}
      {hints && hints.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          {hints.map((h) => (
            <KbdHint key={`${h.label}-${h.keys.join("-")}`} label={h.label} keys={h.keys} />
          ))}
        </div>
      )}
    </div>
  );
}
