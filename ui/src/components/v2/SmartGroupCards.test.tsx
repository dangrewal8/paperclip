// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it } from "vitest";
import { SmartGroupCards } from "./SmartGroupCards";
import type { SmartGroup } from "@/lib/smartGroups";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const groups: SmartGroup[] = [
  { key: "blocked", label: "2 blocked, awaiting you", count: 2, filter: { status: "blocked" } },
  { key: "approvals", label: "1 approval pending", count: 1, filter: { needsApproval: true } },
];

describe("SmartGroupCards", () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    sessionStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
  });

  it("renders one chip per group", () => {
    const root = createRoot(container);
    act(() => {
      root.render(<SmartGroupCards groups={groups} onSelect={() => {}} />);
    });
    expect(container.textContent).toContain("2 blocked, awaiting you");
    expect(container.textContent).toContain("1 approval pending");
    act(() => root.unmount());
    container.remove();
  });

  it("dismisses chips into sessionStorage", () => {
    const root = createRoot(container);
    act(() => {
      root.render(<SmartGroupCards groups={groups} onSelect={() => {}} />);
    });
    const dismissBtn = container.querySelector('button[aria-label="Dismiss"]');
    if (!dismissBtn) throw new Error("dismiss button not found");
    act(() => {
      (dismissBtn as HTMLButtonElement).click();
    });
    const stored = JSON.parse(sessionStorage.getItem("paperclip:smartGroupsDismissed") ?? "[]");
    expect(stored).toContain("blocked");
    act(() => root.unmount());
    container.remove();
  });

  it("renders nothing when all groups dismissed", () => {
    sessionStorage.setItem(
      "paperclip:smartGroupsDismissed",
      JSON.stringify(["blocked", "approvals"]),
    );
    const root = createRoot(container);
    act(() => {
      root.render(<SmartGroupCards groups={groups} onSelect={() => {}} />);
    });
    expect(container.textContent).toBe("");
    act(() => root.unmount());
    container.remove();
  });
});
