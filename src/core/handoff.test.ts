import { describe, expect, it } from "vitest";
import { parseData } from "./data";
import { DEFAULT_ROUTES, defaultData } from "./defaults";
import { addWorkspace, buildPack, currentRoute, newWorkspace, removeWorkspace, sourceName, workspaceId } from "./handoff";

describe("handoff", () => {
  it("builds a pack from the brief, summary, task and focus", () => {
    const pack = buildPack({
      sourceName: "Claude",
      workspaceName: "Thesis",
      brief: "## Goals\n- Finish chapter 2\n",
      summary: "Outline is done.",
      task: "Draft section 2.1.",
      focus: "Write complete, working code.",
    });
    expect(pack).toContain("conversation with Claude, another AI assistant");
    expect(pack).toContain("# Project brief: Thesis\n\n## Goals\n- Finish chapter 2");
    expect(pack).toContain("# Where things stand\n\nOutline is done.");
    expect(pack).toContain("# Your task\n\nDraft section 2.1.");
    expect(pack.trimEnd().endsWith("Write complete, working code.")).toBe(true);
  });

  it("leaves out empty parts and falls back to a default task", () => {
    const pack = buildPack({ sourceName: null, workspaceName: null, brief: " ", summary: "", task: "", focus: "" });
    expect(pack).not.toContain("Project brief");
    expect(pack).not.toContain("Where things stand");
    expect(pack).toContain("continue the work from where it stopped");
    expect(pack).toContain("conversation with another AI assistant.");
  });

  it("defaults to a route that leaves the source provider", () => {
    const data = defaultData();
    expect(currentRoute(data)?.provider).not.toBe("claude");
    expect(currentRoute({ ...data, ui: { ...data.ui, routeId: "reasoning" } })?.id).toBe("reasoning");
    expect(currentRoute({ ...data, routes: [] })).toBeNull();
  });

  it("names sources", () => {
    const { providers } = defaultData();
    expect(sourceName("gemini", providers)).toBe("Gemini");
    expect(sourceName("other", providers)).toBeNull();
  });

  it("makes file-safe workspace ids", () => {
    const id = workspaceId("  Thèse: Chapter 2!  ", new Set());
    expect(id).toMatch(/^these-chapter-2-[0-9a-f]{4}$/);
    expect(workspaceId("!!!", new Set())).toMatch(/^project-/);
  });

  it("adds, selects and removes a workspace", () => {
    const workspace = newWorkspace(" Thesis ", defaultData(), 1);
    expect(workspace.name).toBe("Thesis");
    const data = addWorkspace(defaultData(), workspace);
    expect(data.workspaces).toEqual([workspace]);
    expect(data.ui.workspaceId).toBe(workspace.id);
    const removed = removeWorkspace(data, workspace.id);
    expect(removed.workspaces).toEqual([]);
    expect(removed.ui.workspaceId).toBeNull();
  });

  it("gives older files the default routes but keeps an emptied list", () => {
    const old = { ...defaultData() } as Record<string, unknown>;
    delete old.routes;
    delete old.workspaces;
    expect(parseData(old).routes).toEqual(DEFAULT_ROUTES);
    expect(parseData(old).workspaces).toEqual([]);
    expect(parseData({ ...defaultData(), routes: [] }).routes).toEqual([]);
  });
});
