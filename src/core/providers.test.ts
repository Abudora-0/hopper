import { describe, expect, it } from "vitest";
import { monogram } from "../components/marks/ProviderMark";
import { themeFromColor } from "../theme/providers";
import { exportAccounts, importAccounts, parseData } from "./data";
import { defaultData } from "./defaults";
import type { Account, HopperData } from "./model";
import { addProvider, newProvider, providerFormError, removeProvider } from "./providers";

const account = (id: string, provider: string): Account => ({
  id,
  provider,
  label: id,
  email: "",
  tag: "",
  browser: "brave",
  profileDir: "Default",
  profileName: "",
  notes: "",
  resetAt: null,
  cooldownStartedAt: null,
  lastUsedAt: null,
  urlOverride: null,
  googleAccount: null,
  container: "",
  space: false,
  createdAt: 0,
});

function withPerplexity(): { data: HopperData; id: string } {
  const base = defaultData();
  const provider = newProvider({ name: "Perplexity", url: "https://www.perplexity.ai/", color: "#22C3B5" }, base);
  const data = addProvider(base, provider);
  return { data, id: provider.id };
}

describe("custom providers", () => {
  it("gets a readable id and becomes the selected provider", () => {
    const { data, id } = withPerplexity();
    expect(id).toMatch(/^perplexity-[0-9a-f]{4}$/);
    expect(data.ui.lastProvider).toBe(id);
    expect(data.providers[data.providers.length - 1]?.cooldownPresets.length).toBeGreaterThan(0);
  });

  it("removes its accounts and routes, and moves the selection away", () => {
    const { data, id } = withPerplexity();
    const busy: HopperData = {
      ...data,
      accounts: [account("a", id), account("b", "claude")],
      routes: [...data.routes, { id: "r", label: "Search", provider: id, focus: "" }],
      ui: { ...data.ui, routeId: "r", handoffSource: id },
    };
    const after = removeProvider(busy, id);
    expect(after.providers.some((p) => p.id === id)).toBe(false);
    expect(after.accounts.map((a) => a.id)).toEqual(["b"]);
    expect(after.routes.some((r) => r.provider === id)).toBe(false);
    expect(after.ui).toMatchObject({ lastProvider: "claude", handoffSource: "claude", routeId: null });
  });

  it("never removes a built-in provider", () => {
    const data = defaultData();
    expect(removeProvider(data, "gemini")).toBe(data);
  });

  it("checks the name and web address", () => {
    const { data } = withPerplexity();
    const ok = { name: "Mistral", url: "https://chat.mistral.ai/", color: "#FF6B6B" };
    expect(providerFormError(ok, data, null)).toBeNull();
    expect(providerFormError({ ...ok, name: "  " }, data, null)).toMatch(/name/);
    expect(providerFormError({ ...ok, name: "perplexity" }, data, null)).toMatch(/already/);
    expect(providerFormError({ ...ok, url: "chat.mistral.ai" }, data, null)).toMatch(/https/);
    expect(providerFormError({ ...ok, url: "file:///C:/x" }, data, null)).toMatch(/https/);
  });
});

describe("loading and moving data", () => {
  it("keeps built-in providers first and repairs a missing selection", () => {
    const { data } = withPerplexity();
    const custom = data.providers[data.providers.length - 1]!;
    const raw = { ...data, providers: [custom, ...data.providers.slice(1, 3)], ui: { ...data.ui, lastProvider: "gone-1234" } };
    const parsed = parseData(JSON.parse(JSON.stringify(raw)));
    expect(parsed.providers.map((p) => p.id)).toEqual(["claude", "chatgpt", "gemini", custom.id]);
    expect(parsed.ui.lastProvider).toBe("claude");
  });

  it("exports custom providers with their accounts and imports them back", () => {
    const { data, id } = withPerplexity();
    const file = exportAccounts({ ...data, accounts: [account("p1", id)] }, 0);
    const result = importAccounts(defaultData(), file);
    expect(result.added).toBe(1);
    expect(result.skipped).toBe(0);
    expect(result.data.providers.some((p) => p.id === id)).toBe(true);
  });

  it("skips imported accounts whose provider is unknown", () => {
    const file = exportAccounts({ ...defaultData(), accounts: [account("x", "nowhere-0000")] }, 0);
    const result = importAccounts(defaultData(), file);
    expect(result).toMatchObject({ added: 0, skipped: 1 });
  });
});

describe("custom provider look", () => {
  it("builds a theme from one color with fixed lightness per role", () => {
    const theme = themeFromColor("#22C3B5");
    expect(theme.a).toBe("#22C3B5");
    expect(theme.ink).toMatch(/ 11%\)$/);
    expect(theme.soft).toMatch(/ 93%\)$/);
  });

  it("uses one or two initials", () => {
    expect(monogram("Perplexity")).toBe("P");
    expect(monogram("le chat")).toBe("LC");
  });
});
