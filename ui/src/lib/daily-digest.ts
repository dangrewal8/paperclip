/**
 * Pure helpers for the DailyDigest component. Extracted so the date math,
 * delta classification, and headline copy can be unit-tested without mounting
 * the component or stubbing four React Query subscribers.
 */

import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export const DAY_MS = 24 * 60 * 60 * 1000;

export function startOfDay(d: Date | number): number {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}

export function inWindow(iso: string | Date | null | undefined, start: number, end: number): boolean {
  if (!iso) return false;
  const t = iso instanceof Date ? iso.getTime() : new Date(iso).getTime();
  return Number.isFinite(t) && t >= start && t < end;
}

export function deltaIcon(delta: number): LucideIcon {
  if (delta > 0) return TrendingUp;
  if (delta < 0) return TrendingDown;
  return Minus;
}

export function deltaColor(delta: number, invert = false): string {
  if (delta === 0) return "text-muted-foreground/50";
  const positive = invert ? delta < 0 : delta > 0;
  return positive ? "text-emerald-400/75" : "text-rose-400/75";
}

export interface DigestSummaryShape {
  todayDoneCount: number;
  todayOk: number;
  todayFail: number;
  yestFail: number;
  doneDelta: number;
}

/**
 * Headline copy for the digest ribbon. Neutral inventory style — no em-dashes,
 * no imperatives. Branches on summary state, returning calmest possible read.
 */
export function computeDigestHeadline(summary: DigestSummaryShape): string {
  if (summary.todayDoneCount === 0 && summary.todayOk === 0) {
    return "Quiet so far today.";
  }
  if (summary.todayFail - summary.yestFail > 2) {
    return `${summary.todayFail} failed today · ${summary.yestFail} yesterday`;
  }
  if (summary.doneDelta > 0) {
    const noun = summary.todayDoneCount === 1 ? "issue" : "issues";
    return `${summary.todayDoneCount} ${noun} moved · +${summary.doneDelta} vs yesterday`;
  }
  if (summary.todayDoneCount > 0) {
    const noun = summary.todayDoneCount === 1 ? "issue" : "issues";
    return `${summary.todayDoneCount} ${noun} moved today.`;
  }
  return "Today so far.";
}
