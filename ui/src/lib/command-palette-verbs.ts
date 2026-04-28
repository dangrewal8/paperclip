/**
 * Verb registry + deterministic parser for the Cmd-K command palette.
 *
 * Closed verb set, no LLM intent inference. Every keystroke runs through
 * parseVerb to detect a leading verb token, then findIssueByToken /
 * findAgentByToken / matchStatus resolve the args. This module is pure:
 * no DOM, no React, no fetch. The whole verb router is unit-testable
 * end-to-end without mounting the dialog.
 */

import type { Agent, Issue, IssueStatus } from "@paperclipai/shared";
import {
  type LucideIcon,
  Activity,
  Archive,
  ArrowRight,
  Bell,
  Bot,
  CircleDot,
  Eye,
  MessageSquare,
  SquarePen,
} from "lucide-react";

export type VerbId =
  | "assign"
  | "status"
  | "comment"
  | "nudge"
  | "open"
  | "chat"
  | "new"
  | "review"
  | "archive"
  | "set";

export interface VerbDef {
  id: VerbId;
  trigger: string[];
  label: string;
  hint: string;
  icon: LucideIcon;
}

export const VERBS: VerbDef[] = [
  { id: "assign", trigger: ["assign"], label: "assign", hint: "<agent> <title>", icon: Bot },
  { id: "status", trigger: ["status", "set"], label: "status", hint: "<issue> <status>", icon: Activity },
  { id: "comment", trigger: ["comment"], label: "comment", hint: "<issue> <text>", icon: MessageSquare },
  { id: "nudge", trigger: ["nudge", "ping"], label: "nudge", hint: "<issue>", icon: Bell },
  { id: "open", trigger: ["open", "go", "show"], label: "open", hint: "<issue-or-page>", icon: ArrowRight },
  { id: "chat", trigger: ["chat", "talk"], label: "chat", hint: "<issue>", icon: MessageSquare },
  { id: "new", trigger: ["new", "create"], label: "new", hint: "<title>", icon: SquarePen },
  { id: "review", trigger: ["review"], label: "review", hint: "<issue>", icon: Eye },
  { id: "archive", trigger: ["archive"], label: "archive", hint: "<issue>", icon: Archive },
];

export const STATUS_VOCAB: Array<{ value: IssueStatus; aliases: string[]; label: string }> = [
  { value: "todo", aliases: ["todo", "to-do"], label: "Todo" },
  { value: "in_progress", aliases: ["progress", "in_progress", "in-progress", "wip"], label: "In progress" },
  { value: "in_review", aliases: ["review", "in_review", "in-review"], label: "In review" },
  { value: "done", aliases: ["done", "complete", "completed"], label: "Done" },
  { value: "blocked", aliases: ["blocked", "block"], label: "Blocked" },
  { value: "backlog", aliases: ["backlog"], label: "Backlog" },
  { value: "cancelled", aliases: ["cancelled", "canceled", "cancel"], label: "Cancelled" },
];

// Re-export for symmetry with the icon (keeps consumers from importing a
// random icon from lucide-react when they only need this one for fallback).
export const VerbFallbackIcon = CircleDot;

export interface ParsedVerb {
  verb: VerbDef;
  rest: string;
  /** Words after the verb, normalized to trim+split. */
  tokens: string[];
}

export function parseVerb(query: string): ParsedVerb | null {
  const trimmed = query.trim();
  if (!trimmed) return null;
  const space = trimmed.indexOf(" ");
  const head = (space === -1 ? trimmed : trimmed.slice(0, space)).toLowerCase();
  const rest = space === -1 ? "" : trimmed.slice(space + 1).trim();
  const verb = VERBS.find((v) => v.trigger.includes(head));
  if (!verb) return null;
  const tokens = rest ? rest.split(/\s+/) : [];
  return { verb, rest, tokens };
}

/**
 * Resolve an issue from a free-form token. Tries identifier exact match
 * first (MISA-160 / case-insensitive), then identifier prefix (MISA-1 →
 * MISA-160), then title-contains as last resort. Returns null if nothing
 * matches.
 */
export function findIssueByToken(token: string, issues: Issue[]): Issue | null {
  if (!token) return null;
  const t = token.toLowerCase();
  const byId = issues.find(
    (i) => (i.identifier ?? "").toLowerCase() === t || i.id === token,
  );
  if (byId) return byId;
  const byIdentifierPrefix = issues.find((i) => (i.identifier ?? "").toLowerCase().startsWith(t));
  if (byIdentifierPrefix) return byIdentifierPrefix;
  return issues.find((i) => i.title.toLowerCase().includes(t)) ?? null;
}

/**
 * Resolve an agent from a free-form token. Exact match on the first word of
 * the agent's name, on its urlKey, or on its role wins. Otherwise prefix
 * match on the full name. Null when nothing matches.
 */
export function findAgentByToken(token: string, agents: Agent[]): Agent | null {
  if (!token) return null;
  const t = token.toLowerCase();
  const exact = agents.find((a) => {
    const firstWord = a.name.split(/\s+/)[0]?.toLowerCase();
    return firstWord === t || a.urlKey === t || a.role === t;
  });
  if (exact) return exact;
  return agents.find((a) => a.name.toLowerCase().startsWith(t)) ?? null;
}

/**
 * Map a free-form status token to a canonical IssueStatus. Strips hyphens,
 * underscores, and whitespace before lookup so "in-progress", "in_progress",
 * and "in progress" all resolve to "in_progress".
 */
export function matchStatus(token: string): IssueStatus | null {
  if (!token) return null;
  const t = token.toLowerCase().replace(/[-_\s]/g, "");
  const found = STATUS_VOCAB.find((s) => s.aliases.some((a) => a.replace(/[-_\s]/g, "") === t));
  return found?.value ?? null;
}
