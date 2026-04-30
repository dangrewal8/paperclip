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

  it("surfaces Approve / Request changes for any pending approval the user did not open", () => {
    const inputs: PendingActionsInputs = {
      issue: issue("in_review"), userId: "u1",
      approvals: [{ id: "a1", status: "pending_approval", requestedByUserId: "u2" }],
      runs: [],
    };
    expect(derivePendingActions(inputs).map((a) => a.kind)).toEqual([
      "approve",
      "request_changes",
    ]);
  });

  it("surfaces Approve / Request changes when an agent (not the user) opened the request", () => {
    const inputs: PendingActionsInputs = {
      issue: issue("in_review"), userId: "u1",
      approvals: [
        { id: "a1", status: "pending", requestedByAgentId: "ag1", requestedByUserId: null },
      ],
      runs: [],
    };
    expect(derivePendingActions(inputs).map((a) => a.kind)).toEqual([
      "approve",
      "request_changes",
    ]);
  });

  it("does not surface CTAs for an approval the user opened themselves", () => {
    const inputs: PendingActionsInputs = {
      issue: issue("in_review"), userId: "u1",
      approvals: [{ id: "a1", status: "pending_approval", requestedByUserId: "u1" }],
      runs: [],
    };
    expect(derivePendingActions(inputs)).toEqual([]);
  });

  it("returns 'Resolve blocker' when issue is blocked and assigned to the user", () => {
    const inputs: PendingActionsInputs = {
      issue: issue("blocked", "u1"), userId: "u1", approvals: [], runs: [],
    };
    expect(derivePendingActions(inputs).find((a) => a.kind === "resolve_blocker")).toBeTruthy();
  });

  it("ignores approvals whose status is already decided", () => {
    const inputs: PendingActionsInputs = {
      issue: issue("in_review"), userId: "u1",
      approvals: [{ id: "a1", status: "approved", requestedByUserId: "u2" }],
      runs: [],
    };
    expect(derivePendingActions(inputs)).toEqual([]);
  });
});
