import { isReady } from "./cooldown";
import type { Account, ProviderId } from "./model";

export interface HopQuery {
  provider: ProviderId;
  tag?: string | null;
  /** Usually the account that just hit its limit. */
  excludeId?: string;
}

export function accountsFor(accounts: Account[], provider: ProviderId, tag?: string | null): Account[] {
  return accounts.filter((a) => a.provider === provider && (!tag || a.tag === tag));
}

/**
 * Next Ready account: least recently used first, never-used before used,
 * then oldest created. Mirrored in src-tauri/src/hop.rs for the global shortcut.
 */
export function pickNext(accounts: Account[], query: HopQuery, now: number): Account | null {
  const candidates = accountsFor(accounts, query.provider, query.tag).filter(
    (a) => a.id !== query.excludeId && isReady(a, now),
  );
  candidates.sort((x, y) => {
    const lx = x.lastUsedAt ?? -1;
    const ly = y.lastUsedAt ?? -1;
    return lx !== ly ? lx - ly : x.createdAt - y.createdAt;
  });
  return candidates[0] ?? null;
}

export function lastUsed(accounts: Account[], provider: ProviderId): Account | null {
  let best: Account | null = null;
  for (const a of accounts) {
    if (a.provider !== provider || a.lastUsedAt === null) continue;
    if (!best || a.lastUsedAt > (best.lastUsedAt ?? 0)) best = a;
  }
  return best;
}

/** The account whose cooldown started most recently and is still running. */
export function latestLimitHit(accounts: Account[], provider: ProviderId, now: number): Account | null {
  let best: Account | null = null;
  for (const a of accounts) {
    if (a.provider !== provider || isReady(a, now)) continue;
    if (!best || (a.cooldownStartedAt ?? 0) > (best.cooldownStartedAt ?? 0)) best = a;
  }
  return best;
}

/** Earliest future reset among resting accounts, or null if all are ready. */
export function nextReset(accounts: Account[], now: number): number | null {
  let min: number | null = null;
  for (const a of accounts) {
    if (a.resetAt !== null && a.resetAt > now && (min === null || a.resetAt < min)) min = a.resetAt;
  }
  return min;
}

export function readyCount(accounts: Account[], provider: ProviderId, now: number): number {
  return accounts.filter((a) => a.provider === provider && isReady(a, now)).length;
}
