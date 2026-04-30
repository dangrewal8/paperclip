// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NewUiFlagProvider, useNewUi, useSetNewUi } from "./NewUiFlagContext";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function Probe({
  onReady,
}: {
  onReady: (api: { setEnabled: (next: boolean) => void }) => void;
}) {
  const enabled = useNewUi();
  const setEnabled = useSetNewUi();
  onReady({ setEnabled });
  return <span data-testid="value">{String(enabled)}</span>;
}

describe("NewUiFlagContext", () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it("defaults to false when no localStorage value", () => {
    const root = createRoot(container);
    act(() => {
      root.render(
        <NewUiFlagProvider>
          <Probe onReady={() => {}} />
        </NewUiFlagProvider>,
      );
    });
    expect(container.querySelector('[data-testid="value"]')?.textContent).toBe("false");
    act(() => { root.unmount(); });
  });

  it("reads true from localStorage on mount", () => {
    localStorage.setItem("paperclip:newUi", "true");
    const root = createRoot(container);
    act(() => {
      root.render(
        <NewUiFlagProvider>
          <Probe onReady={() => {}} />
        </NewUiFlagProvider>,
      );
    });
    expect(container.querySelector('[data-testid="value"]')?.textContent).toBe("true");
    act(() => { root.unmount(); });
  });

  it("persists toggles to localStorage", () => {
    const root = createRoot(container);
    let setEnabledRef: ((next: boolean) => void) | null = null;
    act(() => {
      root.render(
        <NewUiFlagProvider>
          <Probe onReady={(api) => { setEnabledRef = api.setEnabled; }} />
        </NewUiFlagProvider>,
      );
    });

    expect(setEnabledRef).not.toBeNull();
    act(() => { setEnabledRef?.(true); });

    expect(container.querySelector('[data-testid="value"]')?.textContent).toBe("true");
    expect(localStorage.getItem("paperclip:newUi")).toBe("true");

    act(() => { root.unmount(); });
  });
});
