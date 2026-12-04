import type { CSSProperties } from "react";
import { cooldownProgress, formatClock, formatCountdown, isReady, remainingMs } from "../core/cooldown";
import type { Account } from "../core/model";
import { CheckIcon } from "./icons";
import styles from "./Stone.module.css";

interface Props {
  account: Account;
  now: number;
  size: "large" | "mini";
}

/**
 * The account's status disc. Ready is a filled, glowing stone with a check
 * and the word "Ready"; Resting is a ring that fills as time passes, with the
 * countdown inside. Shape and text carry the status, not just color.
 */
export function StoneFace({ account, now, size }: Props) {
  const ready = isReady(account, now);
  const mini = size === "mini";

  if (ready) {
    return (
      <span className={`${styles.stone} ${styles.ready} ${mini ? styles.mini : ""}`}>
        <CheckIcon size={mini ? 22 : 30} strokeWidth={3} />
        {!mini && <span className={styles.readyText}>Ready</span>}
      </span>
    );
  }

  const progress = cooldownProgress(account, now);
  const remaining = formatCountdown(remainingMs(account, now));
  return (
    <span
      className={`${styles.stone} ${styles.resting} ${mini ? styles.mini : ""}`}
      style={{ "--progress": `${progress * 360}deg` } as CSSProperties}
    >
      <span className={styles.inner}>
        <span className={styles.countdown}>{mini ? remaining.replace(" ", "") : remaining}</span>
        {!mini && <span className={styles.back}>back {formatClock(account.resetAt!, now)}</span>}
      </span>
    </span>
  );
}

export function stoneStatusText(account: Account, now: number): string {
  if (isReady(account, now)) return "Ready";
  return `Resting, back at ${formatClock(account.resetAt!, now)}, ${formatCountdown(remainingMs(account, now))} left`;
}
