import { readyCount } from "../../core/hop";
import { PROVIDER_IDS, type Account, type Provider, type ProviderId } from "../../core/model";
import { HopperLogo } from "../../components/marks/HopperLogo";
import { ProviderMark } from "../../components/marks/ProviderMark";
import { HandoffIcon, SlidersIcon } from "../../components/icons";
import { providerVars } from "../../theme/providers";
import styles from "./Rail.module.css";

interface Props {
  providers: Provider[];
  accounts: Account[];
  selected: ProviderId;
  now: number;
  onSelect(id: ProviderId): void;
  onSettings(): void;
  onHandoff(): void;
}

export function Rail({ providers, accounts, selected, now, onSelect, onSettings, onHandoff }: Props) {
  return (
    <nav className={styles.rail} aria-label="Providers">
      <span className={styles.logo}>
        <HopperLogo size={40} variant="mono" />
      </span>
      <ul className={styles.list}>
        {PROVIDER_IDS.map((id) => {
          const name = providers.find((p) => p.id === id)?.name ?? id;
          const total = accounts.filter((a) => a.provider === id).length;
          const ready = readyCount(accounts, id, now);
          const isSelected = id === selected;
          return (
            <li key={id}>
              <button
                type="button"
                className={`${styles.tile} ${isSelected ? styles.selected : ""}`}
                style={providerVars(id)}
                aria-pressed={isSelected}
                aria-label={`${name}, ${ready} of ${total} ready`}
                onClick={() => onSelect(id)}
              >
                <span className={styles.square}>
                  <ProviderMark provider={id} size={isSelected ? 44 : 38} />
                  {total > 0 && (
                    <span className={styles.badge} aria-hidden="true">
                      {ready}
                    </span>
                  )}
                </span>
                <span className={styles.name}>{name}</span>
              </button>
            </li>
          );
        })}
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
