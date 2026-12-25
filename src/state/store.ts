import { create } from "zustand";
import { api, type BrowserInfo, type ShortcutError, type UpdateInfo } from "../api";
import { parseData } from "../core/data";
import type { HopperData } from "../core/model";

export interface Toast {
  id: number;
  text: string;
  tone: "info" | "error";
}

interface AppState {
  data: HopperData | null;
  revision: number;
  browsers: BrowserInfo[];
  shortcutErrors: ShortcutError[];
  /** A newer version found by the check at start or from About. */
  newVersion: UpdateInfo | null;
  toast: Toast | null;
  load(): Promise<void>;
  /** Applies a change to the latest data and saves it, retrying once on a conflict. */
  update(change: (data: HopperData) => HopperData): Promise<void>;
  open(accountId: string, signIn?: boolean): Promise<void>;
  scanBrowsers(): Promise<void>;
  showToast(text: string, tone?: Toast["tone"]): void;
}

let toastId = 0;

export const useApp = create<AppState>((set, get) => ({
  data: null,
  revision: 0,
  browsers: [],
  shortcutErrors: [],
  newVersion: null,
  toast: null,

  async load() {
    const snap = await api.getData();
    const data = parseData(snap.data);
    set({ data, revision: snap.revision });
    // First run: persist defaults so the backend has something to read.
    if (snap.data === null) {
      try {
        set({ revision: await api.saveData(data, snap.revision) });
      } catch (e) {
        // Another window saved first; take its data instead.
        if (e !== "conflict") throw e;
        const latest = await api.getData();
        set({ data: parseData(latest.data), revision: latest.revision });
      }
    }
  },

  async update(change) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const { data, revision } = get();
      if (!data) return;
      const next = change(data);
      try {
        const newRevision = await api.saveData(next, revision);
        set({ data: next, revision: newRevision });
        return;
      } catch (e) {
        if (e !== "conflict" || attempt === 1) {
          get().showToast(`Could not save: ${String(e)}`, "error");
          return;
        }
        await get().load();
      }
    }
  },

  async open(accountId, signIn) {
    try {
      await api.openAccount(accountId, signIn);
    } catch (e) {
      get().showToast(String(e), "error");
    }
  },

  async scanBrowsers() {
    try {
      set({ browsers: await api.detectBrowsers() });
    } catch (e) {
      get().showToast(`Could not scan browsers: ${String(e)}`, "error");
    }
  },

  showToast(text, tone = "info") {
    const toast = { id: ++toastId, text, tone };
    set({ toast });
    setTimeout(() => {
      if (get().toast?.id === toast.id) set({ toast: null });
    }, 5000);
  },
}));

let syncStarted: Promise<void> | null = null;

/** Keeps every window in sync with saves made elsewhere (other window, tray, shortcut). Runs once. */
export function startSync(): Promise<void> {
  syncStarted ??= sync();
  return syncStarted;
}

async function sync(): Promise<void> {
  await useApp.getState().load();
  await api.onDataChanged((revision) => {
    if (revision !== useApp.getState().revision) void useApp.getState().load();
  });
  await api.onShortcutErrors((errors) => useApp.setState({ shortcutErrors: errors }));
  useApp.setState({ shortcutErrors: await api.getShortcutErrors() });
  await api.onUpdateAvailable((info) => useApp.setState({ newVersion: info }));
}
