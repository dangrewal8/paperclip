/**
 * Pure helpers for the Recap page. Extracted so bucketing, period filtering,
 * and activity-derived summary logic can be unit-tested without mounting the
 * page. The Recap page is the entire value of "what shipped this week" and
 * silent regressions in this aggregation logic are the easiest way to lose
 * operator trust.
 */

import type { ActivityEvent, Issue } from "@paperclipai/shared";

type Activity = ActivityEvent;

export type Period = "today" | "week" | "month" | "all";

export const PERIOD_MS: Record<Period, number | null> = {
  today: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
  all: null,
};

export const PERIOD_LABEL: Record<Period, string> = {
  today: "Today",
  week: "Last 7 days",
  month: "Last 30 days",
  all: "All time",
};

export const CLOSED_STATUSES = new Set(["done", "cancelled"]);

export function isWithinPeriod(
  iso: string | Date | null | undefined,
  period: Period,
  now: number = Date.now(),
): boolean {
  if (period === "all") return true;
  if (!iso) return false;
  const t = iso instanceof Date ? iso.getTime() : new Date(iso).getTime();
  if (!Number.isFinite(t)) return false;
  return now - t <= (PERIOD_MS[period] ?? 0);
}

export interface ActivityIssueSummary {
  snippet: string | null;
  closedBy: string | null;
  closedAt: string | null;
}

/**
 * Walk an activity stream and pull the most recent close-out signals for an
 * issue: the comment that explains what shipped, plus the moment the status
 * went to a closed state. Latest comment_added event usually contains the
 * "## Done — ..." summary the agent wrote when wrapping up.
 */
export function pickSummaryFromActivity(
  issueId: string,
  activity: Activity[] | undefined,
): ActivityIssueSummary {
  if (!activity) return { snippet: null, closedBy: null, closedAt: null };
  let snippet: string | null = null;
  let closedBy: string | null = null;
  let closedAt: string | null = null;
  for (const ev of activity) {
    if (ev.entityType !== "issue" || ev.entityId !== issueId) continue;
    if (
      !closedAt &&
      ev.action === "issue.updated" &&
      typeof (ev.details as Record<string, unknown> | null)?.status === "string" &&
      CLOSED_STATUSES.has((ev.details as Record<string, unknown>).status as string)
    ) {
      closedAt = typeof ev.createdAt === "string" ? ev.createdAt : new Date(ev.createdAt).toISOString();
      closedBy = ev.agentId ?? ev.actorId ?? null;
    }
    if (
      !snippet &&
      ev.action === "issue.comment_added" &&
      typeof (ev.details as Record<string, unknown> | null)?.bodySnippet === "string"
    ) {
      const raw = (ev.details as Record<string, unknown>).bodySnippet as string;
      snippet = raw.replace(/\s+/g, " ").trim();
    }
    if (snippet && closedAt) break;
  }
  return { snippet, closedBy, closedAt };
}

export interface RecapSection<T> {
  key: string;
  label: string;
  items: T[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Bucket closed issues into Today / Yesterday / Earlier-this-week / Earlier
 * sections. Empty sections are omitted so the rendered page only shows
 * sections that actually have content.
 */
export function bucketByPeriod<T extends Issue & { closedAt?: string | Date | null }>(
  closed: T[],
  now: number = Date.now(),
): Array<RecapSection<T>> {
  const today: T[] = [];
  const yesterday: T[] = [];
  const thisWeek: T[] = [];
  const earlier: T[] = [];
  for (const i of closed) {
    // Bucket strictly by close time — falling back to updatedAt mis-classifies
    // a 3-week-old issue that just got a comment edit into "Today".
    const iso = i.closedAt;
    const t = iso instanceof Date ? iso.getTime() : iso ? new Date(iso).getTime() : NaN;
    if (!Number.isFinite(t)) {
      earlier.push(i);
      continue;
    }
    const ageMs = now - t;
    if (ageMs <= DAY_MS) today.push(i);
    else if (ageMs <= 2 * DAY_MS) yesterday.push(i);
    else if (ageMs <= 7 * DAY_MS) thisWeek.push(i);
    else earlier.push(i);
  }
  const sections: Array<RecapSection<T>> = [];
  if (today.length) sections.push({ key: "today", label: "Today", items: today });
  if (yesterday.length) sections.push({ key: "yesterday", label: "Yesterday", items: yesterday });
  if (thisWeek.length) sections.push({ key: "week", label: "Earlier this week", items: thisWeek });
  if (earlier.length) sections.push({ key: "earlier", label: "Earlier", items: earlier });
  return sections;
}
