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

export type WindowKind = "main" | "switcher";
export type Unlisten = () => void;

/** Everything the UI needs from its host. Tauri today, a local HTTP server in Phase 2. */
export interface HopperApi {
  windowKind(): WindowKind;
  getData(): Promise<Snapshot>;
  /** Rejects with "conflict" when baseRevision is stale. */
  saveData(data: unknown, baseRevision: number): Promise<number>;
  detectBrowsers(): Promise<BrowserInfo[]>;
  openAccount(id: string): Promise<void>;
  showMain(panel?: string): Promise<void>;
  closeWindow(): Promise<void>;
  quit(): Promise<void>;
  onDataChanged(cb: (revision: number) => void): Promise<Unlisten>;
  onAccountsReady(cb: () => void): Promise<Unlisten>;
  onOpenPanel(cb: (panel: string) => void): Promise<Unlisten>;
  onShortcutErrors(cb: (errors: string[]) => void): Promise<Unlisten>;
  /** Panel requested when the window was created, e.g. "settings". */
  initialPanel(): string | null;
}
