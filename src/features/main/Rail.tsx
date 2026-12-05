import { readyCount } from "../../core/hop";
import type { Account, Provider, ProviderId } from "../../core/model";
import { HopperLogo } from "../../components/marks/HopperLogo";
import { ProviderMark } from "../../components/marks/ProviderMark";
import { HandoffIcon, PlusIcon, SlidersIcon } from "../../components/icons";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { providerVars } from "../../theme/providers";
import styles from "./Rail.module.css";

interface Props {
  providers: Provider[];
  accounts: Account[];
  selected: ProviderId;
  now: number;
  onSelect(id: ProviderId): void;
  onAddProvider(): void;
  onSettings(): void;
  onHandoff(): void;
}

export function Rail({ providers, accounts, selected, now, onSelect, onAddProvider, onSettings, onHandoff }: Props) {
  // The big tiles fit three providers in a tall window; otherwise they shrink and scroll.
  const short = useMediaQuery("(max-height: 780px)");
  const compact = providers.length > 3 || short;
  const markSize = (isSelected: boolean) => (compact ? (isSelected ? 34 : 30) : isSelected ? 44 : 38);

  return (
    <nav className={styles.rail} data-compact={compact} aria-label="Providers">
      <span className={styles.logo}>
        <HopperLogo size={compact ? 34 : 40} />
      </span>
      <ul className={styles.list}>
        {providers.map((p) => {
          const total = accounts.filter((a) => a.provider === p.id).length;
          const ready = readyCount(accounts, p.id, now);
          const isSelected = p.id === selected;
          return (
            <li key={p.id}>
              <button
                type="button"
                className={`${styles.tile} ${isSelected ? styles.selected : ""}`}
                style={providerVars(p)}
                aria-pressed={isSelected}
                aria-label={`${p.name}, ${ready} of ${total} ready`}
                onClick={() => onSelect(p.id)}
              >
                <span className={styles.square}>
                  <ProviderMark provider={p} size={markSize(isSelected)} />
                  {total > 0 && (
                    <span className={styles.badge} aria-hidden="true">
                      {ready}
                    </span>
                  )}
                </span>
                <span className={styles.name}>{p.name}</span>
              </button>
            </li>
          );
        })}
        <li>
          <button type="button" className={styles.add} onClick={onAddProvider}>
            <PlusIcon size={22} />
            <span>Add</span>
          </button>
        </li>
      </ul>
      <div className={styles.actions}>
        <button type="button" className={styles.action} onClick={onHandoff}>
          <HandoffIcon size={26} />
          <span>Handoff</span>
        </button>
        <button type="button" className={styles.action} onClick={onSettings}>
          <SlidersIcon size={26} />
          <span>Settings</span>
        </button>
      </div>
    </nav>
  );
}
