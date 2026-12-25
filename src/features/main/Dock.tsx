import { formatClock } from "../../core/cooldown";
import type { Account } from "../../core/model";
import { ArrowRightIcon, CheckIcon, ClockIcon, PlusIcon } from "../../components/icons";
import styles from "./Dock.module.css";

interface Props {
  providerName: string;
  now: number;
  limitHit: Account | null;
  next: Account | null;
  /** Ready accounts other than the one that hit its limit. */
  readyOthers: number;
  nextResetAt: number | null;
  hopShortcut: string;
  canLimitHit: boolean;
  onHop(): void;
  onLimitHit(): void;
  onAdd(): void;
}

export function Dock(p: Props) {
  const others = p.readyOthers === 1 ? "1 other account is ready" : `${p.readyOthers} other accounts are ready`;
  let title: string;
  let sub: string;
  if (p.limitHit) {
    title = `${p.limitHit.label} hit its limit`;
    sub = `Back at ${formatClock(p.limitHit.resetAt!, p.now)} · ${others}`;
  } else if (p.next) {
    title = `Ready on ${p.providerName}`;
    sub = "Press Limit hit when an account runs out";
  } else if (p.nextResetAt) {
    title = "Nothing ready right now";
    sub = `Next account is back at ${formatClock(p.nextResetAt, p.now)}`;
  } else {
    title = `No ${p.providerName} accounts yet`;
    sub = "Add one to start hopping";
  }

  return (
    <section className={styles.dock} aria-label="Hop controls">
      <span className={styles.status} aria-hidden="true">
        {p.limitHit || !p.next ? <ClockIcon size={26} /> : <CheckIcon size={26} />}
      </span>
      <div className={styles.text} aria-live="polite">
        <strong>{title}</strong>
        <span>{sub}</span>
      </div>
      <button type="button" className={`btn btn-primary ${styles.hop}`} onClick={p.onHop} disabled={!p.next}>
        {p.next ? (
          <>
            <span className={styles.target}>Hop to {p.next.label}</span>
            <ArrowRightIcon />
          </>
        ) : (
          "No account ready"
        )}
        {p.hopShortcut && <kbd className="kbd">{p.hopShortcut}</kbd>}
      </button>
      <button type="button" className={`btn btn-outline ${styles.secondary}`} onClick={p.onLimitHit} disabled={!p.canLimitHit}>
        Limit hit
      </button>
      <button type="button" className={`btn btn-soft ${styles.secondary}`} onClick={p.onAdd} aria-label="Add account">
        <PlusIcon size={18} />
        <span className={styles.addLabel}>Add account</span>
      </button>
    </section>
  );
}
