import { describe, it, expect } from "vitest";
import { derivePendingActions, type PendingActionsInputs } from "./pendingActions";

const issue = (status: string, assigneeId?: string | null) => ({
  id: "i1", identifier: "MISA-1", title: "x",
  status, priority: "medium", assigneeId: assigneeId ?? null,
  updatedAt: "", createdAt: "",
});

describe("derivePendingActions", () => {
  it("returns empty when nothing requires the operator", () => {
    const inputs: PendingActionsInputs = {
      issue: issue("todo"), userId: "u1", approvals: [], runs: [],
    };
    expect(derivePendingActions(inputs)).toEqual([]);
  });

  it("returns 'Approve / Request changes' when pending approval is for the user", () => {
    const inputs: PendingActionsInputs = {
      issue: issue("in_review"), userId: "u1",
      approvals: [{ id: "a1", status: "pending_approval", reviewerId: "u1" }],
      runs: [],
    };
    expect(derivePendingActions(inputs).map((a) => a.kind)).toEqual(["approve", "request_changes"]);
  });

  it("returns 'Resolve blocker' when issue is blocked and assigned to the user", () => {
    const inputs: PendingActionsInputs = {
      issue: issue("blocked", "u1"), userId: "u1", approvals: [], runs: [],
    };
    expect(derivePendingActions(inputs).find((a) => a.kind === "resolve_blocker")).toBeTruthy();
  });

  it("does not surface approval CTAs for a non-reviewer", () => {
    const inputs: PendingActionsInputs = {
      issue: issue("in_review"), userId: "u2",
      approvals: [{ id: "a1", status: "pending_approval", reviewerId: "u1" }],
      runs: [],
    };
    expect(derivePendingActions(inputs)).toEqual([]);
  });
});
