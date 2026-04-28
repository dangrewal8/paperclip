import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "@/lib/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCompany } from "../context/CompanyContext";
import { useDialog } from "../context/DialogContext";
import { useSidebar } from "../context/SidebarContext";
import { issuesApi } from "../api/issues";
import { agentsApi } from "../api/agents";
import { projectsApi } from "../api/projects";
import { queryKeys } from "../lib/queryKeys";
import { toast } from "sonner";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import {
  CircleDot,
  Bot,
  Hexagon,
  Target,
  LayoutDashboard,
  Inbox,
  DollarSign,
  History,
  SquarePen,
  Plus,
  ArrowRight,
  Bell,
  MessageSquare,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Archive,
  Pencil,
} from "lucide-react";
import { Identity } from "./Identity";
import { agentUrl, projectUrl } from "../lib/utils";
import type { Agent, Issue, IssueStatus } from "@paperclipai/shared";
import {
  VERBS,
  STATUS_VOCAB,
  type VerbDef,
  type ParsedVerb,
  parseVerb,
  findIssueByToken,
  findAgentByToken,
  matchStatus,
} from "../lib/command-palette-verbs";

/**
 * Verb-router command palette.
 *
 * Default mode (empty or pure-text query): shows actions, pages, issues,
 * agents, projects (cmdk's fuzzy filter).
 *
 * Verb mode (query starts with a known verb keyword): switches to
 * action-execution mode. Operator types one sentence and presses Enter:
 *
 *   assign ceo "fix the sidebar align"
 *   status MISA-160 done
 *   comment MISA-301 ready for review
 *   nudge MISA-360
 *   open MISA-401
 *   chat MISA-282
 *
 * Closed verb registry — no LLM intent parsing in v1. Each verb has a
 * deterministic parser + action handler.
 */


export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { selectedCompanyId, selectedCompany } = useCompany();
  const { openNewIssue, openNewAgent } = useDialog();
  const { isMobile, setSidebarOpen } = useSidebar();
  const searchQuery = query.trim();
  const parsed = useMemo(() => parseVerb(query), [query]);
  const verbActive = parsed != null;
  const prefix = selectedCompany?.issuePrefix ?? "";
  const issuesBase = prefix ? `/${prefix}/issues` : "/issues";

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(true);
        if (isMobile) setSidebarOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isMobile, setSidebarOpen]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  // Always-loaded data (used by both default mode and verb mode for resolving args).
  const { data: agents = [] } = useQuery({
    queryKey: queryKeys.agents.list(selectedCompanyId!),
    queryFn: () => agentsApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId && open,
  });

  const { data: allProjects = [] } = useQuery({
    queryKey: queryKeys.projects.list(selectedCompanyId!),
    queryFn: () => projectsApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId && open,
  });
  const projects = useMemo(
    () => allProjects.filter((p) => !p.archivedAt),
    [allProjects],
  );

  const { data: allIssues = [] } = useQuery({
    queryKey: queryKeys.issues.list(selectedCompanyId!),
    queryFn: () => issuesApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId && open,
  });

  const { data: searchedIssues = [] } = useQuery({
    queryKey: queryKeys.issues.search(selectedCompanyId!, searchQuery, undefined, 10),
    queryFn: () => issuesApi.list(selectedCompanyId!, { q: searchQuery, limit: 10, includeRoutineExecutions: true }),
    enabled: !!selectedCompanyId && open && !verbActive && searchQuery.length > 0,
  });

  function go(path: string) {
    setOpen(false);
    navigate(path);
  }

  const agentName = (id: string | null) => {
    if (!id) return null;
    return agents.find((a) => a.id === id)?.name ?? null;
  };

  const visibleIssues = useMemo(
    () => (searchQuery.length > 0 && !verbActive ? searchedIssues : allIssues),
    [allIssues, searchedIssues, searchQuery, verbActive],
  );

  // ===== Verb action handlers =====

  async function execAssign() {
    if (!parsed || parsed.verb.id !== "assign") return;
    const [agentToken, ...titleParts] = parsed.tokens;
    const agent = findAgentByToken(agentToken ?? "", agents);
    const title = titleParts.join(" ").trim();
    if (!agent) {
      toast.error(`No agent matches "${agentToken ?? "?"}"`);
      return;
    }
    if (!title) {
      // No title yet — open the new-issue dialog pre-filled with assignee.
      setOpen(false);
      openNewIssue({ assigneeAgentId: agent.id });
      return;
    }
    try {
      const created = await issuesApi.create(selectedCompanyId!, {
        title,
        assigneeAgentId: agent.id,
        status: "todo",
      });
      toast.success(`Assigned to ${agent.name}`, {
        description: `${created.identifier ?? created.id.slice(0, 8)} · ${title}`,
        action: {
          label: "Open",
          onClick: () => navigate(`${issuesBase}/${created.identifier ?? created.id}`),
        },
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.issues.list(selectedCompanyId!) });
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create issue");
    }
  }

  async function execStatus() {
    if (!parsed || (parsed.verb.id !== "status" && parsed.verb.id !== "set")) return;
    const [issueToken, statusToken] = parsed.tokens;
    const issue = findIssueByToken(issueToken ?? "", allIssues);
    const next = matchStatus(statusToken ?? "");
    if (!issue) {
      toast.error(`No issue matches "${issueToken ?? "?"}"`);
      return;
    }
    if (!next) {
      toast.error(`Unknown status "${statusToken ?? "?"}" — try todo, in_progress, blocked, done`);
      return;
    }
    try {
      await issuesApi.update(issue.id, { status: next });
      toast.success(`${issue.identifier ?? issue.id.slice(0, 8)} → ${next}`);
      queryClient.invalidateQueries({ queryKey: queryKeys.issues.list(selectedCompanyId!) });
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    }
  }

  async function execComment() {
    if (!parsed || parsed.verb.id !== "comment") return;
    const [issueToken, ...bodyParts] = parsed.tokens;
    const issue = findIssueByToken(issueToken ?? "", allIssues);
    const body = bodyParts.join(" ").trim();
    if (!issue) {
      toast.error(`No issue matches "${issueToken ?? "?"}"`);
      return;
    }
    if (!body) {
      toast.error("Comment body is empty");
      return;
    }
    try {
      await issuesApi.addComment(issue.id, body);
      toast.success(`Comment posted on ${issue.identifier ?? issue.id.slice(0, 8)}`);
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to post comment");
    }
  }

  async function execNudge() {
    if (!parsed || parsed.verb.id !== "nudge") return;
    const issue = findIssueByToken(parsed.tokens[0] ?? "", allIssues);
    if (!issue) {
      toast.error(`No issue matches "${parsed.tokens[0] ?? "?"}"`);
      return;
    }
    const body =
      "Any update on this? Quick status would help — even 'still working on X, ETA Y' lands.";
    try {
      await issuesApi.addComment(issue.id, body);
      toast.success(`Nudged on ${issue.identifier ?? issue.id.slice(0, 8)}`);
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to nudge");
    }
  }

  function execOpen() {
    if (!parsed) return;
    const token = parsed.tokens.join(" ");
    if (!token) return;
    const issue = findIssueByToken(token, allIssues);
    if (issue) {
      go(`${issuesBase}/${issue.identifier ?? issue.id}`);
      return;
    }
    // page fallback — match nav targets
    const PAGES: Record<string, string> = {
      dashboard: "/dashboard",
      inbox: "/inbox",
      issues: "/issues",
      recap: "/recap",
      review: prefix ? `/${prefix}/review` : "/review",
      chat: prefix ? `/${prefix}/chat` : "/chat",
      health: prefix ? `/${prefix}/health` : "/health",
      agents: "/agents",
      projects: "/projects",
      goals: "/goals",
      costs: "/costs",
      activity: "/activity",
      settings: "/company/settings",
    };
    const t = parsed.tokens[0]?.toLowerCase();
    if (t && PAGES[t]) {
      go(PAGES[t]);
      return;
    }
    toast.error(`Nothing matches "${token}"`);
  }

  function execChat() {
    if (!parsed) return;
    const issue = findIssueByToken(parsed.tokens[0] ?? "", allIssues);
    if (!issue) {
      toast.error(`No issue matches "${parsed.tokens[0] ?? "?"}"`);
      return;
    }
    const chatPath = prefix ? `/${prefix}/chat` : "/chat";
    go(`${chatPath}?conversation=${issue.id}`);
  }

  function execNew() {
    if (!parsed) return;
    const title = parsed.rest;
    setOpen(false);
    openNewIssue(title ? ({ title } as unknown as Record<string, unknown>) : undefined);
  }

  function execArchive() {
    if (!parsed) return;
    const issue = findIssueByToken(parsed.tokens[0] ?? "", allIssues);
    if (!issue) {
      toast.error(`No issue matches "${parsed.tokens[0] ?? "?"}"`);
      return;
    }
    // Archive == set inbox-archive flag for current user. Placeholder until
    // we hook the actual archive action; for now, route to issue detail.
    toast.info("Archive shortcut coming soon — opening issue", {
      description: issue.identifier ?? issue.id.slice(0, 8),
    });
    go(`${issuesBase}/${issue.identifier ?? issue.id}`);
  }

  function execReview() {
    if (!parsed) return;
    const issue = findIssueByToken(parsed.tokens[0] ?? "", allIssues);
    if (issue) {
      go(`${issuesBase}/${issue.identifier ?? issue.id}`);
      return;
    }
    // No issue token → open the review board.
    go(prefix ? `/${prefix}/review` : "/review");
  }

  function executeVerb() {
    if (!parsed) return;
    switch (parsed.verb.id) {
      case "assign":
        void execAssign();
        return;
      case "status":
      case "set":
        void execStatus();
        return;
      case "comment":
        void execComment();
        return;
      case "nudge":
        void execNudge();
        return;
      case "open":
        execOpen();
        return;
      case "chat":
        execChat();
        return;
      case "new":
        execNew();
        return;
      case "review":
        execReview();
        return;
      case "archive":
        execArchive();
        return;
    }
  }

  // ===== Verb-mode suggestions =====
  // Populate the result list with resolved candidates so the user can preview
  // what their verb is about to do AND pick from autocomplete.
  function renderVerbMode() {
    if (!parsed) return null;
    const Icon = parsed.verb.icon;
    return (
      <>
        <CommandGroup heading={`Verb · ${parsed.verb.label}`}>
          <CommandItem onSelect={executeVerb} value={`__verb_exec_${parsed.verb.id}`}>
            <Icon className="mr-2 h-4 w-4" />
            <span className="flex-1">
              <span className="font-medium">Run:</span>{" "}
              <span className="font-mono text-[12px] text-foreground/85">
                {parsed.verb.label}
                {parsed.rest ? ` ${parsed.rest}` : ""}
              </span>
            </span>
            <span className="text-[10px] text-muted-foreground">↵</span>
          </CommandItem>
        </CommandGroup>

        {/* Autocomplete for first arg */}
        {(parsed.verb.id === "assign") && parsed.tokens.length <= 1 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Pick agent">
              {agents
                .filter((a) =>
                  parsed.tokens.length === 0
                    ? true
                    : a.name.toLowerCase().includes(parsed.tokens[0]!.toLowerCase()) ||
                      (a.urlKey ?? "").toLowerCase().startsWith(parsed.tokens[0]!.toLowerCase()),
                )
                .slice(0, 8)
                .map((a) => (
                  <CommandItem
                    key={a.id}
                    value={`__assign_${a.id}_${a.name}`}
                    onSelect={() => setQuery(`assign ${a.name.split(/\s+/)[0]?.toLowerCase()} `)}
                  >
                    <Bot className="mr-2 h-4 w-4" />
                    <span className="flex-1">{a.name}</span>
                    <span className="text-[10px] text-muted-foreground">{a.role}</span>
                  </CommandItem>
                ))}
            </CommandGroup>
          </>
        )}

        {(parsed.verb.id === "status" || parsed.verb.id === "set") &&
          parsed.tokens.length <= 1 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Pick issue">
                {allIssues
                  .filter((i) =>
                    parsed.tokens.length === 0
                      ? true
                      : (i.identifier ?? "").toLowerCase().includes(parsed.tokens[0]!.toLowerCase()) ||
                        i.title.toLowerCase().includes(parsed.tokens[0]!.toLowerCase()),
                  )
                  .slice(0, 8)
                  .map((i) => (
                    <CommandItem
                      key={i.id}
                      value={`__statusissue_${i.id}_${i.identifier ?? ""}_${i.title}`}
                      onSelect={() => setQuery(`status ${i.identifier ?? i.id} `)}
                    >
                      <CircleDot className="mr-2 h-4 w-4" />
                      <span className="font-mono text-[11px] text-muted-foreground mr-2">
                        {i.identifier ?? i.id.slice(0, 8)}
                      </span>
                      <span className="flex-1 truncate">{i.title}</span>
                    </CommandItem>
                  ))}
              </CommandGroup>
            </>
          )}

        {(parsed.verb.id === "status" || parsed.verb.id === "set") &&
          parsed.tokens.length === 2 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Pick status">
                {STATUS_VOCAB.map((s) => (
                  <CommandItem
                    key={s.value}
                    value={`__status_${s.value}`}
                    onSelect={() => setQuery(`status ${parsed.tokens[0]} ${s.value}`)}
                  >
                    <Activity className="mr-2 h-4 w-4" />
                    <span>{s.label}</span>
                    <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                      {s.value}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

        {/* Issue autocomplete for verbs that take a single issue arg */}
        {(parsed.verb.id === "open" ||
          parsed.verb.id === "chat" ||
          parsed.verb.id === "nudge" ||
          parsed.verb.id === "review" ||
          parsed.verb.id === "archive" ||
          parsed.verb.id === "comment") &&
          parsed.tokens.length <= 1 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Pick issue">
                {allIssues
                  .filter((i) =>
                    parsed.tokens.length === 0
                      ? true
                      : (i.identifier ?? "").toLowerCase().includes(parsed.tokens[0]!.toLowerCase()) ||
                        i.title.toLowerCase().includes(parsed.tokens[0]!.toLowerCase()),
                  )
                  .slice(0, 8)
                  .map((i) => (
                    <CommandItem
                      key={i.id}
                      value={`__issuepick_${i.id}_${i.identifier ?? ""}_${i.title}`}
                      onSelect={() => setQuery(`${parsed.verb.label} ${i.identifier ?? i.id} `)}
                    >
                      <CircleDot className="mr-2 h-4 w-4" />
                      <span className="font-mono text-[11px] text-muted-foreground mr-2">
                        {i.identifier ?? i.id.slice(0, 8)}
                      </span>
                      <span className="flex-1 truncate">{i.title}</span>
                    </CommandItem>
                  ))}
              </CommandGroup>
            </>
          )}
      </>
    );
  }

  // ===== Default-mode suggestions (verbs hint + nav + entities) =====
  function renderDefaultMode() {
    return (
      <>
        <CommandGroup heading="Verbs (type the keyword)">
          {VERBS.map((v) => {
            const Icon = v.icon;
            return (
              <CommandItem
                key={v.id}
                value={`__verbhint_${v.id}_${v.label}`}
                onSelect={() => setQuery(`${v.label} `)}
              >
                <Icon className="mr-2 h-4 w-4" />
                <span className="font-mono text-[12px] text-foreground/85">{v.label}</span>
                <span className="ml-2 text-[11px] text-muted-foreground">{v.hint}</span>
              </CommandItem>
            );
          })}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Actions">
          <CommandItem
            onSelect={() => {
              setOpen(false);
              openNewIssue();
            }}
          >
            <SquarePen className="mr-2 h-4 w-4" />
            Create new issue
            <span className="ml-auto text-xs text-muted-foreground">C</span>
          </CommandItem>
          <CommandItem
            onSelect={() => {
              setOpen(false);
              openNewAgent();
            }}
          >
            <Plus className="mr-2 h-4 w-4" />
            Create new agent
          </CommandItem>
          <CommandItem onSelect={() => go("/projects")}>
            <Plus className="mr-2 h-4 w-4" />
            Create new project
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Pages">
          <CommandItem onSelect={() => go("/dashboard")}>
            <LayoutDashboard className="mr-2 h-4 w-4" />
            Dashboard
          </CommandItem>
          <CommandItem onSelect={() => go("/inbox")}>
            <Inbox className="mr-2 h-4 w-4" />
            Inbox
          </CommandItem>
          <CommandItem onSelect={() => go("/issues")}>
            <CircleDot className="mr-2 h-4 w-4" />
            Issues
          </CommandItem>
          <CommandItem onSelect={() => go("/recap")}>
            <CheckCircle2 className="mr-2 h-4 w-4" />
            Recap
          </CommandItem>
          <CommandItem onSelect={() => go("/projects")}>
            <Hexagon className="mr-2 h-4 w-4" />
            Projects
          </CommandItem>
          <CommandItem onSelect={() => go("/goals")}>
            <Target className="mr-2 h-4 w-4" />
            Goals
          </CommandItem>
          <CommandItem onSelect={() => go("/agents")}>
            <Bot className="mr-2 h-4 w-4" />
            Agents
          </CommandItem>
          <CommandItem onSelect={() => go("/costs")}>
            <DollarSign className="mr-2 h-4 w-4" />
            Costs
          </CommandItem>
          <CommandItem onSelect={() => go("/activity")}>
            <History className="mr-2 h-4 w-4" />
            Activity
          </CommandItem>
        </CommandGroup>

        {visibleIssues.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Issues">
              {visibleIssues.slice(0, 10).map((issue) => (
                <CommandItem
                  key={issue.id}
                  value={
                    searchQuery.length > 0
                      ? `${searchQuery} ${issue.identifier ?? ""} ${issue.title}`
                      : undefined
                  }
                  onSelect={() => go(`/issues/${issue.identifier ?? issue.id}`)}
                >
                  <CircleDot className="mr-2 h-4 w-4" />
                  <span className="text-muted-foreground mr-2 font-mono text-xs">
                    {issue.identifier ?? issue.id.slice(0, 8)}
                  </span>
                  <span className="flex-1 truncate">{issue.title}</span>
                  {issue.assigneeAgentId && (() => {
                    const name = agentName(issue.assigneeAgentId);
                    return name ? <Identity name={name} size="sm" className="ml-2 hidden sm:inline-flex" /> : null;
                  })()}
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {agents.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Agents">
              {agents.slice(0, 10).map((agent) => (
                <CommandItem key={agent.id} onSelect={() => go(agentUrl(agent))}>
                  <Bot className="mr-2 h-4 w-4" />
                  {agent.name}
                  <span className="text-xs text-muted-foreground ml-2">{agent.role}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {projects.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Projects">
              {projects.slice(0, 10).map((project) => (
                <CommandItem key={project.id} onSelect={() => go(projectUrl(project))}>
                  <Hexagon className="mr-2 h-4 w-4" />
                  {project.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </>
    );
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v && isMobile) setSidebarOpen(false);
      }}
    >
      <CommandInput
        placeholder={
          verbActive
            ? `${parsed.verb.label} ${parsed.verb.hint}`
            : "Search or type a verb (assign, status, comment, nudge, open, chat, new...)"
        }
        value={query}
        onValueChange={setQuery}
        onKeyDown={(e) => {
          if (e.key === "Enter" && verbActive && parsed && parsed.tokens.length > 0) {
            // Pressing Enter in verb mode with arguments executes immediately
            // (cmdk's default Enter selects the highlighted item — we hijack
            // to run the verb when the user has typed args).
            const target = e.target as HTMLInputElement;
            // Only auto-execute when user has typed enough for the verb to act.
            const verb = parsed.verb.id;
            const minTokens = verb === "comment" ? 2 : verb === "assign" ? 2 : 1;
            if (parsed.tokens.length >= minTokens) {
              e.preventDefault();
              executeVerb();
              return;
            }
            // otherwise fall through to default cmdk behavior
            void target;
          }
        }}
      />
      <CommandList>
        <CommandEmpty>
          {verbActive ? (
            <span className="flex items-center gap-2 text-[12px] text-muted-foreground">
              <AlertTriangle className="h-3.5 w-3.5" />
              No matches for "{parsed.rest}". Press Enter to try anyway.
            </span>
          ) : (
            "No results found."
          )}
        </CommandEmpty>
        {verbActive ? renderVerbMode() : renderDefaultMode()}
      </CommandList>
      {verbActive && (
        <div className="border-t border-border/40 px-3 py-1.5 text-[10.5px] text-muted-foreground/70">
          <span className="inline-flex items-center gap-1">
            <Pencil className="h-3 w-3" />
            <span>
              Verb mode · {parsed.verb.label} · press <kbd className="rounded border border-border/60 bg-background/80 px-1 font-mono text-[9px]">↵</kbd> to run, <kbd className="rounded border border-border/60 bg-background/80 px-1 font-mono text-[9px]">Esc</kbd> to cancel
            </span>
          </span>
        </div>
      )}
    </CommandDialog>
  );
}
