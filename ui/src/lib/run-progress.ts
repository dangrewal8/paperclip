/**
 * Distill a parsed transcript into a single-glance progress digest.
 *
 * Surfaces that show in-flight agent runs (Dashboard ActiveAgentsPanel cards,
 * the LiveAgentsTray, the IssueDetailV2 RECENT feed) need the same answer:
 * what is this agent actually doing right now? The digest extracts that
 * answer once so each surface can render the same shape consistently.
 */

import type { TranscriptEntry } from "@/adapters";

export interface ActiveTool {
  name: string;
  /** Brief, one-line description of the tool input (file path, command, query, …). */
  brief: string;
}

export interface RunProgressDigest {
  /**
   * One-line summary of the most recent meaningful activity. Prefers an
   * in-flight tool call, then the latest assistant text, then a thinking
   * note or stderr message. Null when there is nothing substantive to show.
   */
  currentActivity: string | null;
  /** The currently in-flight tool call, if one is open without a matching result. */
  activeTool: ActiveTool | null;
  /** Most recent non-empty assistant text, trimmed. */
  lastAssistantText: string | null;
  /** Total number of tool calls observed. */
  toolCallCount: number;
  /** Number of file-change diff entries (add or remove). */
  fileChangeCount: number;
  /** Last 5 substantive entries, ordered oldest → newest. */
  tail: TranscriptEntry[];
}

const TAIL_LIMIT = 5;
const SKIP_KINDS = new Set<TranscriptEntry["kind"]>(["init", "system", "stdout"]);

const TOOL_INPUT_KEYS = [
  "file_path",
  "path",
  "command",
  "pattern",
  "url",
  "query",
  "description",
  "prompt",
];

const ACTIVITY_LINE_MAX = 200;
const TAIL_LINE_MAX = 240;

function trimText(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max).trimEnd()}…`;
}

export function briefToolInput(input: unknown, max = 100): string {
  if (input == null) return "";
  if (typeof input === "string") return trimText(input, max);
  if (typeof input !== "object") return trimText(String(input), max);
  const obj = input as Record<string, unknown>;
  for (const key of TOOL_INPUT_KEYS) {
    const value = obj[key];
    if (typeof value === "string" && value.trim().length > 0) {
      return trimText(value, max);
    }
  }
  try {
    return trimText(JSON.stringify(input), max);
  } catch {
    return "";
  }
}

function isAssistantSubstantive(entry: TranscriptEntry): boolean {
  return entry.kind === "assistant" && entry.text.trim().length > 0;
}

export function extractRunProgress(entries: TranscriptEntry[]): RunProgressDigest {
  let lastAssistantText: string | null = null;
  let activeTool: ActiveTool | null = null;
  let toolCallCount = 0;
  let fileChangeCount = 0;
  const openToolIds = new Set<string>();
  let unresolvedActiveTool: ActiveTool | null = null;

  for (const entry of entries) {
    if (entry.kind === "assistant" && entry.text.trim()) {
      lastAssistantText = entry.text;
    }
    if (entry.kind === "tool_call") {
      toolCallCount += 1;
      const tool: ActiveTool = { name: entry.name, brief: briefToolInput(entry.input) };
      unresolvedActiveTool = tool;
      if (entry.toolUseId) {
        openToolIds.add(entry.toolUseId);
      } else {
        // No id to match — assume open until any tool_result clears state.
        openToolIds.add(`__anon:${entry.ts}:${entry.name}`);
      }
    }
    if (entry.kind === "tool_result") {
      if (entry.toolUseId) openToolIds.delete(entry.toolUseId);
      if (openToolIds.size === 0) unresolvedActiveTool = null;
    }
    if (entry.kind === "diff" && (entry.changeType === "add" || entry.changeType === "remove")) {
      fileChangeCount += 1;
    }
  }

  activeTool = openToolIds.size > 0 ? unresolvedActiveTool : null;

  const tail: TranscriptEntry[] = [];
  for (let i = entries.length - 1; i >= 0 && tail.length < TAIL_LIMIT; i -= 1) {
    const entry = entries[i];
    if (SKIP_KINDS.has(entry.kind)) continue;
    if (entry.kind === "assistant" && !isAssistantSubstantive(entry)) continue;
    tail.unshift(entry);
  }

  let currentActivity: string | null = null;
  if (activeTool) {
    currentActivity = activeTool.brief
      ? `${activeTool.name} → ${activeTool.brief}`
      : activeTool.name;
  } else if (lastAssistantText) {
    currentActivity = trimText(lastAssistantText, ACTIVITY_LINE_MAX);
  } else {
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const entry = entries[i];
      if (entry.kind === "thinking" && entry.text.trim()) {
        currentActivity = `thinking — ${trimText(entry.text, ACTIVITY_LINE_MAX)}`;
        break;
      }
      if (entry.kind === "stderr" && entry.text.trim()) {
        currentActivity = `error — ${trimText(entry.text, ACTIVITY_LINE_MAX)}`;
        break;
      }
    }
  }

  return {
    currentActivity,
    activeTool,
    lastAssistantText: lastAssistantText ? trimText(lastAssistantText, ACTIVITY_LINE_MAX) : null,
    toolCallCount,
    fileChangeCount,
    tail,
  };
}

export interface FormattedTailLine {
  /** Stable label like "Claude", "Tool", "Result", "Diff". */
  label: string;
  /** One-line preview text suitable for a compact list. */
  preview: string;
  /** Discriminator so the renderer can colorize per kind. */
  tone: "assistant" | "thinking" | "tool" | "result" | "diff" | "stderr" | "user" | "info";
}

export function formatTailEntry(entry: TranscriptEntry): FormattedTailLine {
  switch (entry.kind) {
    case "assistant":
      return { label: "agent", preview: trimText(entry.text, TAIL_LINE_MAX), tone: "assistant" };
    case "thinking":
      return { label: "thinking", preview: trimText(entry.text, TAIL_LINE_MAX), tone: "thinking" };
    case "user":
      return { label: "user", preview: trimText(entry.text, TAIL_LINE_MAX), tone: "user" };
    case "tool_call": {
      const brief = briefToolInput(entry.input, TAIL_LINE_MAX);
      return { label: entry.name, preview: brief, tone: "tool" };
    }
    case "tool_result": {
      const head = entry.toolName ? `${entry.toolName} result` : "result";
      const preview = trimText(entry.content, TAIL_LINE_MAX);
      return { label: head, preview, tone: entry.isError ? "stderr" : "result" };
    }
    case "diff":
      return { label: entry.changeType, preview: trimText(entry.text, TAIL_LINE_MAX), tone: "diff" };
    case "stderr":
      return { label: "stderr", preview: trimText(entry.text, TAIL_LINE_MAX), tone: "stderr" };
    case "result":
      return {
        label: entry.subtype || "result",
        preview: trimText(entry.text || "run finished", TAIL_LINE_MAX),
        tone: entry.isError ? "stderr" : "info",
      };
    default:
      return { label: entry.kind, preview: "", tone: "info" };
  }
}
