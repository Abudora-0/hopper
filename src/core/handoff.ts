import type { HandoffSource, HopperData, Provider, Route, Workspace } from "./model";

// Handoff is a copy-and-paste flow the user drives. Hopper never reads or
// writes chats: it builds text for the user to paste.

/** Step 1: pasted into the chat being left, so that assistant writes the summary. */
export const SUMMARY_REQUEST = `I'm moving this work to another AI assistant. Write a handoff summary so it can carry on without this chat. Use these headings:

Goal: what we are trying to achieve.
Work so far: what has been done and where things stand now.
Key decisions: what we chose, and why.
Open questions: what is still unresolved.
Important details: names, numbers, file names, code, links and constraints that must not be lost.

Be concise but complete. Reply with the summary only.`;

export const BRIEF_TEMPLATE = `## Goals
-

## Decisions
-

## Open questions
-
`;

export interface PackInput {
  sourceName: string | null;
  workspaceName: string | null;
  brief: string;
  summary: string;
  task: string;
  focus: string;
}

/** Step 2: the text pasted into the next assistant. Empty parts are left out. */
export function buildPack({ sourceName, workspaceName, brief, summary, task, focus }: PackInput): string {
  const from = sourceName ? `${sourceName}, another AI assistant` : "another AI assistant";
  const parts = [`I'm continuing work that started in a conversation with ${from}. Here is what you need to pick it up.`];
  if (brief.trim()) {
    parts.push(`# Project brief${workspaceName ? `: ${workspaceName}` : ""}\n\n${brief.trim()}`);
  }
  if (summary.trim()) parts.push(`# Where things stand\n\n${summary.trim()}`);
  parts.push(`# Your task\n\n${task.trim() || "Review the above, then continue the work from where it stopped."}`);
  if (focus.trim()) parts.push(focus.trim());
  return parts.join("\n\n") + "\n";
}

/** The chosen route, else the first one that leaves the source provider. */
export function currentRoute(data: HopperData): Route | null {
  return (
    data.routes.find((r) => r.id === data.ui.routeId) ??
    data.routes.find((r) => r.provider !== data.ui.handoffSource) ??
    data.routes[0] ??
    null
  );
}

export function sourceName(source: HandoffSource, providers: Provider[]): string | null {
  return source === "other" ? null : (providers.find((p) => p.id === source)?.name ?? source);
}

/** Readable, stable id that also names the brief file, e.g. "thesis-3fa2". */
export function workspaceId(name: string, taken: Set<string>): string {
  const slug =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "project";
  for (;;) {
    const id = `${slug}-${Math.random().toString(16).slice(2, 6).padEnd(4, "0")}`;
    if (!taken.has(id)) return id;
  }
}

export function newWorkspace(name: string, data: HopperData, now: number): Workspace {
  return { id: workspaceId(name, new Set(data.workspaces.map((w) => w.id))), name: name.trim(), createdAt: now };
}

/** Adds the project and makes it the selected one. */
export function addWorkspace(data: HopperData, workspace: Workspace): HopperData {
  return { ...data, workspaces: [...data.workspaces, workspace], ui: { ...data.ui, workspaceId: workspace.id } };
}

export function removeWorkspace(data: HopperData, id: string): HopperData {
  return {
    ...data,
    workspaces: data.workspaces.filter((w) => w.id !== id),
    ui: data.ui.workspaceId === id ? { ...data.ui, workspaceId: null } : data.ui,
  };
}
