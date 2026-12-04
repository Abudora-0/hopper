import { SCHEMA_VERSION, type HopperData, type Provider } from "./model";

export const DEFAULT_PROVIDERS: Provider[] = [
  {
    id: "claude",
    name: "Claude",
    url: "https://claude.ai/new",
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
    cooldownPresets: [
      { kind: "hours", hours: 1 },
      { kind: "hours", hours: 6 },
      { kind: "tomorrow", time: "09:00" },
    ],
  },
];

export function defaultData(): HopperData {
  return {
    schemaVersion: SCHEMA_VERSION,
    accounts: [],
    providers: structuredClone(DEFAULT_PROVIDERS),
    settings: {
      defaultBrowser: "brave",
      shortcuts: { hop: "Ctrl+Alt+Space", switcher: "Ctrl+Shift+H" },
      notifyOnReady: true,
      playSound: false,
      startWithOS: false,
      rethemePerProvider: true,
      showNextResetInTray: true,
      browserView: false,
      tags: ["Study", "Personal", "Work"],
    },
    ui: { lastProvider: "claude", tagFilter: null },
  };
}
