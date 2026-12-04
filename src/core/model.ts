import { z } from "zod";

export const PROVIDER_IDS = ["claude", "chatgpt", "gemini"] as const;
export const BROWSER_KINDS = ["brave", "edge", "chrome", "firefox"] as const;
/** Where a handoff comes from: a provider, or any other assistant. */
export const HANDOFF_SOURCES = [...PROVIDER_IDS, "other"] as const;

export const providerIdSchema = z.enum(PROVIDER_IDS);
export const browserKindSchema = z.enum(BROWSER_KINDS);

export const presetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("hours"), hours: z.number().positive().max(24 * 14) }),
  // Next occurrence of a wall-clock time, e.g. "09:00".
  z.object({ kind: z.literal("tomorrow"), time: z.string().regex(/^\d{2}:\d{2}$/) }),
]);

export const accountSchema = z.object({
  id: z.string().min(1),
  provider: providerIdSchema,
  label: z.string().min(1).max(60),
  tag: z.string().max(30),
  browser: browserKindSchema,
  profileDir: z.string().min(1),
  /** Display name of the profile at the time it was picked. */
  profileName: z.string().default(""),
  notes: z.string().default(""),
  /** Absolute epoch ms. null or past means Ready. Never a countdown, so it survives restarts. */
  resetAt: z.number().nullable().default(null),
  /** When the current cooldown started, for the progress ring. */
  cooldownStartedAt: z.number().nullable().default(null),
  lastUsedAt: z.number().nullable().default(null),
  /** Optional URL instead of the provider default, e.g. Gemini with ?authuser=1. */
  urlOverride: z.string().nullable().default(null),
  createdAt: z.number(),
});

export const providerSchema = z.object({
  id: providerIdSchema,
  name: z.string(),
  url: z.string().url(),
  cooldownPresets: z.array(presetSchema),
});

export const settingsSchema = z.object({
  defaultBrowser: browserKindSchema,
  shortcuts: z.object({
    hop: z.string(),
    switcher: z.string(),
    /** Wraps the copied text as context from another assistant. */
    shuttle: z.string().default("Ctrl+Alt+Shift+C"),
  }),
  notifyOnReady: z.boolean(),
  playSound: z.boolean(),
  startWithOS: z.boolean(),
  rethemePerProvider: z.boolean(),
  showNextResetInTray: z.boolean(),
  /** Serve the UI on 127.0.0.1 for a browser tab or PWA. */
  browserView: z.boolean().default(false),
  tags: z.array(z.string()),
});

/** A handoff target: which provider suits a kind of work, and how to brief it. */
export const routeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).max(40),
  provider: providerIdSchema,
  /** Closing guidance for the receiving assistant. */
  focus: z.string().max(400).default(""),
});

/** A project whose brief lives in its own markdown file, named after the id. */
export const workspaceSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,64}$/),
  name: z.string().min(1).max(60),
  createdAt: z.number(),
});

export const uiStateSchema = z.object({
  lastProvider: providerIdSchema,
  tagFilter: z.string().nullable(),
  workspaceId: z.string().nullable().default(null),
  routeId: z.string().nullable().default(null),
  handoffSource: z.enum(HANDOFF_SOURCES).default("claude"),
});

export const SCHEMA_VERSION = 1;

export const hopperDataSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  accounts: z.array(accountSchema),
  providers: z.array(providerSchema),
  settings: settingsSchema,
  routes: z.array(routeSchema),
  workspaces: z.array(workspaceSchema).default([]),
  ui: uiStateSchema,
});

export type ProviderId = z.infer<typeof providerIdSchema>;
export type BrowserKind = z.infer<typeof browserKindSchema>;
export type Preset = z.infer<typeof presetSchema>;
export type Account = z.infer<typeof accountSchema>;
export type Provider = z.infer<typeof providerSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type UiState = z.infer<typeof uiStateSchema>;
export type Route = z.infer<typeof routeSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
export type HandoffSource = (typeof HANDOFF_SOURCES)[number];
export type HopperData = z.infer<typeof hopperDataSchema>;

export const BROWSER_NAMES: Record<BrowserKind, string> = {
  brave: "Brave",
  edge: "Edge",
  chrome: "Chrome",
  firefox: "Firefox",
};
