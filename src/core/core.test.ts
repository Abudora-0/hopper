import { describe, expect, it } from "vitest";
import {
  cooldownProgress,
  customResetAt,
  formatCountdown,
  isReady,
  presetResetAt,
  startCooldown,
} from "./cooldown";
import { exportAccounts, importAccounts, parseData } from "./data";
import { defaultData } from "./defaults";
import { lastUsed, latestLimitHit, nextReset, pickNext } from "./hop";
import type { Account } from "./model";

const HOUR = 3_600_000;
const NOW = new Date(2026, 11, 4, 14, 0, 0).getTime();

function account(id: string, extra: Partial<Account> = {}): Account {
  return {
    id,
    provider: "claude",
    label: id,
    email: "",
    tag: "Study",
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
    ...extra,
  };
}

describe("cooldown", () => {
  it("treats null and past resetAt as ready", () => {
    expect(isReady(account("a"), NOW)).toBe(true);
    expect(isReady(account("a", { resetAt: NOW - 1 }), NOW)).toBe(true);
    expect(isReady(account("a", { resetAt: NOW + 1 }), NOW)).toBe(false);
  });

  it("computes ring progress from the cooldown start", () => {
    const a = startCooldown(account("a"), NOW + 4 * HOUR, NOW);
    expect(cooldownProgress(a, NOW)).toBe(0);
    expect(cooldownProgress(a, NOW + HOUR)).toBeCloseTo(0.25);
    expect(cooldownProgress(a, NOW + 5 * HOUR)).toBe(1);
  });

  it("resolves presets to absolute times", () => {
    expect(presetResetAt({ kind: "hours", hours: 3 }, NOW)).toBe(NOW + 3 * HOUR);
    const tomorrow = new Date(presetResetAt({ kind: "tomorrow", time: "09:00" }, NOW));
    expect(tomorrow.getDate()).toBe(5);
    expect(tomorrow.getHours()).toBe(9);
  });

  it("rolls a custom time that already passed to tomorrow", () => {
    expect(new Date(customResetAt("18:30", NOW)!).getDate()).toBe(4);
    expect(new Date(customResetAt("09:15", NOW)!).getDate()).toBe(5);
    expect(customResetAt("25:00", NOW)).toBeNull();
  });

  it("formats countdowns", () => {
    expect(formatCountdown(30_000)).toBe("<1m");
    expect(formatCountdown(41 * 60_000)).toBe("41m");
    expect(formatCountdown(2 * HOUR + 14 * 60_000)).toBe("2h 14m");
    expect(formatCountdown(4 * HOUR + 5 * 60_000)).toBe("4h 05m");
  });
});

describe("hop", () => {
  const accounts = [
    account("used-late", { lastUsedAt: NOW - HOUR }),
    account("used-early", { lastUsedAt: NOW - 3 * HOUR }),
    account("resting", { resetAt: NOW + HOUR, cooldownStartedAt: NOW - HOUR, lastUsedAt: NOW - 10 * HOUR }),
    account("never", { tag: "Work", createdAt: 5 }),
    account("gpt", { provider: "chatgpt" }),
  ];

  it("prefers never-used, then least recently used ready accounts", () => {
    expect(pickNext(accounts, { provider: "claude" }, NOW)?.id).toBe("never");
    expect(pickNext(accounts, { provider: "claude", tag: "Study" }, NOW)?.id).toBe("used-early");
    expect(pickNext(accounts, { provider: "claude", tag: "Study", excludeId: "used-early" }, NOW)?.id).toBe(
      "used-late",
    );
  });

  it("returns null when nothing is ready", () => {
    expect(pickNext([accounts[2]], { provider: "claude" }, NOW)).toBeNull();
  });

  it("finds last used, latest limit hit and next reset", () => {
    expect(lastUsed(accounts, "claude")?.id).toBe("used-late");
    expect(latestLimitHit(accounts, "claude", NOW)?.id).toBe("resting");
    expect(nextReset(accounts, NOW)).toBe(NOW + HOUR);
    expect(nextReset(accounts, NOW + 2 * HOUR)).toBeNull();
  });
});

describe("data", () => {
  it("falls back to defaults for missing or broken data", () => {
    expect(parseData(null).accounts).toEqual([]);
    expect(parseData({ nope: true }).providers).toHaveLength(3);
  });

  it("round-trips an export and merges by id", () => {
    const data = { ...defaultData(), accounts: [account("a"), account("b", { tag: "Lab" })] };
    const text = exportAccounts(data, NOW);
    const base = { ...defaultData(), accounts: [account("a", { label: "old" })] };
    const result = importAccounts(base, text);
    expect(result.added).toBe(1);
    expect(result.updated).toBe(1);
    expect(result.data.accounts.find((a) => a.id === "a")?.label).toBe("a");
    expect(result.data.settings.tags).toContain("Lab");
  });

  it("rejects files that are not exports", () => {
    expect(() => importAccounts(defaultData(), "{}")).toThrow();
    expect(() => importAccounts(defaultData(), "not json")).toThrow();
  });
});
