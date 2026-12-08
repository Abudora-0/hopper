import { useId, useState } from "react";
import { customResetAt, formatClock, presetLabel, presetResetAt, startCooldown } from "../../core/cooldown";
import { replaceAccount } from "../../core/data";
import { isLimitMessage, readResetTime } from "../../../extension/limit.js";
import { pickNext } from "../../core/hop";
import { providerById } from "../../core/providers";
import type { Account, HopperData } from "../../core/model";
import { Dialog } from "../../components/controls";
import { CloseIcon } from "../../components/icons";
import { ProviderMark } from "../../components/marks/ProviderMark";
import { useApp } from "../../state/store";
import { providerVars } from "../../theme/providers";
import d from "../dialogs.module.css";
import styles from "./LimitHitDialog.module.css";

type Choice = { kind: "preset"; index: number } | { kind: "custom" } | { kind: "pasted"; at: number };

export function LimitHitDialog({ account, data, onClose }: { account: Account; data: HopperData; onClose(): void }) {
  const titleId = useId();
  const update = useApp((s) => s.update);
  const open = useApp((s) => s.open);
  const provider = providerById(data.providers, account.provider);
  const presets = provider.cooldownPresets;
  // Captured once so the preset times do not drift while the dialog is open.
  const [now] = useState(() => Date.now());
  const [choice, setChoice] = useState<Choice | null>(presets.length ? { kind: "preset", index: 0 } : null);
  const [custom, setCustom] = useState("");
  const [pasted, setPasted] = useState("");
  const [hop, setHop] = useState(true);

  const resetAt =
    choice?.kind === "preset"
      ? presetResetAt(presets[choice.index], Date.now())
      : choice?.kind === "pasted"
        ? choice.at
        : choice
          ? customResetAt(custom, Date.now())
          : null;

  const readPasted = (text: string) => {
    setPasted(text);
    const at = readResetTime(text, Date.now());
    if (at !== null) setChoice({ kind: "pasted", at });
    else if (choice?.kind === "pasted") setChoice(null);
  };
  let pastedHint: string | null = null;
  if (choice?.kind === "pasted") pastedHint = `Resets ${formatClock(choice.at, Date.now())}`;
  else if (pasted.trim())
    pastedHint = isLimitMessage(pasted) ? "No reset time in this message. Pick one above." : "This does not look like a limit message.";

  const start = async () => {
    if (resetAt === null) return;
    const startedAt = Date.now();
    await update((data) => replaceAccount(data, startCooldown(account, resetAt, startedAt)));
    if (hop) {
      const latest = useApp.getState().data ?? data;
      const next = pickNext(latest.accounts, { provider: account.provider, excludeId: account.id }, startedAt);
      if (next) await open(next.id);
      else useApp.getState().showToast(`No other ${provider.name} account is ready right now.`);
    }
    onClose();
  };

  return (
    <Dialog open onClose={onClose} labelledBy={titleId} style={providerVars(provider)}>
      <div className={d.shell}>
        <header className={d.header}>
          <span className={d.headerIcon} aria-hidden="true">
            <ProviderMark provider={provider} size={40} />
          </span>
          <div>
            <h2 id={titleId} className={d.title}>
              Limit hit
            </h2>
            <p className={d.subtitle}>
              {provider.name} · {account.label}
              {account.tag && ` · ${account.tag}`}
            </p>
          </div>
          <button type="button" className={`icon-btn ${d.close}`} onClick={onClose} aria-label="Close">
            <CloseIcon size={26} />
          </button>
        </header>

        <div className={d.body}>
          <fieldset className={styles.fieldset}>
            <legend className="field-label">When does it reset?</legend>
            <div className={styles.grid} role="radiogroup" aria-label="Reset time">
              {presets.map((preset, i) => {
                const selected = choice?.kind === "preset" && choice.index === i;
                return (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={styles.tile}
                    onClick={() => setChoice({ kind: "preset", index: i })}
                  >
                    <span className={styles.tileTitle}>{presetLabel(preset)}</span>
                    <span className={styles.tileTime}>{formatClock(presetResetAt(preset, now), now)}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <label className={styles.customRow}>
            <span>Or a custom time</span>
            <input
              type="time"
              className={`input ${styles.time}`}
              value={custom}
              onChange={(e) => {
                setCustom(e.target.value);
                setChoice(e.target.value ? { kind: "custom" } : null);
              }}
              onFocus={() => custom && setChoice({ kind: "custom" })}
              aria-describedby={`${titleId}-custom`}
            />
            {choice?.kind === "custom" && resetAt && (
              <span id={`${titleId}-custom`} className={styles.customHint}>
                {formatClock(resetAt, Date.now())}
              </span>
            )}
          </label>

          <label className={styles.pasteRow}>
            <span>Or paste the limit message</span>
            <input
              type="text"
              className="input"
              placeholder="You've hit your limit · resets 3pm"
              value={pasted}
              onChange={(e) => readPasted(e.target.value)}
              aria-describedby={`${titleId}-pasted`}
            />
            {pastedHint && (
              <span id={`${titleId}-pasted`} className={styles.customHint} data-found={choice?.kind === "pasted"}>
                {pastedHint}
              </span>
            )}
          </label>

          <label className={d.checkRow}>
            <input type="checkbox" checked={hop} onChange={(e) => setHop(e.target.checked)} />
            Hop to the next ready {provider.name} account
          </label>

          <p className={d.note}>Saved as an exact time, so the countdown stays right after a restart.</p>
        </div>

        <footer className={d.footer}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={start} disabled={resetAt === null}>
            Start cooldown
          </button>
        </footer>
      </div>
    </Dialog>
  );
}
