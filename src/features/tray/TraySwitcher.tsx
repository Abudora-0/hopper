import { useEffect, type CSSProperties } from "react";
import { api } from "../../api";
import { accountsFor, pickNext, readyCount } from "../../core/hop";
import { providerById } from "../../core/providers";
import type { Account, HopperData } from "../../core/model";
import { ArrowRightIcon, HandoffIcon, SlidersIcon } from "../../components/icons";
import { HopperLogo } from "../../components/marks/HopperLogo";
import { ProviderTile } from "../../components/ProviderTile";
import { StoneFace, stoneStatusText } from "../../components/Stone";
import { useNow } from "../../hooks/useNow";
import { useApp } from "../../state/store";
import { providerVars } from "../../theme/providers";
import styles from "./TraySwitcher.module.css";

/** Next ready account: the last used provider first, then any provider. */
function hopTarget(data: HopperData, now: number): Account | null {
  const order = [data.ui.lastProvider, ...data.providers.map((p) => p.id).filter((id) => id !== data.ui.lastProvider)];
  for (const provider of order) {
    const next = pickNext(data.accounts, { provider }, now);
    if (next) return next;
  }
  return null;
}

export function TraySwitcher({ data }: { data: HopperData }) {
  const now = useNow(15_000, data);
  const open = useApp((s) => s.open);
  const target = hopTarget(data, now);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && void api.closeWindow();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const launch = async (account: Account) => {
    await open(account.id);
    void api.closeWindow();
  };

  const providerName = (id: string) => data.providers.find((p) => p.id === id)?.name ?? id;

  return (
    <div className={styles.panel}>
      <header className={styles.header}>
        <HopperLogo size={36} title="" />
        <span className={styles.brand}>Hopper</span>
        <button
          type="button"
          className={styles.settings}
          aria-label="Open handoff"
          title="Handoff"
          onClick={async () => {
            await api.showMain("handoff");
            void api.closeWindow();
          }}
        >
          <HandoffIcon size={22} />
        </button>
        <button
          type="button"
          className={styles.settings}
          aria-label="Open settings"
          title="Settings"
          onClick={async () => {
            await api.showMain("settings");
            void api.closeWindow();
          }}
        >
          <SlidersIcon size={22} />
        </button>
      </header>

      {target ? (
        <button
          type="button"
          className={styles.hop}
          style={providerVars(providerById(data.providers, target.provider))}
          onClick={() => void launch(target)}
          autoFocus
        >
          <span className={styles.hopText}>
            <strong>Hop to {target.label}</strong>
            <span>{providerName(target.provider)} · next ready</span>
          </span>
          <ArrowRightIcon size={24} />
        </button>
      ) : (
        <p className={styles.none}>{data.accounts.length ? "Nothing is ready right now." : "No accounts yet."}</p>
      )}

      <div className={styles.lanes}>
        {data.providers.map((p) => {
          const accounts = accountsFor(data.accounts, p.id);
          if (accounts.length === 0) return null;
          return (
            <section key={p.id} className={styles.lane} style={providerVars(p)} aria-label={p.name}>
              <div className={styles.laneHead}>
                <ProviderTile provider={p} size={40} />
                <h2>{p.name}</h2>
                <span className={styles.laneCount}>
                  {readyCount(data.accounts, p.id, now)} of {accounts.length} ready
                </span>
              </div>
              <ul className={styles.stones} style={{ "--cols": Math.min(accounts.length, 4) } as CSSProperties}>
                {accounts.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      className={styles.mini}
                      onClick={() => void launch(a)}
                      aria-label={`Open ${a.label}. ${stoneStatusText(a, now)}.`}
                    >
                      <StoneFace account={a} now={now} size="mini" />
                      <span className={styles.miniLabel}>{a.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <footer className={styles.footer}>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={async () => {
            await api.showMain();
            void api.closeWindow();
          }}
        >
          Open Hopper
        </button>
        <button type="button" className={`btn btn-ghost ${styles.quit}`} onClick={() => void api.quit()}>
          Quit
        </button>
      </footer>
    </div>
  );
}
