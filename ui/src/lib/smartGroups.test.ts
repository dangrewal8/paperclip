import { describe, it, expect } from "vitest";
import { deriveSmartGroups, type SmartGroupsInputs } from "./smartGroups";

const issue = (id: string, status: string, updatedAt: string) => ({
  id, identifier: id, title: id, status, priority: "medium",
  updatedAt, createdAt: updatedAt,
});

describe("deriveSmartGroups", () => {
  it("returns empty array when nothing notable", () => {
    const inputs: SmartGroupsInputs = {
      issues: [issue("a", "todo", "2026-04-28T12:00:00Z")],
      approvals: [],
      now: new Date("2026-04-28T13:00:00Z"),
    };
    expect(deriveSmartGroups(inputs)).toEqual([]);
  });

  it("emits 'blocked' card when there are blocked issues", () => {
    const inputs: SmartGroupsInputs = {
      issues: [issue("a", "blocked", "2026-04-28T12:00:00Z"), issue("b", "blocked", "2026-04-28T12:00:00Z")],
      approvals: [],
      now: new Date("2026-04-28T13:00:00Z"),
    };
    expect(deriveSmartGroups(inputs).find((g) => g.key === "blocked")?.count).toBe(2);
  });

  it("emits 'stale' card for issues older than 14 days with no recent updates", () => {
    const inputs: SmartGroupsInputs = {
      issues: [
        issue("a", "todo", "2026-04-01T12:00:00Z"),
        issue("b", "in_progress", "2026-04-25T12:00:00Z"),
      ],
      approvals: [],
      now: new Date("2026-04-28T13:00:00Z"),
    };
    expect(deriveSmartGroups(inputs).find((g) => g.key === "stale")?.count).toBe(1);
  });

  it("emits 'approvals' card when pending approvals exist", () => {
    const inputs: SmartGroupsInputs = {
      issues: [],
      approvals: [{ id: "a1", status: "pending_approval" }],
      now: new Date(),
    };
    expect(deriveSmartGroups(inputs).find((g) => g.key === "approvals")).toBeTruthy();
  });
});
