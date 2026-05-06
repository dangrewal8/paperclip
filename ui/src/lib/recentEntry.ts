/**
 * RecentEntry: union type for the Issue summary rail's Recent feed.
 *
 * The rail merges three streams that operators care about on a single issue:
 *   - structured activity events (status changes, assignments, etc.)
 *   - operator/agent comments
 *   - agent run summaries
 *
 * Each entry carries a `createdAt` ISO string so the merger can sort
 * them on a single timeline regardless of source.
 */
export type RecentEntry =
  | {
      kind: "activity";
      id: string;
      action: string;
      details?: Record<string, unknown> | null;
      createdAt: string;
    }
  | {
      kind: "comment";
      id: string;
      authorName: string;
      body: string;
      createdAt: string;
    }
  | {
      kind: "run";
      id: string;
      agentName: string;
      status: string;
      createdAt: string;
      summary?: string | null;
      /** One-line snapshot of what the agent is currently doing (in-flight runs only). */
      liveActivity?: string | null;
    };

/**
 * Merge multiple RecentEntry sources into a single timeline,
 * sorted descending by createdAt, then sliced to `limit`.
 *
 * Pure: no side effects, easy to test. Stable for entries with
 * identical timestamps (preserves source-order when ties occur).
 */
export function mergeRecentEntries(
  sources: RecentEntry[][],
  limit = 5,
): RecentEntry[] {
  const merged: RecentEntry[] = [];
  for (const list of sources) {
    for (const entry of list) merged.push(entry);
  }
  merged.sort((a, b) => {
    const ta = new Date(a.createdAt).getTime();
    const tb = new Date(b.createdAt).getTime();
    return tb - ta;
  });
  return merged.slice(0, Math.max(0, limit));
}
