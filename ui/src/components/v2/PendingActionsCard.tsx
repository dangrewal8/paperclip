import { Button } from "@/components/ui/button";
import { Check, X, Unlock, MessageSquare } from "lucide-react";
import type { PendingAction } from "@/lib/pendingActions";

interface Props {
  actions: PendingAction[];
  onAct: (action: PendingAction) => void;
}

const iconFor = {
  approve: Check,
  request_changes: X,
  resolve_blocker: Unlock,
  reply_to_agent: MessageSquare,
} as const;

export function PendingActionsCard({ actions, onAct }: Props) {
  if (actions.length === 0) {
    return (
      <section className="rounded-xl border border-border/20 bg-background/20 p-3">
        <header className="mb-1 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground/55">
          Your pending actions
        </header>
        <p className="text-[12px] text-muted-foreground/65">Nothing waiting on you here.</p>
      </section>
    );
  }
  return (
    <section className="rounded-xl border border-amber-400/15 bg-amber-400/[0.04] p-3">
      <header className="mb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-amber-300/85">
        Your pending actions
      </header>
      <div className="flex flex-col gap-1.5">
        {actions.map((a, i) => {
          const Icon = iconFor[a.kind];
          return (
            <Button
              key={`${a.kind}-${a.approvalId ?? i}`}
              variant="ghost"
              size="sm"
              onClick={() => onAct(a)}
              className="justify-start gap-2 text-[12px]"
            >
              <Icon className="h-3.5 w-3.5" />
              {a.label}
              {a.hint && <span className="ml-auto text-[10px] text-muted-foreground/55">{a.hint}</span>}
            </Button>
          );
        })}
      </div>
    </section>
  );
}
