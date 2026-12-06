import { BROWSER_NAMES, type Account, type BrowserKind, type ProviderId } from "./model";

type Login = Pick<Account, "provider" | "browser" | "googleAccount" | "container">;

/**
 * What keeps two accounts in one browser profile apart. A profile holds one
 * login per site, except Google's numbered accounts (Gemini) and Firefox
 * containers. Accounts sharing a profile and a slot open the same login.
 */
export function loginSlot(a: Login): string {
  if (a.provider === "gemini") return `google:${a.googleAccount ?? 0}`;
  if (a.browser === "firefox") return `container:${a.container.trim().toLowerCase()}`;
  return "";
}

/** "Brave · Private space", "Edge · Work". */
export function placeText(a: Pick<Account, "browser" | "space" | "profileDir" | "profileName">): string {
  return `${BROWSER_NAMES[a.browser]} · ${a.space ? "Private space" : a.profileName || a.profileDir}`;
}

/** Other accounts of the same provider that open in this browser profile. */
export function profileUsers(
  accounts: Account[],
  selfId: string | undefined,
  where: { provider: ProviderId; browser: BrowserKind; profileDir: string },
): Account[] {
  return accounts.filter(
    (a) =>
      a.id !== selfId && a.provider === where.provider && a.browser === where.browser && a.profileDir === where.profileDir,
  );
}

/** The first Google account number no other Gemini account uses in this profile. */
export function nextGoogleAccount(users: Account[]): number {
  const taken = new Set(users.map((a) => a.googleAccount ?? 0));
  let n = 0;
  while (taken.has(n)) n++;
  return n;
}
