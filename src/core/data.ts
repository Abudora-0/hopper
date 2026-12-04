import { z } from "zod";
import { DEFAULT_ROUTES, defaultData } from "./defaults";
import { accountSchema, hopperDataSchema, PROVIDER_IDS, type Account, type HopperData } from "./model";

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
  for (const id of PROVIDER_IDS) {
    if (!data.providers.some((p) => p.id === id)) {
      data.providers.push(defaults.providers.find((p) => p.id === id)!);
    }
  }
  return data;
}

const exportSchema = z.object({
  app: z.literal("hopper"),
  schemaVersion: z.number(),
  exportedAt: z.number(),
  accounts: z.array(accountSchema),
  tags: z.array(z.string()).optional(),
});

export function exportAccounts(data: HopperData, now: number): string {
  const payload: z.infer<typeof exportSchema> = {
    app: "hopper",
    schemaVersion: data.schemaVersion,
    exportedAt: now,
    accounts: data.accounts,
    tags: data.settings.tags,
  };
  return JSON.stringify(payload, null, 2);
}

export interface ImportResult {
  data: HopperData;
  added: number;
  updated: number;
}

/** Adds accounts from an export file; accounts with the same id are replaced. */
export function importAccounts(data: HopperData, text: string): ImportResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("That file is not valid JSON.");
  }
  const parsed = exportSchema.safeParse(json);
  if (!parsed.success) throw new Error("That file is not a Hopper account export.");

  const byId = new Map(data.accounts.map((a) => [a.id, a]));
  let added = 0;
  let updated = 0;
  for (const account of parsed.data.accounts) {
    if (byId.has(account.id)) updated++;
    else added++;
    byId.set(account.id, account);
  }
  const tags = [...data.settings.tags];
  for (const tag of [...(parsed.data.tags ?? []), ...parsed.data.accounts.map((a) => a.tag)]) {
    if (tag && !tags.includes(tag)) tags.push(tag);
  }
  return {
    data: { ...data, accounts: [...byId.values()], settings: { ...data.settings, tags } },
    added,
    updated,
  };
}

export function newId(): string {
  return crypto.randomUUID();
}

export function replaceAccount(data: HopperData, account: Account): HopperData {
  return { ...data, accounts: data.accounts.map((a) => (a.id === account.id ? account : a)) };
}
