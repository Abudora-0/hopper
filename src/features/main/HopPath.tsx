import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Account } from "../../core/model";
import { placeText } from "../../core/profiles";
import { MoreIcon, PlusIcon } from "../../components/icons";
import { StoneFace, stoneStatusText } from "../../components/Stone";
import styles from "./HopPath.module.css";

export type StoneAction = "edit" | "limit" | "clear" | "signin" | "delete";

interface Props {
  accounts: Account[];
  now: number;
  nextId: string | null;
  lastUsedId: string | null;
  providerName: string;
  onOpen(account: Account): void;
  onAction(account: Account, action: StoneAction): void;
  onAdd(): void;
}

export function HopPath({ accounts, now, nextId, lastUsedId, providerName, onOpen, onAction, onAdd }: Props) {
  const rowRef = useRef<HTMLOListElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [segments, setSegments] = useState<string[]>([]);
  // Fixed-position menu so the horizontal scroller never clips it.
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const menuFor = menu?.id ?? null;
  const setMenuFor = (id: string | null, anchor?: HTMLElement) => {
    if (!id || !anchor) return setMenu(null);
    const r = anchor.getBoundingClientRect();
    setMenu({ id, x: r.left + r.width / 2, y: r.bottom + 4 });
  };

  // Draw the dotted hop path between the measured stone centers.
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => {
      const origin = row.getBoundingClientRect();
      const discs = [...row.querySelectorAll<HTMLElement>("[data-disc]")].map((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left - origin.left, right: r.right - origin.left, cy: r.top - origin.top + r.height / 2 };
      });
      const paths: string[] = [];
      for (let i = 0; i < discs.length - 1; i++) {
        const a = discs[i];
        const b = discs[i + 1];
        const x1 = a.right + 14;
        const x2 = b.left - 14;
        const mid = (x2 - x1) / 2;
        paths.push(`M${x1} ${a.cy} C ${x1 + mid} ${a.cy}, ${x2 - mid} ${b.cy}, ${x2} ${b.cy}`);
      }
      setSegments(paths);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [accounts.length]);

  // With no scrollbar to drag, the wheel has to move the row sideways.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const before = scroller.scrollLeft;
      scroller.scrollLeft += e.deltaY;
      // At either end the page scrolls as usual.
      if (scroller.scrollLeft !== before) e.preventDefault();
    };
    scroller.addEventListener("wheel", onWheel, { passive: false });
    return () => scroller.removeEventListener("wheel", onWheel);
  }, [accounts.length]);

  useLayoutEffect(() => {
    if (!menuFor) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest("[data-menu]")) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    const onScroll = () => setMenu(null);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [menuFor]);

  if (accounts.length === 0) {
    return (
      <div className={styles.empty}>
        <button type="button" className={styles.addStone} onClick={onAdd}>
          <PlusIcon size={34} />
          <span>Add your first {providerName} account</span>
        </button>
        <p className={styles.emptyHint}>Each account keeps its own login. Hopper opens it already signed in.</p>
      </div>
    );
  }

  return (
    <div ref={scrollerRef} className={styles.scroller}>
      <ol ref={rowRef} className={styles.row} aria-label={`${providerName} accounts`}>
        <svg className={styles.path} aria-hidden="true">
          {segments.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </svg>
        {accounts.map((account, i) => {
          const ready = stoneStatusText(account, now);
          const badge = account.id === nextId ? "next" : account.id === lastUsedId ? "last" : null;
          const resting = ready !== "Ready";
          return (
            <li key={account.id} className={`${styles.item} ${i % 2 ? styles.low : ""}`}>
              <button
                type="button"
                data-disc
                className={styles.disc}
                onClick={() => onOpen(account)}
                aria-label={`Open ${account.label} (${account.tag || "no tag"}). ${ready}.`}
              >
                {badge && (
                  <span className={`${styles.badge} ${badge === "next" ? styles.badgeNext : styles.badgeLast}`}>
                    {badge === "next" ? "Next up" : "Last used"}
                  </span>
                )}
                <StoneFace account={account} now={now} size="large" />
              </button>
              <div className={styles.meta}>
                <div className={styles.labelRow}>
                  <span className={styles.label}>{account.label}</span>
                  <span className={styles.menuWrap} data-menu>
                    <button
                      type="button"
                      className={`icon-btn ${styles.more}`}
                      aria-label={`More for ${account.label}`}
                      aria-haspopup="menu"
                      aria-expanded={menuFor === account.id}
                      onClick={(e) => setMenuFor(menuFor === account.id ? null : account.id, e.currentTarget)}
                    >
                      <MoreIcon />
                    </button>
                    {menu && menu.id === account.id && (
                      <div className={`menu ${styles.menu}`} role="menu" style={{ left: menu.x, top: menu.y }}>
                        {(
                          [
                            resting ? ["clear", "Mark as ready"] : ["limit", "Limit hit"],
                            // Firefox has no window without tabs and an address bar.
                            account.space && account.browser !== "firefox" ? ["signin", "Sign-in window"] : null,
                            ["edit", "Edit account"],
                            ["delete", "Delete account"],
                          ].filter(Boolean) as [StoneAction, string][]
                        ).map(([action, text]) => (
                          <button
                            key={action}
                            type="button"
                            role="menuitem"
                            className={action === "delete" ? "danger" : ""}
                            onClick={() => {
                              setMenuFor(null);
                              onAction(account, action);
                            }}
                          >
                            {text}
                          </button>
                        ))}
                      </div>
                    )}
                  </span>
                </div>
                {account.email && <span className={styles.email}>{account.email}</span>}
                {account.tag && <span className="tag-pill">{account.tag}</span>}
                <span className={styles.where}>{placeText(account)}</span>
                {account.googleAccount != null && (
                  <span className={styles.where}>Google account {account.googleAccount + 1}</span>
                )}
                {account.container && <span className={styles.where}>{account.container} container</span>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
