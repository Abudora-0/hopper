import type { BrowserKind } from "../core/model";

export interface BrowserProfile {
  dir: string;
  name: string;
}

export interface BrowserInfo {
  kind: BrowserKind;
  name: string;
  installed: boolean;
  /** False while a browser family has no launch adapter yet. */
  supported: boolean;
  profiles: BrowserProfile[];
}

export interface Snapshot {
  data: unknown;
  revision: number;
}

export interface BrowserViewStatus {
  running: boolean;
  url: string;
  error: string | null;
}

/** Why a global shortcut is not active. field is null when no shortcut can work at all. */
export interface ShortcutError {
  field: "hop" | "switcher" | "shuttle" | null;
  message: string;
}

export interface UpdateInfo {
  version: string;
  notes: string;
}

export interface SpacesInfo {
  folder: string;
  custom: boolean;
  /** The chosen folder is not there, e.g. its drive is unplugged. */
  missing: boolean;
  bytes: number;
}

export interface Cleanup {
  freed: number;
  /** Spaces skipped because their browser is running. */
  open: number;
}

export type WindowKind = "main" | "switcher";
/** desktop: a Tauri window. browser: the browser view or PWA. preview: `pnpm dev` with sample data. */
export type Host = "desktop" | "browser" | "preview";
export type Unlisten = () => void;

/** Everything the UI needs from its host: Tauri, or the local HTTP server. */
export interface HopperApi {
  host: Host;
  windowKind(): WindowKind;
  getData(): Promise<Snapshot>;
  /** Rejects with "conflict" when baseRevision is stale. */
  saveData(data: unknown, baseRevision: number): Promise<number>;
  detectBrowsers(): Promise<BrowserInfo[]>;
  /** signIn opens a private space as a small window on the provider's sign-in page. */
  openAccount(id: string, signIn?: boolean): Promise<void>;
  showMain(panel?: string): Promise<void>;
  closeWindow(): Promise<void>;
  quit(): Promise<void>;
  onDataChanged(cb: (revision: number) => void): Promise<Unlisten>;
  onAccountsReady(cb: () => void): Promise<Unlisten>;
  onOpenPanel(cb: (panel: string) => void): Promise<Unlisten>;
  getShortcutErrors(): Promise<ShortcutError[]>;
  onShortcutErrors(cb: (errors: ShortcutError[]) => void): Promise<Unlisten>;
  /** Project brief markdown; empty when none was written yet. */
  readBrief(id: string): Promise<string>;
  writeBrief(id: string, text: string): Promise<void>;
  deleteBrief(id: string): Promise<void>;
  onBriefChanged(cb: (id: string) => void): Promise<Unlisten>;
  /** Desktop only: shows the folder holding the brief files. */
  showBriefsFolder(): Promise<void>;
  // Browser view controls, only offered in the desktop app.
  browserViewStatus(): Promise<BrowserViewStatus>;
  openBrowserView(): Promise<void>;
  resetBrowserViewLink(): Promise<BrowserViewStatus>;
  /** Desktop only: null when this is the newest version. */
  checkUpdate(): Promise<UpdateInfo | null>;
  /** Desktop only: installs what checkUpdate found and restarts Hopper. */
  installUpdate(): Promise<void>;
  onUpdateAvailable(cb: (info: UpdateInfo) => void): Promise<Unlisten>;
  // Private space storage, desktop only.
  spacesInfo(): Promise<SpacesInfo>;
  cleanSpaces(): Promise<Cleanup>;
  /** Asks for a folder, or goes back to the default. False when nothing was chosen. */
  moveSpaces(toDefault: boolean): Promise<boolean>;
  showSpacesFolder(): Promise<void>;
  /** Opens an https page in the default browser. */
  openLink(url: string): Promise<void>;
  /** Panel requested when the window was created, e.g. "settings". */
  initialPanel(): string | null;
}
