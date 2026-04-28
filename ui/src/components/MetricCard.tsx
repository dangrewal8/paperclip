import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "@/lib/router";

interface MetricCardProps {
  icon: LucideIcon;
  value: string | number;
  label: string;
  description?: ReactNode;
  to?: string;
  onClick?: () => void;
}

export function MetricCard({ icon: Icon, value, label, description, to, onClick }: MetricCardProps) {
  const isClickable = !!(to || onClick);

  const inner = (
    <div className={`h-full px-4 py-4 sm:px-5 sm:py-5 rounded-xl border border-border/35 bg-background/20 transition-colors${isClickable ? " hover:border-border/55 hover:bg-white/[0.02] cursor-pointer" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="numeric text-2xl sm:text-3xl font-medium tracking-tight text-foreground/85">
            {value}
          </p>
          <p className="text-[11px] sm:text-[12px] font-normal text-foreground/65 mt-1">
            {label}
          </p>
          {description && (
            <div className="text-[11px] text-muted-foreground/55 mt-1.5 hidden sm:block">{description}</div>
          )}
        </div>
        <Icon className="h-3.5 w-3.5 text-muted-foreground/40 shrink-0 mt-1.5" />
      </div>
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="no-underline text-inherit h-full" onClick={onClick}>
        {inner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <div className="h-full" onClick={onClick}>
        {inner}
      </div>
    );
  }

  return inner;
}
