/**
 * Canonical status & priority color definitions.
 *
 * Every component that renders a status indicator (StatusIcon, StatusBadge,
 * agent status dots, etc.) should import from here so colors stay consistent.
 */

// ---------------------------------------------------------------------------
// Issue status colors
// ---------------------------------------------------------------------------

/** StatusIcon circle: text + border classes */
export const issueStatusIcon: Record<string, string> = {
  backlog: "text-muted-foreground/60 border-muted-foreground/50",
  todo: "text-muted-foreground border-muted-foreground",
  in_progress: "text-sky-600 border-sky-600 dark:text-sky-400 dark:border-sky-400",
  in_review: "text-amber-600 border-amber-600 dark:text-amber-400 dark:border-amber-400",
  done: "text-emerald-600 border-emerald-600 dark:text-emerald-400 dark:border-emerald-400",
  cancelled: "text-neutral-500 border-neutral-500",
  blocked: "text-red-600 border-red-600 dark:text-red-400 dark:border-red-400",
};

export const issueStatusIconDefault = "text-muted-foreground border-muted-foreground";

/** Text-only color for issue statuses (dropdowns, labels) */
export const issueStatusText: Record<string, string> = {
  backlog: "text-muted-foreground/70",
  todo: "text-muted-foreground",
  in_progress: "text-sky-600 dark:text-sky-400",
  in_review: "text-amber-600 dark:text-amber-400",
  done: "text-emerald-600 dark:text-emerald-400",
  cancelled: "text-neutral-500",
  blocked: "text-red-600 dark:text-red-400",
};

export const issueStatusTextDefault = "text-muted-foreground";

// ---------------------------------------------------------------------------
// Badge colors — used by StatusBadge for all entity types
// ---------------------------------------------------------------------------

// Low-chroma dark-first palette. Pairs tinted backgrounds with matching
// foreground hues so the badge reads as a status chip, not a highlighter.
const tintEmerald = "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
const tintSky = "bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300";
const tintAmber = "bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300";
const tintRed = "bg-red-500/10 text-red-700 dark:bg-red-500/15 dark:text-red-300";
const tintOrange = "bg-orange-500/10 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300";
const tintMuted = "bg-white/5 text-muted-foreground";

export const statusBadge: Record<string, string> = {
  // Agent statuses
  active: tintEmerald,
  running: tintEmerald,
  paused: tintOrange,
  idle: tintMuted,
  archived: tintMuted,

  // Goal statuses
  planned: tintMuted,
  achieved: tintEmerald,
  completed: tintEmerald,

  // Run statuses
  failed: tintRed,
  timed_out: tintOrange,
  succeeded: tintEmerald,
  error: tintRed,
  terminated: tintRed,
  pending: tintAmber,

  // Approval statuses
  pending_approval: tintAmber,
  revision_requested: tintAmber,
  approved: tintEmerald,
  rejected: tintRed,

  // Issue statuses — aligned with the Kanban column tones.
  backlog: tintMuted,
  todo: tintMuted,
  in_progress: tintSky,
  in_review: tintAmber,
  blocked: tintRed,
  done: tintEmerald,
  cancelled: tintMuted,
};

export const statusBadgeDefault = tintMuted;

// ---------------------------------------------------------------------------
// Agent status dot — solid background for small indicator dots
// ---------------------------------------------------------------------------

export const agentStatusDot: Record<string, string> = {
  running: "bg-emerald-500",
  active: "bg-emerald-500",
  paused: "bg-orange-400",
  idle: "bg-muted-foreground/50",
  pending_approval: "bg-amber-400",
  error: "bg-red-500",
  archived: "bg-muted-foreground/40",
};

export const agentStatusDotDefault = "bg-muted-foreground/50";

// ---------------------------------------------------------------------------
// Priority colors
// ---------------------------------------------------------------------------

export const priorityColor: Record<string, string> = {
  critical: "text-rose-400/85",
  high: "text-amber-400/85",
  medium: "text-amber-400/65",
  low: "text-sky-400/70",
};

export const priorityColorDefault = "text-muted-foreground/55";

// ---------------------------------------------------------------------------
// Clinical tone vocabulary
// ---------------------------------------------------------------------------

/**
 * Semantic tone for low-chroma dark-theme indicators. Five buckets keyed by
 * intent, not by color name. Use these everywhere a small dot, badge, or
 * accent text needs to carry status signal at the NextActionsPanel register.
 *
 * NEVER reach for /500 or /600 saturated tones in user-facing surfaces; they
 * read as alert sirens against the dark theme. Always /400 alpha.
 */
export type Tone = "active" | "warn" | "danger" | "ok" | "muted";

export const toneDot: Record<Tone, string> = {
  active: "bg-emerald-400/55",
  warn: "bg-amber-400/55",
  danger: "bg-rose-400/60",
  ok: "bg-sky-400/45",
  muted: "bg-muted-foreground/20",
};

export const toneText: Record<Tone, string> = {
  active: "text-emerald-400/85",
  warn: "text-amber-400/85",
  danger: "text-rose-400/85",
  ok: "text-sky-400/85",
  muted: "text-muted-foreground/65",
};

export const toneBorder: Record<Tone, string> = {
  active: "border-emerald-400/35",
  warn: "border-amber-400/30",
  danger: "border-rose-400/30",
  ok: "border-sky-400/30",
  muted: "border-border/35",
};

/** Map an issue status to its canonical tone. */
export function issueStatusTone(status: string): Tone {
  if (status === "blocked") return "danger";
  if (status === "in_review") return "warn";
  if (status === "in_progress") return "ok";
  if (status === "done") return "active";
  return "muted";
}

/** Map a heartbeat run status to its canonical tone. */
export function runStatusTone(status: string): Tone {
  if (status === "running") return "ok";
  if (status === "succeeded") return "active";
  if (status === "failed" || status === "timed_out") return "danger";
  if (status === "queued" || status === "pending") return "warn";
  return "muted";
}
