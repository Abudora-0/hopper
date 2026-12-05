import { z } from "zod";
import { DEFAULT_ROUTES, defaultData } from "./defaults";
import { accountSchema, BUILTIN_PROVIDERS, hopperDataSchema, providerSchema, type Account, type HopperData } from "./model";

/**
 * Turns whatever is on disk into valid data. Missing or broken files fall back
 * to defaults; providers missing from older files are filled in.
 */
export function parseData(raw: unknown): HopperData {
  if (raw === null || raw === undefined) return defaultData();
  // Files from before Handoff have no routes yet; an empty list is kept as is.
  const input = typeof raw === "object" && !("routes" in raw) ? { ...raw, routes: DEFAULT_ROUTES } : raw;
  const parsed = hopperDataSchema.safeParse(input);
  if (!parsed.success) {
    console.warn("Hopper data did not validate, starting from defaults", parsed.error);
    return defaultData();
  }
  const data = parsed.data;
  const defaults = defaultData();
  // Built-in providers always come first, in their usual order.
  data.providers = [
    ...BUILTIN_PROVIDERS.map((id) => data.providers.find((p) => p.id === id) ?? defaults.providers.find((p) => p.id === id)!),
    ...data.providers.filter((p) => !(BUILTIN_PROVIDERS as readonly string[]).includes(p.id)),
  ];
  if (!data.providers.some((p) => p.id === data.ui.lastProvider)) data.ui.lastProvider = BUILTIN_PROVIDERS[0];
  return data;
}

const exportSchema = z.object({
  app: z.literal("hopper"),
  schemaVersion: z.number(),
  exportedAt: z.number(),
  accounts: z.array(accountSchema),
  tags: z.array(z.string()).optional(),
  /** Custom providers the accounts may belong to. */
  providers: z.array(providerSchema).optional(),
});

export function exportAccounts(data: HopperData, now: number): string {
  const builtin = BUILTIN_PROVIDERS as readonly string[];
  const payload: z.infer<typeof exportSchema> = {
    app: "hopper",
    schemaVersion: data.schemaVersion,
    exportedAt: now,
    accounts: data.accounts,
    tags: data.settings.tags,
    providers: data.providers.filter((p) => !builtin.includes(p.id)),
  };
  return JSON.stringify(payload, null, 2);
}

export interface ImportResult {
  data: HopperData;
  added: number;
  updated: number;
  /** Accounts left out because their provider is unknown here. */
  skipped: number;
}

/**
 * Adds accounts from an export file; accounts with the same id are replaced.
 * Custom providers in the file are added when missing.
 */
export function importAccounts(data: HopperData, text: string): ImportResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("That file is not valid JSON.");
  }
  const parsed = exportSchema.safeParse(json);
  if (!parsed.success) throw new Error("That file is not a Hopper account export.");

  const providers = [...data.providers];
  for (const provider of parsed.data.providers ?? []) {
    if (!providers.some((p) => p.id === provider.id)) providers.push(provider);
  }
  const byId = new Map(data.accounts.map((a) => [a.id, a]));
  let added = 0;
  let updated = 0;
  let skipped = 0;
  for (const account of parsed.data.accounts) {
    if (!providers.some((p) => p.id === account.provider)) {
      skipped++;
      continue;
    }
    if (byId.has(account.id)) updated++;
    else added++;
    byId.set(account.id, account);
  }
  const tags = [...data.settings.tags];
  for (const tag of [...(parsed.data.tags ?? []), ...parsed.data.accounts.map((a) => a.tag)]) {
    if (tag && !tags.includes(tag)) tags.push(tag);
  }
  return {
    data: { ...data, providers, accounts: [...byId.values()], settings: { ...data.settings, tags } },
    added,
    updated,
    skipped,
  };
}

export function newId(): string {
  return crypto.randomUUID();
}

/** Readable id from a name plus 4 random hex digits, e.g. "thesis-3fa2". */
export function slugId(name: string, taken: Set<string>, fallback: string): string {
  const slug =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || fallback;
  for (;;) {
    const id = `${slug}-${Math.random().toString(16).slice(2, 6).padEnd(4, "0")}`;
    if (!taken.has(id)) return id;
  }
}

export function replaceAccount(data: HopperData, account: Account): HopperData {
  return { ...data, accounts: data.accounts.map((a) => (a.id === account.id ? account : a)) };
}
