import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { BrowserInfo, HopperApi, Snapshot } from "./types";

declare global {
  interface Window {
    __HOPPER_PANEL__?: string | null;
  }
}

export function createTauriApi(): HopperApi {
  const win = getCurrentWindow();
  return {
    windowKind: () => (win.label === "switcher" ? "switcher" : "main"),
    getData: () => invoke<Snapshot>("get_data"),
    saveData: (data, baseRevision) => invoke<number>("save_data", { data, baseRevision }),
    detectBrowsers: () => invoke<BrowserInfo[]>("detect_browsers"),
    openAccount: (id) => invoke("open_account", { id }),
    showMain: (panel) => invoke("show_main", { panel: panel ?? null }),
    closeWindow: () => win.close(),
    quit: () => invoke("quit_app"),
    onDataChanged: (cb) => listen<number>("data-changed", (e) => cb(e.payload)),
    onAccountsReady: (cb) => listen("accounts-ready", () => cb()),
    onOpenPanel: (cb) => listen<string>("open-panel", (e) => cb(e.payload)),
    onShortcutErrors: (cb) => listen<string[]>("shortcut-errors", (e) => cb(e.payload)),
    initialPanel: () => window.__HOPPER_PANEL__ ?? null,
  };
}
