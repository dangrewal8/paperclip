import { useEffect, useMemo, useState } from "react";
import { Link } from "@/lib/router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, X, Activity, MessageSquare, ExternalLink, Pin, PinOff } from "lucide-react";
import { heartbeatsApi, type LiveRunForIssue } from "../api/heartbeats";
import { issuesApi } from "../api/issues";
import { useLiveRunTranscripts } from "./transcript/useLiveRunTranscripts";
import { queryKeys } from "../lib/queryKeys";
import { useCompany } from "../context/CompanyContext";
import { cn } from "../lib/utils";
import { timeAgo } from "../lib/timeAgo";
import { extractRunProgress, formatTailEntry } from "../lib/run-progress";
import type { TranscriptEntry } from "../adapters";

const TRAY_OPEN_KEY = "mv:live-agents-tray-open";
const TRAY_PIN_KEY = "mv:live-agents-tray-pinned";

function readPin(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(TRAY_PIN_KEY) === "1";
}

function readOpen(): boolean {
  if (typeof window === "undefined") return false;
  if (readPin()) return true;
  return window.localStorage.getItem(TRAY_OPEN_KEY) === "1";
}

function AgentRunCard({
  run,
  issueIdentifier,
  issueTitle,
  transcript,
  basePath,
}: {
  run: LiveRunForIssue;
  issueIdentifier: string | null;
  issueTitle: string | null;
  transcript: TranscriptEntry[];
  basePath: string;
}) {
  const isRunning = run.status === "running";
  const issuePathId = issueIdentifier ?? run.issueId;
  const startedRel = run.startedAt ? timeAgo(run.startedAt) : null;
  const digest = useMemo(() => extractRunProgress(transcript), [transcript]);

  return (
    <article className="flex flex-col gap-2 rounded-lg border border-border/60 bg-background/30 px-3 py-2.5 transition-colors hover:border-border/80 hover:bg-white/[0.02]">
      <header className="flex items-center gap-2">
        <span
          className={cn(
            "relative inline-flex h-1.5 w-1.5 shrink-0",
            !isRunning && "opacity-50",
          )}
          aria-hidden="true"
        >
          {isRunning && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/20 opacity-50" />
          )}
          <span
            className={cn(
              "relative inline-flex h-1.5 w-1.5 rounded-full",
              isRunning ? "bg-emerald-500" : "bg-muted-foreground/50",
            )}
          />
        </span>
        <span className="flex-1 truncate text-[12.5px] font-medium text-foreground">
          {run.agentName}
        </span>
        <span className="numeric shrink-0 text-[10px] font-mono text-muted-foreground/60">
          {isRunning ? "live" : run.status}
          {startedRel ? ` · ${startedRel}` : ""}
        </span>
      </header>
      {issuePathId && (
        <Link
          to={`${basePath}/issues/${issuePathId}`}
          className="flex items-baseline gap-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
        >
          <span className="numeric font-mono shrink-0 text-muted-foreground/80">
            {issueIdentifier ?? run.issueId?.slice(0, 8) ?? "?"}
          </span>
          <span className="truncate">{issueTitle ?? "Open issue"}</span>
        </Link>
      )}
      {digest.currentActivity ? (
        <div className="flex flex-col gap-1 rounded-md bg-white/[0.02] px-2 py-1.5">
          <span className="text-[9.5px] uppercase tracking-[0.12em] text-muted-foreground/55">
            {digest.activeTool ? "now" : "latest"}
          </span>
          <p
            className={cn(
              "text-[11px] leading-[1.45] line-clamp-2",
              digest.activeTool ? "font-mono text-sky-300/80" : "text-foreground/80",
            )}
          >
            {digest.currentActivity}
          </p>
          {digest.tail.length > 1 && (
            <ul className="mt-1 flex flex-col gap-0.5">
              {digest.tail.slice(0, -1).slice(-2).map((entry, idx) => {
                const formatted = formatTailEntry(entry);
                return (
                  <li
                    key={`${run.id}-tail-${entry.ts}-${idx}`}
                    className="flex items-baseline gap-1.5 text-[10.5px] leading-[1.4] text-muted-foreground/70 line-clamp-1"
                  >
                    <span className="text-muted-foreground/45 uppercase tracking-[0.08em] shrink-0 w-12 truncate">
                      {formatted.label}
                    </span>
                    <span className="truncate">{formatted.preview || "—"}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        <p className="text-[11px] italic text-muted-foreground/40">
          {isRunning ? "starting up…" : "no recent output"}
        </p>
      )}
      <footer className="flex items-center gap-2 pt-0.5">
        <Link
          to={`/agents/${run.agentId}/runs/${run.id}`}
          className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground/70 hover:text-foreground transition-colors"
        >
          <Activity className="h-3 w-3" />
          <span>Run detail</span>
        </Link>
        {run.issueId && (
          <Link
            to={`${basePath}/chat?conversation=${run.issueId}`}
            className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground/70 hover:text-foreground transition-colors"
          >
            <MessageSquare className="h-3 w-3" />
            <span>Chat</span>
          </Link>
        )}
      </footer>
    </article>
  );
}

/**
 * Right-edge always-available tray showing every running agent + last few
 * lines of stdout. Toggles via the live pill in the sidebar, the `]`
 * keyboard shortcut, or the operator can pin it open.
 *
 * Not a side panel that resizes content — overlays at z-index higher than
 * PropertiesPanel. Operator scans the swarm without leaving the current
 * page.
 */
export function LiveAgentsTray() {
  const { selectedCompanyId, selectedCompany } = useCompany();
  const [open, setOpen] = useState(readOpen);
  const [pinned, setPinned] = useState(readPin);

  const prefix = selectedCompany?.issuePrefix ?? "";
  const basePath = prefix ? `/${prefix}` : "";

  const { data: liveRuns } = useQuery({
    queryKey: queryKeys.liveRuns(selectedCompanyId!),
    queryFn: () => heartbeatsApi.liveRunsForCompany(selectedCompanyId!),
    enabled: !!selectedCompanyId,
    // Align with Inbox/NextActions/Issues (5s) when open. LiveUpdatesProvider
    // pushes invalidations on real events, so the poll is a safety net.
    refetchInterval: open ? 5000 : 10_000,
    refetchIntervalInBackground: false,
  });

  const { data: issues } = useQuery({
    queryKey: queryKeys.issues.list(selectedCompanyId!),
    queryFn: () => issuesApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId,
  });

  const issueById = useMemo(() => {
    const m = new Map<string, { identifier: string | null; title: string }>();
    for (const i of issues ?? []) {
      m.set(i.id, { identifier: i.identifier ?? null, title: i.title });
    }
    return m;
  }, [issues]);

  const runs = useMemo(
    () => (liveRuns ?? []).filter((r) => r.status === "running" || r.status === "queued"),
    [liveRuns],
  );

  const { transcriptByRun } = useLiveRunTranscripts({
    runs,
    companyId: selectedCompanyId ?? "",
    maxChunksPerRun: 30,
  });

  // Listen for `]` toggle + custom event from sidebar live pill.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === "]" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setOpen((prev) => {
          const next = !prev;
          window.localStorage.setItem(TRAY_OPEN_KEY, next ? "1" : "0");
          return next;
        });
      }
    };
    const customHandler = () => {
      setOpen((prev) => {
        const next = !prev;
        window.localStorage.setItem(TRAY_OPEN_KEY, next ? "1" : "0");
        return next;
      });
    };
    window.addEventListener("keydown", handler);
    window.addEventListener("mv:live-tray-toggle", customHandler);
    return () => {
      window.removeEventListener("keydown", handler);
      window.removeEventListener("mv:live-tray-toggle", customHandler);
    };
  }, []);

  const close = () => {
    if (pinned) return;
    setOpen(false);
    window.localStorage.setItem(TRAY_OPEN_KEY, "0");
  };
  const togglePin = () => {
    setPinned((prev) => {
      const next = !prev;
      window.localStorage.setItem(TRAY_PIN_KEY, next ? "1" : "0");
      return next;
    });
  };

  if (!selectedCompanyId) return null;

  return (
    <>
      {open && !pinned && (
        <div
          className="fixed inset-0 z-30 bg-background/40 backdrop-blur-[1px]"
          onClick={close}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Live agents"
        className={cn(
          "fixed right-0 top-0 z-40 h-full w-[340px] border-l border-border/60 bg-background shadow-[0_0_60px_rgba(0,0,0,0.35)] transition-transform duration-200 ease-out flex flex-col",
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        <header className="flex items-center gap-2 border-b border-border/40 px-4 py-3">
          <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/70">
            Live
          </span>
          <span className="numeric text-[11px] font-mono text-muted-foreground/60">
            {runs.length}
          </span>
          <span className="ml-auto flex items-center gap-0.5">
            <button
              type="button"
              onClick={togglePin}
              title={pinned ? "Unpin tray" : "Pin tray open"}
              aria-pressed={pinned}
              className={cn(
                "inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors",
                pinned
                  ? "bg-white/[0.06] text-foreground"
                  : "text-muted-foreground/70 hover:bg-white/[0.04] hover:text-foreground",
              )}
            >
              {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={close}
              title="Close (` ] ` to toggle)"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-white/[0.04] hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        </header>
        <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2">
          {runs.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-border/40 bg-background/40 py-12 text-center">
              <Activity className="h-4 w-4 text-muted-foreground/40" />
              <p className="text-[12px] text-muted-foreground">No agents running.</p>
              <p className="text-[10.5px] text-muted-foreground/60">
                Assign an issue to an agent to see live activity here.
              </p>
            </div>
          ) : (
            runs.map((run) => {
              const issue = run.issueId ? issueById.get(run.issueId) : undefined;
              const transcript = transcriptByRun.get(run.id) ?? [];
              return (
                <AgentRunCard
                  key={run.id}
                  run={run}
                  issueIdentifier={issue?.identifier ?? null}
                  issueTitle={issue?.title ?? null}
                  transcript={transcript}
                  basePath={basePath}
                />
              );
            })
          )}
        </div>
        <footer className="flex items-center justify-between border-t border-border/40 px-4 py-2 text-[10.5px] text-muted-foreground/60">
          <span>
            Press <kbd className="rounded border border-border/60 bg-background/80 px-1 font-mono text-[9px]">]</kbd> to toggle
          </span>
          <Link
            to="/agents"
            className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
          >
            <span>All agents</span>
            <ExternalLink className="h-3 w-3" />
          </Link>
        </footer>
      </aside>
    </>
  );
}

/**
 * Trigger button used by the sidebar live pill / etc. Dispatches the
 * custom event so any component can ask the tray to toggle without
 * importing a shared store.
 */
export function toggleLiveAgentsTray() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("mv:live-tray-toggle"));
}

export function ToggleLiveAgentsTrayButton({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={toggleLiveAgentsTray}
      className={cn(
        "inline-flex items-center gap-1.5 transition-colors",
        className,
      )}
      title="Toggle live agents tray (`]`)"
    >
      {children}
      <ChevronRight className="h-3 w-3 opacity-60" />
    </button>
  );
}
