import { describe, it, expect } from "vitest";
import { buildIssueTldr, type TldrInputs } from "./issueSummary";

const baseIssue = {
  id: "i1",
  identifier: "MISA-100",
  title: "Sample",
  status: "todo" as const,
  priority: "medium" as const,
  updatedAt: "2026-04-28T12:00:00Z",
  createdAt: "2026-04-28T10:00:00Z",
};

describe("buildIssueTldr", () => {
  it("returns a baseline string when no activity and no runs", () => {
    const inputs: TldrInputs = { issue: baseIssue, runs: [], activity: [], approvals: [] };
    const out = buildIssueTldr(inputs);
    expect(out).toMatch(/no activity yet/i);
  });

  it("mentions the latest run summary verbatim when present", () => {
    const inputs: TldrInputs = {
      issue: baseIssue,
      runs: [{ id: "r1", agentName: "Codex", status: "succeeded", createdAt: "2026-04-28T11:55:00Z", summary: "Closed the migration" }],
      activity: [],
      approvals: [],
    };
    const out = buildIssueTldr(inputs);
    expect(out).toContain("Closed the migration");
    expect(out).toContain("Codex");
  });

  it("uses 'no run summary yet' copy when activity exists but no runs", () => {
    const inputs: TldrInputs = {
      issue: baseIssue,
      runs: [],
      activity: [
        { id: "e1", action: "comment_added", createdAt: "2026-04-28T11:50:00Z" },
        { id: "e2", action: "status_changed", createdAt: "2026-04-28T11:45:00Z" },
      ],
      approvals: [],
    };
    const out = buildIssueTldr(inputs);
    expect(out).toContain("2 events");
    expect(out).toContain("no run summary yet");
  });

  it("flags blocked status", () => {
    const inputs: TldrInputs = {
      issue: { ...baseIssue, status: "blocked" },
      runs: [],
      activity: [],
      approvals: [],
    };
    expect(buildIssueTldr(inputs).toLowerCase()).toContain("blocked");
  });

  it("flags pending approvals", () => {
    const inputs: TldrInputs = {
      issue: baseIssue,
      runs: [],
      activity: [],
      approvals: [{ id: "a1", status: "pending_approval" }],
    };
    expect(buildIssueTldr(inputs).toLowerCase()).toContain("approval");
  });

  it("caps at 3 sentences", () => {
    const inputs: TldrInputs = {
      issue: { ...baseIssue, status: "blocked" },
      runs: [{ id: "r1", agentName: "A", status: "succeeded", createdAt: "2026-04-28T11:55:00Z", summary: "Did a thing." }],
      activity: [
        { id: "e1", action: "comment_added", createdAt: "2026-04-28T11:50:00Z" },
        { id: "e2", action: "status_changed", createdAt: "2026-04-28T11:45:00Z" },
      ],
      approvals: [{ id: "a1", status: "pending_approval" }],
    };
    const out = buildIssueTldr(inputs);
    expect(out.split(/(?<=\.)\s/).length).toBeLessThanOrEqual(3);
  });
});
