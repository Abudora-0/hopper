import { useEffect, useState } from "react";

/**
 * Current time, refreshed on an interval, when the window regains focus,
 * and whenever `refreshOn` changes (e.g. new data, so a fresh cooldown never
 * renders against a stale clock).
 */
export function useNow(intervalMs = 10_000, refreshOn?: unknown): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => setNow(Date.now()), [refreshOn]);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, intervalMs);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [intervalMs]);
  return now;
}
