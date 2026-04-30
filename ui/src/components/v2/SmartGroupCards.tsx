import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { SmartGroup } from "@/lib/smartGroups";

const DISMISS_KEY = "paperclip:smartGroupsDismissed";

function readDismissed(): Set<string> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(DISMISS_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

interface Props {
  groups: SmartGroup[];
  onSelect: (group: SmartGroup) => void;
}

export function SmartGroupCards({ groups, onSelect }: Props) {
  const [dismissed, setDismissed] = useState<Set<string>>(() => readDismissed());

  useEffect(() => {
    sessionStorage.setItem(DISMISS_KEY, JSON.stringify([...dismissed]));
  }, [dismissed]);

  const visible = groups.filter((g) => !dismissed.has(g.key));
  if (visible.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 px-3 py-2">
      {visible.map((g) => (
        <div
          key={g.key}
          className="group flex items-center gap-2 rounded-lg border border-border/20 bg-white/[0.02] px-3 py-1.5 text-[12px] text-foreground/80 transition-colors hover:bg-white/[0.04]"
        >
          <button onClick={() => onSelect(g)} className="cursor-pointer">
            {g.label}
          </button>
          <button
            aria-label="Dismiss"
            onClick={() => setDismissed((prev) => new Set(prev).add(g.key))}
            className="text-muted-foreground/40 hover:text-muted-foreground/70"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ))}
    </div>
  );
}
