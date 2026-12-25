import { defaultData } from "../core/defaults";
import type { Account, HopperData } from "../core/model";
import type { BrowserInfo, HopperApi } from "./types";

// In-browser stand-in used by `pnpm dev` outside Tauri, so the UI can be
// previewed and checked without the desktop shell. Seeded like the designs.

const KEY = "hopper-preview";
const BRIEF_KEY = (id: string) => `hopper-preview-brief-${id}`;
const MIN = 60_000;

function seed(): HopperData {
  const now = Date.now();
  const data = defaultData();
  const a = (id: string, extra: Partial<Account>): Account => ({
    id,
    provider: "claude",
    label: id,
    email: "",
    tag: "Study",
    browser: "brave",
    profileDir: "Default",
    profileName: "",
    notes: "",
    resetAt: null,
    cooldownStartedAt: null,
    lastUsedAt: null,
    urlOverride: null,
    googleAccount: null,
    container: "",
    space: false,
    createdAt: now,
    ...extra,
  });
  data.accounts = [
    a("c1", { label: "Coursework", profileDir: "Profile 2", profileName: "Profile 2", lastUsedAt: now - 600 * MIN }),
    a("c2", {
      label: "Daily chat",
      tag: "Personal",
      profileDir: "Profile 3",
      profileName: "Profile 3",
      lastUsedAt: now - 30 * MIN,
      cooldownStartedAt: now - 166 * MIN,
      resetAt: now + 134 * MIN,
    }),
    a("c3", { label: "Side projects", tag: "Work", browser: "edge", profileName: "ai-work", lastUsedAt: now - 300 * MIN }),
    a("c4", {
      label: "Exam prep",
      browser: "edge",
      profileDir: "Profile 1",
      profileName: "Profile 1",
      cooldownStartedAt: now - 259 * MIN,
      resetAt: now + 41 * MIN,
    }),
    a("g1", { provider: "chatgpt", label: "Study account", profileName: "Profile 2" }),
    a("g2", { provider: "chatgpt", label: "Personal", tag: "Personal", profileName: "Profile 3" }),
    a("g3", {
      provider: "chatgpt",
      label: "Work account",
      tag: "Work",
      lastUsedAt: now - 20 * MIN,
      cooldownStartedAt: now - 55 * MIN,
      resetAt: now + 245 * MIN,
    }),
    a("m1", { provider: "gemini", label: "Study account", browser: "edge", profileName: "Profile 1" }),
    a("m2", {
      provider: "gemini",
      label: "Personal",
      tag: "Personal",
      lastUsedAt: now - 10 * MIN,
      cooldownStartedAt: now - 220 * MIN,
      resetAt: now + 80 * MIN,
    }),
  ];
  return data;
}

const BROWSERS: BrowserInfo[] = [
  {
    kind: "brave",
    name: "Brave",
    installed: true,
    supported: true,
    profiles: [
      { dir: "Default", name: "Profile 1" },
      { dir: "Profile 2", name: "Coursework" },
      { dir: "Profile 3", name: "Personal" },
    ],
  },
  { kind: "edge", name: "Edge", installed: true, supported: true, profiles: [{ dir: "Default", name: "Profile 1" }] },
  { kind: "chrome", name: "Chrome", installed: false, supported: true, profiles: [] },
  {
    kind: "firefox",
    name: "Firefox",
    installed: true,
    supported: true,
    profiles: [{ dir: "Profiles/a1b2c3d4.default-release", name: "default-release" }],
  },
];

export function createMockApi(): HopperApi {
  let revision = 1;
  const listeners = new Set<(rev: number) => void>();
  const read = (): unknown => {
    const text = localStorage.getItem(KEY);
    return text ? JSON.parse(text) : seed();
  };
  const params = new URLSearchParams(location.search);
  const noop = async () => () => {};

  return {
    host: "preview",
    windowKind: () => (params.get("view") === "switcher" ? "switcher" : "main"),
    getData: async () => ({ data: read(), revision }),
    saveData: async (data, base) => {
      if (base !== revision) throw "conflict";
      localStorage.setItem(KEY, JSON.stringify(data));
      revision++;
      listeners.forEach((cb) => cb(revision));
      return revision;
    },
    detectBrowsers: async () => BROWSERS,
    openAccount: async (id) => {
      const data = read() as HopperData;
      const account = data.accounts.find((a) => a.id === id);
      if (!account) throw "That account no longer exists.";
      account.lastUsedAt = Date.now();
      data.ui.lastProvider = account.provider;
      localStorage.setItem(KEY, JSON.stringify(data));
      revision++;
      listeners.forEach((cb) => cb(revision));
    },
    showMain: async () => {},
    closeWindow: async () => {},
    quit: async () => {},
    onDataChanged: async (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    onAccountsReady: noop,
    onOpenPanel: noop,
    getShortcutErrors: async () => [],
    onShortcutErrors: noop,
    readBrief: async (id) => localStorage.getItem(BRIEF_KEY(id)) ?? "",
    writeBrief: async (id, text) => localStorage.setItem(BRIEF_KEY(id), text),
    deleteBrief: async (id) => localStorage.removeItem(BRIEF_KEY(id)),
    onBriefChanged: noop,
    showBriefsFolder: async () => {},
    browserViewStatus: async () => ({
      running: (read() as HopperData).settings.browserView,
      url: "http://127.0.0.1:47821",
      error: null,
    }),
    openBrowserView: async () => {},
    resetBrowserViewLink: async () => ({ running: true, url: "http://127.0.0.1:47821", error: null }),
    checkUpdate: async () => null,
    installUpdate: async () => {},
    onUpdateAvailable: noop,
    spacesInfo: async () => ({
      folder: "C:\\Users\\you\\AppData\\Local\\app.hopper.desktop\\spaces",
      custom: false,
      missing: false,
      bytes: 874 * 1024 * 1024,
    }),
    cleanSpaces: async () => ({ freed: 412 * 1024 * 1024, open: 0 }),
    moveSpaces: async () => false,
    showSpacesFolder: async () => {},
    openLink: async (url) => void window.open(url, "_blank", "noopener"),
    initialPanel: () => params.get("panel"),
  };
}
