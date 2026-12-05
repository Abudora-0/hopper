import { slugId } from "./data";
import { BUILTIN_PROVIDERS, OTHER_SOURCE, type HopperData, type Preset, type Provider } from "./model";

export const CUSTOM_PRESETS: Preset[] = [
  { kind: "hours", hours: 1 },
  { kind: "hours", hours: 3 },
  { kind: "hours", hours: 5 },
  { kind: "tomorrow", time: "09:00" },
];

export function isBuiltin(id: string): boolean {
  return (BUILTIN_PROVIDERS as readonly string[]).includes(id);
}

/** The provider with this id, or the first one when it is gone (e.g. just removed). */
export function providerById(providers: Provider[], id: string): Provider {
  return providers.find((p) => p.id === id) ?? providers[0];
}

export interface ProviderFields {
  name: string;
  url: string;
  color: string;
}

export function newProvider(fields: ProviderFields, data: HopperData): Provider {
  const taken = new Set([...data.providers.map((p) => p.id), OTHER_SOURCE]);
  return {
    id: slugId(fields.name, taken, "provider"),
    name: fields.name.trim(),
    url: fields.url.trim(),
    color: fields.color,
    cooldownPresets: structuredClone(CUSTOM_PRESETS),
  };
}

/** Adds the provider and selects it, so its empty stage invites a first account. */
export function addProvider(data: HopperData, provider: Provider): HopperData {
  return { ...data, providers: [...data.providers, provider], ui: { ...data.ui, lastProvider: provider.id } };
}

export function updateProvider(data: HopperData, id: string, fields: ProviderFields): HopperData {
  return {
    ...data,
    providers: data.providers.map((p) =>
      p.id === id ? { ...p, name: fields.name.trim(), url: fields.url.trim(), color: fields.color } : p,
    ),
  };
}

/** Removes a custom provider with its accounts and routes. Built-in providers stay. */
export function removeProvider(data: HopperData, id: string): HopperData {
  if (isBuiltin(id)) return data;
  const routes = data.routes.filter((r) => r.provider !== id);
  const fallback = BUILTIN_PROVIDERS[0];
  return {
    ...data,
    providers: data.providers.filter((p) => p.id !== id),
    accounts: data.accounts.filter((a) => a.provider !== id),
    routes,
    ui: {
      ...data.ui,
      lastProvider: data.ui.lastProvider === id ? fallback : data.ui.lastProvider,
      handoffSource: data.ui.handoffSource === id ? fallback : data.ui.handoffSource,
      routeId: routes.some((r) => r.id === data.ui.routeId) ? data.ui.routeId : null,
    },
  };
}

/** Error text for a provider form, or null when it can be saved. */
export function providerFormError(fields: ProviderFields, data: HopperData, editingId: string | null): string | null {
  const name = fields.name.trim();
  if (!name) return "Give it a name.";
  if (data.providers.some((p) => p.id !== editingId && p.name.toLowerCase() === name.toLowerCase())) {
    return `You already have a provider called ${name}.`;
  }
  let url: URL;
  try {
    url = new URL(fields.url.trim());
  } catch {
    return "Enter the full web address, starting with https://";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return "Use a web address that starts with https://";
  return null;
}
