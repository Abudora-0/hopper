import { z } from "zod";

/** Always present and cannot be removed. Users can add their own next to them. */
export const BUILTIN_PROVIDERS = ["claude", "chatgpt", "gemini"] as const;
export const BROWSER_KINDS = ["brave", "edge", "chrome", "firefox"] as const;
/** Handoff source for an assistant Hopper does not track. */
export const OTHER_SOURCE = "other";
export const THEMES = ["system", "light", "dark"] as const;

export const providerIdSchema = z.string().regex(/^[a-z0-9-]{1,48}$/);
export const browserKindSchema = z.enum(BROWSER_KINDS);
/** Only web pages: the URL is handed to a browser on its command line. */
export const webUrlSchema = z
  .string()
  .url()
  .refine((u) => /^https?:\/\//i.test(u), "Use a web address that starts with https://");

export const presetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("hours"), hours: z.number().positive().max(24 * 14) }),
  // Next occurrence of a wall-clock time, e.g. "09:00".
  z.object({ kind: z.literal("tomorrow"), time: z.string().regex(/^\d{2}:\d{2}$/) }),
]);

export const accountSchema = z.object({
  id: z.string().min(1),
  provider: providerIdSchema,
  label: z.string().min(1).max(60),
  /** Which login this is, typed by the user. Only shown, never used to sign in. */
  email: z.string().max(120).default(""),
  tag: z.string().max(30),
  browser: browserKindSchema,
  /** Opens in a private space Hopper keeps for this account, instead of a browser profile. */
  space: z.boolean().default(false),
  /** The user's browser profile. Empty for accounts in a private space. */
  profileDir: z.string(),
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
  /** Gemini: which Google account in the profile, 0 for the first. Opens gemini.google.com/u/N/app. */
  googleAccount: z.number().int().min(0).max(9).nullable().default(null),
  /** Firefox: a container name, opened through the "Open external links in a container" add-on. */
  container: z.string().max(40).default(""),
  createdAt: z.number(),
});

export const providerSchema = z.object({
  id: providerIdSchema,
  name: z.string().min(1).max(40),
  url: webUrlSchema,
  cooldownPresets: z.array(presetSchema),
  /** Custom providers only: the color their theme is built from. */
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .nullable()
    .default(null),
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
  checkForUpdates: z.boolean().default(true),
  /** Install a new version without asking. Off means Hopper only tells you. */
  autoUpdate: z.boolean().default(true),
  /** Private spaces in Brave and Edge report the limit message they see. */
  autoLimit: z.boolean().default(true),
  theme: z.enum(THEMES).default("system"),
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
  /** A provider id, or OTHER_SOURCE. */
  handoffSource: z.string().default("claude"),
  introSeen: z.boolean().default(false),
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
export type BuiltinProviderId = (typeof BUILTIN_PROVIDERS)[number];
export type BrowserKind = z.infer<typeof browserKindSchema>;
export type Preset = z.infer<typeof presetSchema>;
export type Account = z.infer<typeof accountSchema>;
export type Provider = z.infer<typeof providerSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type Theme = (typeof THEMES)[number];
export type UiState = z.infer<typeof uiStateSchema>;
export type Route = z.infer<typeof routeSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
export type HopperData = z.infer<typeof hopperDataSchema>;

export const BROWSER_NAMES: Record<BrowserKind, string> = {
  brave: "Brave",
  edge: "Edge",
  chrome: "Chrome",
  firefox: "Firefox",
};
