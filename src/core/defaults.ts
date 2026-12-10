import { SCHEMA_VERSION, type HopperData, type Provider, type Route } from "./model";

export const DEFAULT_PROVIDERS: Provider[] = [
  {
    id: "claude",
    name: "Claude",
    url: "https://claude.ai/new",
    color: null,
    cooldownPresets: [
      { kind: "hours", hours: 1 },
      { kind: "hours", hours: 3 },
      { kind: "hours", hours: 5 },
      { kind: "tomorrow", time: "09:00" },
    ],
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    url: "https://chatgpt.com/",
    color: null,
    cooldownPresets: [
      { kind: "hours", hours: 1 },
      { kind: "hours", hours: 3 },
      { kind: "tomorrow", time: "09:00" },
    ],
  },
  {
    id: "gemini",
    name: "Gemini",
    url: "https://gemini.google.com/app",
    color: null,
    cooldownPresets: [
      { kind: "hours", hours: 1 },
      { kind: "hours", hours: 6 },
      { kind: "tomorrow", time: "09:00" },
    ],
  },
];

export const DEFAULT_ROUTES: Route[] = [
  {
    id: "reasoning",
    label: "Reasoning and theory",
    provider: "claude",
    focus: "Think it through carefully. Explain your reasoning and the trade-offs behind your answer.",
  },
  {
    id: "long-material",
    label: "Long material",
    provider: "gemini",
    focus: "Work through all of the material I share. Be thorough and point to the parts you rely on.",
  },
  {
    id: "code",
    label: "Writing code",
    provider: "chatgpt",
    focus: "Write complete, working code. Call out anything you had to assume.",
  },
];

export function defaultData(): HopperData {
  return {
    schemaVersion: SCHEMA_VERSION,
    accounts: [],
    providers: structuredClone(DEFAULT_PROVIDERS),
    settings: {
      defaultBrowser: "brave",
      shortcuts: { hop: "Ctrl+Alt+H", switcher: "Ctrl+Shift+H", shuttle: "Ctrl+Alt+Shift+C" },
      notifyOnReady: true,
      playSound: false,
      startWithOS: false,
      rethemePerProvider: true,
      showNextResetInTray: true,
      browserView: false,
      tags: ["Study", "Personal", "Work"],
      checkForUpdates: true,
      autoUpdate: true,
      autoLimit: true,
      theme: "system",
    },
    routes: structuredClone(DEFAULT_ROUTES),
    workspaces: [],
    ui: { lastProvider: "claude", tagFilter: null, workspaceId: null, routeId: null, handoffSource: "claude", introSeen: false },
  };
}
