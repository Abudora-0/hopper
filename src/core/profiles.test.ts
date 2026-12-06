import { describe, expect, it } from "vitest";
import type { Account } from "./model";
import { loginSlot, nextGoogleAccount, placeText, profileUsers } from "./profiles";

const account = (id: string, over: Partial<Account> = {}): Account => ({
  id,
  provider: "claude",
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
  ...over,
});

describe("login slots", () => {
  it("gives Chromium accounts one login per profile", () => {
    expect(loginSlot(account("a"))).toBe(loginSlot(account("b")));
  });

  it("tells Gemini accounts apart by Google account number", () => {
    const first = account("a", { provider: "gemini", googleAccount: null });
    const zero = account("b", { provider: "gemini", googleAccount: 0 });
    const second = account("c", { provider: "gemini", googleAccount: 1 });
    expect(loginSlot(first)).toBe(loginSlot(zero));
    expect(loginSlot(first)).not.toBe(loginSlot(second));
  });

  it("tells Firefox accounts apart by container, ignoring case and spaces", () => {
    const study = account("a", { browser: "firefox", container: "Study" });
    expect(loginSlot(study)).toBe(loginSlot(account("b", { browser: "firefox", container: " study " })));
    expect(loginSlot(study)).not.toBe(loginSlot(account("c", { browser: "firefox", container: "Work" })));
  });
});

describe("place text", () => {
  it("names the private space or the profile", () => {
    expect(placeText(account("a", { space: true, profileDir: "" }))).toBe("Brave · Private space");
    expect(placeText(account("b", { profileDir: "Profile 2", profileName: "Work" }))).toBe("Brave · Work");
    expect(placeText(account("c", { browser: "edge", profileDir: "Profile 3" }))).toBe("Edge · Profile 3");
  });
});

describe("profile users", () => {
  const accounts = [
    account("a"),
    account("b", { profileDir: "Profile 1" }),
    account("c", { provider: "chatgpt" }),
    account("d", { browser: "chrome" }),
    account("e"),
  ];

  it("finds other accounts of the provider in that profile", () => {
    const users = profileUsers(accounts, "a", { provider: "claude", browser: "brave", profileDir: "Default" });
    expect(users.map((a) => a.id)).toEqual(["e"]);
  });

  it("picks the first free Google account number", () => {
    const gemini = (id: string, n: number | null) => account(id, { provider: "gemini", googleAccount: n });
    expect(nextGoogleAccount([])).toBe(0);
    expect(nextGoogleAccount([gemini("a", null), gemini("b", 1)])).toBe(2);
    expect(nextGoogleAccount([gemini("a", 0), gemini("b", 2)])).toBe(1);
  });
});
