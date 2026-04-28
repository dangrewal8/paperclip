import { useCallback, useEffect, useState } from "react";
import { X, Bookmark, BookmarkPlus } from "lucide-react";
import { cn } from "../lib/utils";

export interface SavedView {
  id: string;
  name: string;
  search: string; // URL-encoded query string (no leading ?)
}

const STORAGE_KEY = "mv:issues-saved-views";

function readViews(): SavedView[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v) => v && typeof v.id === "string" && typeof v.name === "string");
  } catch {
    return [];
  }
}

function writeViews(views: SavedView[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(views));
  // Same-tab broadcast so SidebarSavedViews refreshes without waiting for
  // a focus/storage round-trip.
  window.dispatchEvent(new CustomEvent("mv:saved-views-updated"));
}

/**
 * Linear "Custom Views" / Notion "Views" pattern — saved filter+group+viewMode
 * combos surface as clickable pill tabs. Persisted in localStorage (per-user,
 * not per-company) for now; future work could write to an `issue_views` table.
 *
 * Matches on the `search` string (everything after `?`); clicking a pill
 * writes it over the current URL search via replaceState and dispatches a
 * popstate so the page re-reads its filter params.
 */
export function SavedViews({
  currentSearch,
  onApply,
}: {
  currentSearch: string;
  onApply: (search: string) => void;
}) {
  const [views, setViews] = useState<SavedView[]>(readViews);

  const persist = useCallback((next: SavedView[]) => {
    setViews(next);
    writeViews(next);
  }, []);

  const activeView = views.find((v) => v.search === currentSearch) ?? null;

  const saveCurrent = useCallback(() => {
    if (typeof window === "undefined") return;
    const suggested = currentSearch ? "New view" : "Default";
    const name = window.prompt("Name this view", suggested)?.trim();
    if (!name) return;
    const id = `v_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    persist([...views, { id, name, search: currentSearch }]);
  }, [currentSearch, persist, views]);

  const remove = useCallback(
    (id: string) => {
      persist(views.filter((v) => v.id !== id));
    },
    [persist, views],
  );

  // React to `storage` event so multi-tab stays in sync.
  useEffect(() => {
    const handler = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setViews(readViews());
    };
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, []);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/70">
        Views
      </span>

      <button
        type="button"
        onClick={() => onApply("")}
        className={cn(
          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors",
          currentSearch === ""
            ? "border-white/15 bg-white/[0.06] text-foreground"
            : "border-border/60 bg-background/40 text-muted-foreground hover:border-border hover:text-foreground",
        )}
      >
        All
      </button>

      {views.map((view) => {
        const active = view.search === currentSearch;
        return (
          <span
            key={view.id}
            className={cn(
              "group inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors",
              active
                ? "border-white/15 bg-white/[0.06] text-foreground"
                : "border-border/60 bg-background/40 text-muted-foreground hover:border-border hover:text-foreground",
            )}
          >
            <button
              type="button"
              onClick={() => onApply(view.search)}
              className="inline-flex items-center gap-1.5"
              title={`Apply view: ${view.name}`}
            >
              <Bookmark className="h-2.5 w-2.5 opacity-60" />
              <span>{view.name}</span>
            </button>
            <button
              type="button"
              aria-label={`Delete view ${view.name}`}
              onClick={(e) => {
                e.stopPropagation();
                if (window.confirm(`Delete saved view "${view.name}"?`)) remove(view.id);
              }}
              className="ml-0.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded-sm text-muted-foreground/50 opacity-0 transition-opacity hover:bg-white/[0.08] hover:text-foreground group-hover:opacity-100"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        );
      })}

      <button
        type="button"
        onClick={saveCurrent}
        disabled={activeView != null}
        className={cn(
          "inline-flex items-center gap-1 rounded-md border border-dashed px-2 py-0.5 text-[11px] transition-colors",
          activeView
            ? "border-border/40 text-muted-foreground/50 cursor-not-allowed"
            : "border-border/60 text-muted-foreground/80 hover:border-border hover:text-foreground",
        )}
        title={activeView ? `Current filters are saved as "${activeView.name}"` : "Save current filters as a view"}
      >
        <BookmarkPlus className="h-2.5 w-2.5" />
        <span>{activeView ? "Saved" : "Save view"}</span>
      </button>
    </div>
  );
}
