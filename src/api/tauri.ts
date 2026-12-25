import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type {
  BrowserInfo,
  BrowserViewStatus,
  Cleanup,
  HopperApi,
  ShortcutError,
  Snapshot,
  SpacesInfo,
  UpdateInfo,
} from "./types";

declare global {
  interface Window {
    __HOPPER_PANEL__?: string | null;
  }
}

export function createTauriApi(): HopperApi {
  const win = getCurrentWindow();
  return {
    host: "desktop",
    windowKind: () => (win.label === "switcher" ? "switcher" : "main"),
    getData: () => invoke<Snapshot>("get_data"),
    saveData: (data, baseRevision) => invoke<number>("save_data", { data, baseRevision }),
    detectBrowsers: () => invoke<BrowserInfo[]>("detect_browsers"),
    openAccount: (id, signIn = false) => invoke("open_account", { id, signIn }),
    showMain: (panel) => invoke("show_main", { panel: panel ?? null }),
    closeWindow: () => win.close(),
    quit: () => invoke("quit_app"),
    onDataChanged: (cb) => listen<number>("data-changed", (e) => cb(e.payload)),
    onAccountsReady: (cb) => listen("accounts-ready", () => cb()),
    onOpenPanel: (cb) => listen<string>("open-panel", (e) => cb(e.payload)),
    getShortcutErrors: () => invoke<ShortcutError[]>("shortcut_errors"),
    onShortcutErrors: (cb) => listen<ShortcutError[]>("shortcut-errors", (e) => cb(e.payload)),
    readBrief: (id) => invoke<string>("read_brief", { id }),
    writeBrief: (id, text) => invoke("write_brief", { id, text }),
    deleteBrief: (id) => invoke("delete_brief", { id }),
    onBriefChanged: (cb) => listen<string>("brief-changed", (e) => cb(e.payload)),
    showBriefsFolder: () => invoke("show_briefs_folder"),
    browserViewStatus: () => invoke<BrowserViewStatus>("browser_view_status"),
    openBrowserView: () => invoke("open_browser_view"),
    resetBrowserViewLink: () => invoke<BrowserViewStatus>("reset_browser_view_link"),
    checkUpdate: () => invoke<UpdateInfo | null>("check_update"),
    installUpdate: () => invoke("install_update"),
    onUpdateAvailable: (cb) => listen<UpdateInfo>("update-available", (e) => cb(e.payload)),
    spacesInfo: () => invoke<SpacesInfo>("spaces_info"),
    cleanSpaces: () => invoke<Cleanup>("clean_spaces"),
    moveSpaces: (toDefault) => invoke<boolean>("move_spaces", { toDefault }),
    showSpacesFolder: () => invoke("show_spaces_folder"),
    openLink: (url) => invoke("open_link", { url }),
    initialPanel: () => window.__HOPPER_PANEL__ ?? null,
  };
}
