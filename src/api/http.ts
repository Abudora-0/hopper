import { createSseParser } from "./sse";
import type { BrowserInfo, HopperApi, ShortcutError, Snapshot, Unlisten } from "./types";

// Talks to the server Hopper runs on 127.0.0.1 when the browser view is on.

/** Thrown when this browser has no valid token, e.g. after the link was reset. */
export const UNPAIRED = "This browser is not paired with Hopper.";
/** Thrown when the desktop app is not running. */
export const OFFLINE = "Hopper is not running on this computer.";

const TOKEN_KEY = "hopper-token";
const RETRY_MS = 3000;

/** The pairing link carries the token in the fragment; keep it and clear the address bar. */
function takeToken(): string | null {
  const match = /token=([0-9a-f]{64})/.exec(location.hash);
  if (match) {
    localStorage.setItem(TOKEN_KEY, match[1]);
    history.replaceState(null, "", location.pathname + location.search);
  }
  return localStorage.getItem(TOKEN_KEY);
}

export function createHttpApi(): HopperApi {
  const token = takeToken();
  const params = new URLSearchParams(location.search);
  const auth = { Authorization: `Bearer ${token}` };

  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (!token) throw UNPAIRED;
    let res: Response;
    try {
      res = await fetch(`/api/${path}`, {
        method,
        headers: body === undefined ? auth : { ...auth, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw OFFLINE;
    }
    if (res.status === 401) throw UNPAIRED;
    // Errors come back as plain text, "conflict" included, like the Tauri commands.
    if (!res.ok) throw (await res.text()) || `Request failed (${res.status}).`;
    return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
  }

  const handlers = new Map<string, Set<(data: string) => void>>();
  const dispatch = (event: string, data: string) => handlers.get(event)?.forEach((cb) => cb(data));
  let streaming = false;

  async function stream() {
    for (;;) {
      try {
        const res = await fetch("/api/events", { headers: auth, cache: "no-store" });
        if (res.ok && res.body) {
          // Anything saved while disconnected is picked up by a reload.
          dispatch("data-changed", "0");
          const parse = createSseParser((m) => dispatch(m.event, m.data));
          const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            parse(value);
          }
        }
      } catch {
        // Hopper quit or restarted; try again shortly.
      }
      await new Promise((r) => setTimeout(r, RETRY_MS));
    }
  }

  function on(event: string, cb: (data: string) => void): Promise<Unlisten> {
    const set = handlers.get(event) ?? new Set();
    handlers.set(event, set);
    set.add(cb);
    if (!streaming && token) {
      streaming = true;
      void stream();
    }
    return Promise.resolve(() => void set.delete(cb));
  }

  const desktopOnly = () => Promise.reject("Only available in the Hopper desktop app.");
  const noop = async () => {};

  return {
    host: "browser",
    windowKind: () => "main",
    getData: () => request<Snapshot>("GET", "data"),
    saveData: (data, baseRevision) => request<number>("PUT", "data", { data, baseRevision }),
    detectBrowsers: () => request<BrowserInfo[]>("GET", "browsers"),
    openAccount: (id) => request("POST", `accounts/${encodeURIComponent(id)}/open`),
    showMain: noop,
    closeWindow: noop,
    quit: noop,
    onDataChanged: (cb) => on("data-changed", (d) => cb(Number(d))),
    onAccountsReady: (cb) => on("accounts-ready", () => cb()),
    onOpenPanel: () => Promise.resolve(() => {}),
    getShortcutErrors: () => request<ShortcutError[]>("GET", "shortcut-errors"),
    onShortcutErrors: (cb) => on("shortcut-errors", (d) => cb(JSON.parse(d) as ShortcutError[])),
    readBrief: (id) => request<string>("GET", `briefs/${encodeURIComponent(id)}`),
    writeBrief: (id, text) => request("PUT", `briefs/${encodeURIComponent(id)}`, { text }),
    deleteBrief: (id) => request("DELETE", `briefs/${encodeURIComponent(id)}`),
    onBriefChanged: (cb) => on("brief-changed", (d) => cb(JSON.parse(d) as string)),
    showBriefsFolder: desktopOnly,
    browserViewStatus: desktopOnly,
    openBrowserView: desktopOnly,
    resetBrowserViewLink: desktopOnly,
    checkUpdate: desktopOnly,
    installUpdate: desktopOnly,
    onUpdateAvailable: () => Promise.resolve(() => {}),
    spacesInfo: desktopOnly,
    cleanSpaces: desktopOnly,
    moveSpaces: desktopOnly,
    showSpacesFolder: desktopOnly,
    openLink: async (url) => void window.open(url, "_blank", "noopener"),
    initialPanel: () => params.get("panel"),
  };
}
