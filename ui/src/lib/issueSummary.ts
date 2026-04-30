export interface TldrIssue {
  id: string;
  identifier?: string | null;
  title: string;
  status: "backlog" | "todo" | "in_progress" | "in_review" | "blocked" | "done" | "cancelled";
  priority?: "critical" | "high" | "medium" | "low" | null;
  updatedAt: string;
  createdAt: string;
}

export interface TldrRun {
  id: string;
  agentName: string;
  status: string;
  createdAt: string;
  summary?: string | null;
}

export interface TldrActivity {
  id: string;
  action: string;
  createdAt: string;
}

export interface TldrApproval {
  id: string;
  status: string;
}

export interface TldrInputs {
  issue: TldrIssue;
  runs: TldrRun[];
  activity: TldrActivity[];
  approvals: TldrApproval[];
}

export function buildIssueTldr(inputs: TldrInputs): string {
  const sentences: string[] = [];
  const { issue, runs, activity, approvals } = inputs;

  const sortedRuns = [...runs].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  const latestRun = sortedRuns[0];
  if (latestRun?.summary) {
    sentences.push(`${latestRun.agentName}: ${latestRun.summary.replace(/\s+/g, " ").trim()}`);
  } else if (latestRun) {
    sentences.push(`Last run by ${latestRun.agentName} ended ${latestRun.status}.`);
  } else if (activity.length === 0) {
    sentences.push("No activity yet.");
  } else {
    sentences.push(
      `${activity.length} event${activity.length === 1 ? "" : "s"} logged; no run summary yet.`,
    );
  }

  if (issue.status === "blocked") sentences.push("Currently blocked — needs your attention.");
  else if (issue.status === "in_review") sentences.push("In review — awaiting reviewer sign-off.");
  else if (issue.status === "in_progress") sentences.push("In progress.");

  const pending = approvals.filter((a) =>
    ["pending", "pending_approval", "revision_requested"].includes(a.status),
  );
  if (pending.length > 0) {
    sentences.push(`${pending.length} approval${pending.length === 1 ? "" : "s"} pending.`);
  }

  return sentences.slice(0, 3).map((s) => (s.endsWith(".") ? s : `${s}.`)).join(" ");
}
