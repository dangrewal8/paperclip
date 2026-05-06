import { describe, expect, it } from "vitest";
import type { TranscriptEntry } from "@/adapters";
import { briefToolInput, extractRunProgress, formatTailEntry } from "./run-progress";

const TS = "2026-04-30T00:00:00Z";

function entry<T extends TranscriptEntry>(value: T): TranscriptEntry {
  return value;
}

describe("briefToolInput", () => {
  it("returns empty string for nullish", () => {
    expect(briefToolInput(null)).toBe("");
    expect(briefToolInput(undefined)).toBe("");
  });

  it("prefers known descriptive keys", () => {
    expect(briefToolInput({ command: "ls -la", cwd: "/tmp" })).toBe("ls -la");
    expect(briefToolInput({ file_path: "/repo/src/app.ts" })).toBe("/repo/src/app.ts");
    expect(briefToolInput({ pattern: "TODO", glob: "**/*.ts" })).toBe("TODO");
  });

  it("falls back to JSON when no known key matches", () => {
    expect(briefToolInput({ unknown: 1 })).toBe('{"unknown":1}');
  });

  it("truncates long values with ellipsis", () => {
    const long = "a".repeat(200);
    const result = briefToolInput({ command: long }, 50);
    expect(result.endsWith("…")).toBe(true);
    expect(result.length).toBeLessThanOrEqual(51);
  });
});

describe("extractRunProgress", () => {
  it("returns empty digest for empty transcript", () => {
    const digest = extractRunProgress([]);
    expect(digest.currentActivity).toBeNull();
    expect(digest.activeTool).toBeNull();
    expect(digest.lastAssistantText).toBeNull();
    expect(digest.toolCallCount).toBe(0);
    expect(digest.fileChangeCount).toBe(0);
    expect(digest.tail).toEqual([]);
  });

  it("captures latest assistant text as currentActivity when no tool open", () => {
    const entries: TranscriptEntry[] = [
      entry({ kind: "assistant", ts: TS, text: "first thought" }),
      entry({ kind: "assistant", ts: TS, text: "later thought" }),
    ];
    const digest = extractRunProgress(entries);
    expect(digest.currentActivity).toBe("later thought");
    expect(digest.lastAssistantText).toBe("later thought");
  });

  it("uses unresolved tool call as currentActivity", () => {
    const entries: TranscriptEntry[] = [
      entry({ kind: "assistant", ts: TS, text: "thinking about it" }),
      entry({
        kind: "tool_call",
        ts: TS,
        name: "Bash",
        input: { command: "pnpm test" },
        toolUseId: "t1",
      }),
    ];
    const digest = extractRunProgress(entries);
    expect(digest.activeTool).toEqual({ name: "Bash", brief: "pnpm test" });
    expect(digest.currentActivity).toBe("Bash → pnpm test");
    expect(digest.toolCallCount).toBe(1);
  });

  it("clears activeTool when matching tool_result arrives", () => {
    const entries: TranscriptEntry[] = [
      entry({
        kind: "tool_call",
        ts: TS,
        name: "Read",
        input: { file_path: "/x.ts" },
        toolUseId: "t1",
      }),
      entry({
        kind: "tool_result",
        ts: TS,
        toolUseId: "t1",
        content: "ok",
        isError: false,
      }),
      entry({ kind: "assistant", ts: TS, text: "done with read" }),
    ];
    const digest = extractRunProgress(entries);
    expect(digest.activeTool).toBeNull();
    expect(digest.currentActivity).toBe("done with read");
    expect(digest.toolCallCount).toBe(1);
  });

  it("counts diff add/remove entries as file changes", () => {
    const entries: TranscriptEntry[] = [
      entry({ kind: "diff", ts: TS, changeType: "add", text: "+new" }),
      entry({ kind: "diff", ts: TS, changeType: "remove", text: "-old" }),
      entry({ kind: "diff", ts: TS, changeType: "context", text: " same" }),
      entry({ kind: "diff", ts: TS, changeType: "file_header", text: "diff --git" }),
    ];
    const digest = extractRunProgress(entries);
    expect(digest.fileChangeCount).toBe(2);
  });

  it("falls back to thinking text when no assistant or tool", () => {
    const entries: TranscriptEntry[] = [
      entry({ kind: "thinking", ts: TS, text: "considering options" }),
    ];
    const digest = extractRunProgress(entries);
    expect(digest.currentActivity).toBe("thinking — considering options");
  });

  it("falls back to stderr when only error entries", () => {
    const entries: TranscriptEntry[] = [
      entry({ kind: "stderr", ts: TS, text: "ECONNREFUSED 127.0.0.1:9999" }),
    ];
    const digest = extractRunProgress(entries);
    expect(digest.currentActivity).toBe("error — ECONNREFUSED 127.0.0.1:9999");
  });

  it("limits tail to 5 substantive entries oldest-first", () => {
    const entries: TranscriptEntry[] = [
      entry({ kind: "system", ts: TS, text: "system noise" }),
      entry({ kind: "init", ts: TS, model: "claude", sessionId: "s1" }),
      entry({ kind: "assistant", ts: TS, text: "a1" }),
      entry({ kind: "assistant", ts: TS, text: "a2" }),
      entry({ kind: "tool_call", ts: TS, name: "Read", input: { file_path: "/x" } }),
      entry({ kind: "assistant", ts: TS, text: "a3" }),
      entry({ kind: "assistant", ts: TS, text: "a4" }),
      entry({ kind: "assistant", ts: TS, text: "a5" }),
      entry({ kind: "stdout", ts: TS, text: "log spam" }),
      entry({ kind: "assistant", ts: TS, text: "a6" }),
    ];
    const digest = extractRunProgress(entries);
    expect(digest.tail.length).toBe(5);
    expect(digest.tail[digest.tail.length - 1]).toMatchObject({ kind: "assistant", text: "a6" });
    expect(digest.tail.some((e) => e.kind === "system" || e.kind === "init" || e.kind === "stdout")).toBe(false);
  });

  it("ignores empty assistant entries from tail", () => {
    const entries: TranscriptEntry[] = [
      entry({ kind: "assistant", ts: TS, text: "real" }),
      entry({ kind: "assistant", ts: TS, text: "  " }),
    ];
    const digest = extractRunProgress(entries);
    expect(digest.tail).toHaveLength(1);
    expect(digest.tail[0]).toMatchObject({ text: "real" });
  });
});

describe("formatTailEntry", () => {
  it("formats assistant text", () => {
    const formatted = formatTailEntry(entry({ kind: "assistant", ts: TS, text: "hello there" }));
    expect(formatted.label).toBe("agent");
    expect(formatted.tone).toBe("assistant");
    expect(formatted.preview).toBe("hello there");
  });

  it("formats tool call using brief input", () => {
    const formatted = formatTailEntry(
      entry({ kind: "tool_call", ts: TS, name: "Grep", input: { pattern: "TODO" } }),
    );
    expect(formatted.label).toBe("Grep");
    expect(formatted.tone).toBe("tool");
    expect(formatted.preview).toBe("TODO");
  });

  it("marks failing tool result as stderr tone", () => {
    const formatted = formatTailEntry(
      entry({
        kind: "tool_result",
        ts: TS,
        toolUseId: "t1",
        toolName: "Bash",
        content: "permission denied",
        isError: true,
      }),
    );
    expect(formatted.tone).toBe("stderr");
    expect(formatted.label).toBe("Bash result");
  });

  it("formats diff entries by change type", () => {
    const formatted = formatTailEntry(
      entry({ kind: "diff", ts: TS, changeType: "add", text: "+const x = 1;" }),
    );
    expect(formatted.label).toBe("add");
    expect(formatted.tone).toBe("diff");
    expect(formatted.preview).toBe("+const x = 1;");
  });
});
