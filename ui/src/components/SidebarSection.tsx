import type { ReactNode } from "react";

interface SidebarSectionProps {
  label: string;
  count?: number | null;
  children: ReactNode;
}

export function SidebarSection({ label, count, children }: SidebarSectionProps) {
  return (
    <div>
      <div className="flex items-center justify-between px-3 py-1 text-[10px] font-medium uppercase tracking-widest font-mono text-muted-foreground/40 dark:text-muted-foreground/50">
        <span>{label}</span>
        {count != null && count > 0 && (
          <span className="numeric text-muted-foreground/40 dark:text-muted-foreground/50">{count}</span>
        )}
      </div>
      <div className="flex flex-col gap-[3px] mt-0.5">{children}</div>
    </div>
  );
}
