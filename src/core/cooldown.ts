import type { Account, Preset } from "./model";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export function isReady(account: Account, now: number): boolean {
  return account.resetAt === null || account.resetAt <= now;
}

export function remainingMs(account: Account, now: number): number {
  return account.resetAt === null ? 0 : Math.max(0, account.resetAt - now);
}

/** 0 when the cooldown just started, 1 when it is over. */
export function cooldownProgress(account: Account, now: number): number {
  const { resetAt, cooldownStartedAt } = account;
  if (resetAt === null || resetAt <= now) return 1;
  if (cooldownStartedAt === null || cooldownStartedAt >= resetAt) return 0;
  return Math.min(1, Math.max(0, (now - cooldownStartedAt) / (resetAt - cooldownStartedAt)));
}

/** Absolute reset time for a preset, starting from `now` in local time. */
export function presetResetAt(preset: Preset, now: number): number {
  if (preset.kind === "hours") return now + preset.hours * HOUR;
  const [h, m] = preset.time.split(":").map(Number);
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

/**
 * Reset time for a custom "HH:MM" pick: today if still ahead, otherwise tomorrow.
 * Returns null for malformed input.
 */
export function customResetAt(time: string, now: number): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}

export function startCooldown(account: Account, resetAt: number, now: number): Account {
  return { ...account, resetAt, cooldownStartedAt: now };
}

export function clearCooldown(account: Account): Account {
  return { ...account, resetAt: null, cooldownStartedAt: null };
}

/** "2h 14m", "41m", "<1m". */
export function formatCountdown(ms: number): string {
  if (ms < MINUTE) return "<1m";
  const totalMin = Math.ceil(ms / MINUTE);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (h >= 24) {
    const d = Math.floor(h / 24);
    return `${d}d ${h % 24}h`;
  }
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

/** "41 min", "4 h 05 m", for running text. */
export function formatDurationText(ms: number): string {
  const totalMin = Math.max(1, Math.ceil(ms / MINUTE));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, "0")} m`;
}

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short" });

/** "4:35 PM", or "Tue 9:00 AM" when it is not today. */
export function formatClock(at: number, now: number): string {
  const sameDay = new Date(at).toDateString() === new Date(now).toDateString();
  const clock = timeFormat.format(at);
  return sameDay ? clock : `${dayFormat.format(at)} ${clock}`;
}

export function presetLabel(preset: Preset): string {
  if (preset.kind === "tomorrow") return "Tomorrow";
  return preset.hours === 1 ? "1 hour" : `${preset.hours} hours`;
}

export function presetShortLabel(preset: Preset): string {
  return preset.kind === "tomorrow" ? "Tomorrow" : `${preset.hours} h`;
}
