import { useEffect, useState } from "react";
import { NavLink } from "@/lib/router";
import { Bookmark } from "lucide-react";
import { cn } from "../lib/utils";
import { SIDEBAR_SCROLL_RESET_STATE } from "../lib/navigation-scroll";

interface SavedView {
  id: string;
  name: string;
  search: string;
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

/**
 * Sidebar children for the Issues nav item — pinned saved views.
 *
 * Reads the same `mv:issues-saved-views` localStorage key that
 * `<SavedViews />` writes to. Re-syncs on the `storage` event so
 * multi-tab + same-tab Save-view actions both reflect immediately.
 *
 * Linear/Notion convention: saved view = first-class navigation, not a
 * tab on a single page. Operator's daily triage paths become one click
 * from anywhere in the app.
 */
export function SidebarSavedViews() {
  const [views, setViews] = useState<SavedView[]>(readViews);

  useEffect(() => {
    const refresh = () => setViews(readViews());
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) refresh();
    };
    // localStorage doesn't fire `storage` on the same tab that wrote it —
    // listen to a custom event so SavedViews can ping us when needed.
    const onCustom = () => refresh();
    window.addEventListener("storage", onStorage);
    window.addEventListener("mv:saved-views-updated", onCustom as EventListener);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("mv:saved-views-updated", onCustom as EventListener);
    };
  }, []);

  if (views.length === 0) return null;

  return (
    <div className="flex flex-col gap-[2px] mt-[2px] mb-1 ml-3 pl-3 border-l border-border/40">
      {views.map((view) => (
        <NavLink
          key={view.id}
          to={`/issues${view.search ? `?${view.search.replace(/^\?/, "")}` : ""}`}
          state={SIDEBAR_SCROLL_RESET_STATE}
          end
          title={`Saved view: ${view.name}`}
          className={({ isActive }) =>
            cn(
              "group flex items-center gap-2 rounded-md px-2 py-1 text-[12px] leading-[18px] transition-colors",
              isActive
                ? "bg-white/[0.05] text-foreground"
                : "text-muted-foreground/80 hover:bg-white/[0.03] hover:text-foreground",
            )
          }
        >
          <Bookmark className="h-3 w-3 shrink-0 text-muted-foreground/50 group-hover:text-muted-foreground" />
          <span className="truncate">{view.name}</span>
        </NavLink>
      ))}
    </div>
  );
}
