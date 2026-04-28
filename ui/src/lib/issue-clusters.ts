/**
 * Auto-cluster related issues from a focal issue's perspective.
 *
 * The operator's pain: 100+ open issues, many of which are sub-pieces of one
 * bigger thing (e.g. MISA-300/301/302 are all the Retell launch). Linear has
 * sub-issues, but the relationship is human-input. This module surfaces
 * relationships *automatically* by walking three signals:
 *
 *   - same project, recent activity
 *   - shared agent participants (active agent threads)
 *   - lexical similarity (shared identifier prefix or title overlap)
 *
 * NOTE: parent/child subtree relationships are NOT computed here — they're
 * already rendered by IssueProperties.tsx + IssueDetail.tsx via the dedicated
 * `childIssues` query. This module surfaces the OTHER three relationship
 * kinds that no existing surface auto-derives.
 *
 * Pure module — no React, no fetch. Unit-testable.
 */

import type { Agent, Issue, Project } from "@paperclipai/shared";

export type ClusterKind = "project" | "agent-thread" | "lexical";

export interface IssueCluster {
  kind: ClusterKind;
  label: string;
  rationale: string;
  issues: Issue[];
}

const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const PROJECT_CAP = 5;
const AGENT_THREAD_CAP = 5;
const LEXICAL_CAP = 3;
const IDENTIFIER_PREFIX_MIN = 4; // "MISA" alone is too broad; "MISA-30" is a real cluster
const TITLE_SIM_THRESHOLD = 0.6;

const ACTIVE_STATUSES = new Set(["in_progress", "in_review", "blocked", "todo"]);

/**
 * Return non-empty clusters of issues related to `focal`. Earlier buckets win
 * dedup — an issue that qualifies for `project` AND `lexical` only appears in
 * `project` (it's the more specific signal here).
 */
export function clusterIssues(
  focal: Issue,
  all: Issue[],
  _agents: Agent[],
  _projects: Project[],
  options: {
    now?: number;
    titleSimThreshold?: number;
  } = {},
): IssueCluster[] {
  const now = options.now ?? Date.now();
  const titleThreshold = options.titleSimThreshold ?? TITLE_SIM_THRESHOLD;
  const seen = new Set<string>([focal.id]);
  const clusters: IssueCluster[] = [];

  // Bucket 1: same project, recently touched, still active
  if (focal.projectId) {
    const matches = all
      .filter((i) => {
        if (seen.has(i.id)) return false;
        if (i.projectId !== focal.projectId) return false;
        if (!ACTIVE_STATUSES.has(i.status)) return false;
        const t = new Date(i.updatedAt).getTime();
        return Number.isFinite(t) && now - t <= RECENT_WINDOW_MS;
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, PROJECT_CAP);
    if (matches.length > 0) {
      for (const m of matches) seen.add(m.id);
      clusters.push({
        kind: "project",
        label: `Active in this project`,
        rationale: `${matches.length} other active issue${matches.length === 1 ? "" : "s"} updated in the last 7 days`,
        issues: matches,
      });
    }
  }

  // Bucket 2: shared agent thread (overlapping participantAgentIds, active)
  const focalAgents = participantAgentIdsOf(focal);
  if (focalAgents.size > 0) {
    const matches = all
      .filter((i) => {
        if (seen.has(i.id)) return false;
        if (!ACTIVE_STATUSES.has(i.status)) return false;
        const ids = participantAgentIdsOf(i);
        for (const id of ids) {
          if (focalAgents.has(id)) return true;
        }
        return false;
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, AGENT_THREAD_CAP);
    if (matches.length > 0) {
      for (const m of matches) seen.add(m.id);
      clusters.push({
        kind: "agent-thread",
        label: `Same agents are working`,
        rationale: `${matches.length} issue${matches.length === 1 ? "" : "s"} share at least one participant agent`,
        issues: matches,
      });
    }
  }

  // Bucket 3: lexical similarity — shared identifier prefix OR title overlap
  const focalPrefix = identifierPrefix(focal.identifier);
  const focalTokens = titleTokens(focal.title);
  const matches = all
    .filter((i) => {
      if (seen.has(i.id)) return false;
      // Identifier prefix: requires both sides have a prefix and they share ≥ MIN chars
      if (focalPrefix && i.identifier) {
        const theirs = identifierPrefix(i.identifier);
        if (theirs && sharedPrefixLength(focalPrefix, theirs) >= IDENTIFIER_PREFIX_MIN) return true;
      }
      // Title overlap
      const sim = jaccard(focalTokens, titleTokens(i.title));
      return sim >= titleThreshold;
    })
    .slice(0, LEXICAL_CAP);
  if (matches.length > 0) {
    clusters.push({
      kind: "lexical",
      label: `Looks similar`,
      rationale: `${matches.length} issue${matches.length === 1 ? "" : "s"} share a prefix or title language with this one`,
      issues: matches,
    });
  }

  return clusters;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function participantAgentIdsOf(issue: Issue): Set<string> {
  const ids = new Set<string>();
  if (issue.assigneeAgentId) ids.add(issue.assigneeAgentId);
  // Issue type may have participantAgentIds[] depending on schema version
  const maybe = (issue as unknown as { participantAgentIds?: string[] }).participantAgentIds;
  if (Array.isArray(maybe)) for (const id of maybe) ids.add(id);
  return ids;
}

/** "MISA-300" → "MISA-30" (drop trailing digit so "MISA-300/301/302" cluster). */
function identifierPrefix(identifier: string | null | undefined): string {
  if (!identifier) return "";
  // Strip last 1-2 trailing digits — yields project prefix + leading number
  const m = identifier.match(/^(.*?-\d{1,4})\d{0,2}$/i);
  if (m) {
    // Take the prefix that has at least one digit but at least 2 chars beyond the dash
    const base = m[1];
    return base.length > IDENTIFIER_PREFIX_MIN ? base.slice(0, -1) : base;
  }
  return identifier;
}

function sharedPrefixLength(a: string, b: string): number {
  const len = Math.min(a.length, b.length);
  let i = 0;
  while (i < len && a[i].toLowerCase() === b[i].toLowerCase()) i++;
  return i;
}

const STOP_WORDS = new Set([
  "a", "an", "and", "the", "to", "of", "in", "for", "on", "at",
  "is", "are", "be", "was", "were", "this", "that", "with", "by",
  "or", "if", "then", "from", "as", "it", "its",
]);

function titleTokens(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .replace(/[^\w\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t)),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const t of a) if (b.has(t)) intersection++;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}
