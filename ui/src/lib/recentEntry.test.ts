// @vitest-environment node

import { describe, expect, it } from "vitest";
import { mergeRecentEntries, type RecentEntry } from "./recentEntry";

const ACTIVITY: RecentEntry = {
  kind: "activity",
  id: "a1",
  action: "issue.updated",
  details: { from: "todo", to: "in_progress" },
  createdAt: "2026-04-28T10:00:00Z",
};

const COMMENT: RecentEntry = {
  kind: "comment",
  id: "c1",
  authorName: "Dan",
  body: "let's pause on this",
  createdAt: "2026-04-28T11:00:00Z",
};

const RUN: RecentEntry = {
  kind: "run",
  id: "r1",
  agentName: "MISA",
  status: "succeeded",
  createdAt: "2026-04-28T12:00:00Z",
  summary: "fixed the typo",
};

describe("mergeRecentEntries", () => {
  it("returns empty when given no sources", () => {
    expect(mergeRecentEntries([])).toEqual([]);
  });

  it("merges multiple sources and sorts descending by createdAt", () => {
    const merged = mergeRecentEntries([[ACTIVITY], [COMMENT], [RUN]]);
    expect(merged.map((e) => e.id)).toEqual(["r1", "c1", "a1"]);
  });

  it("respects the limit parameter", () => {
    const merged = mergeRecentEntries([[ACTIVITY, COMMENT, RUN]], 2);
    expect(merged.map((e) => e.id)).toEqual(["r1", "c1"]);
  });

  it("uses default limit of 5", () => {
    const many: RecentEntry[] = Array.from({ length: 10 }, (_, i) => ({
      kind: "activity" as const,
      id: `a${i}`,
      action: "issue.updated",
      details: null,
      createdAt: new Date(2026, 3, 28, 0, i).toISOString(),
    }));
    const merged = mergeRecentEntries([many]);
    expect(merged).toHaveLength(5);
  });

  it("preserves all kinds in the merged stream", () => {
    const merged = mergeRecentEntries([[ACTIVITY], [COMMENT], [RUN]]);
    const kinds = merged.map((e) => e.kind).sort();
    expect(kinds).toEqual(["activity", "comment", "run"]);
  });

  it("handles single empty source list gracefully", () => {
    expect(mergeRecentEntries([[]], 5)).toEqual([]);
  });

  it("treats a non-positive limit as zero", () => {
    expect(mergeRecentEntries([[ACTIVITY]], 0)).toEqual([]);
    expect(mergeRecentEntries([[ACTIVITY]], -3)).toEqual([]);
  });
});
