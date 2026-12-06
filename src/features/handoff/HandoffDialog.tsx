import { useEffect, useId, useState } from "react";
import { api } from "../../api";
import { formatClock } from "../../core/cooldown";
import { buildPack, currentRoute, sourceName, SUMMARY_REQUEST } from "../../core/handoff";
import { accountsFor, nextReset, pickNext } from "../../core/hop";
import { OTHER_SOURCE, type HopperData, type UiState } from "../../core/model";
import { placeText } from "../../core/profiles";
import { providerById } from "../../core/providers";
import { Dialog } from "../../components/controls";
import { CheckIcon, CloseIcon, CopyIcon } from "../../components/icons";
import { HopperLogo } from "../../components/marks/HopperLogo";
import { ProviderTile } from "../../components/ProviderTile";
import { useNow } from "../../hooks/useNow";
import { useApp } from "../../state/store";
import { providerVars } from "../../theme/providers";
import d from "../dialogs.module.css";
import { BriefPanel } from "./BriefPanel";
import styles from "./HandoffDialog.module.css";

type Copied = "request" | "pack" | null;

export function HandoffDialog({ open, data, onClose }: { open: boolean; data: HopperData; onClose(): void }) {
  const titleId = useId();
  const target = providerById(data.providers, currentRoute(data)?.provider ?? data.ui.lastProvider);
  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} style={providerVars(target)}>
      <HandoffBody data={data} titleId={titleId} onClose={onClose} />
    </Dialog>
  );
}

function HandoffBody({ data, titleId, onClose }: { data: HopperData; titleId: string; onClose(): void }) {
  const update = useApp((s) => s.update);
  const showToast = useApp((s) => s.showToast);
  const now = useNow(30_000, data);
  const [summary, setSummary] = useState("");
  const [task, setTask] = useState("");
  const [brief, setBrief] = useState("");
  const [copied, setCopied] = useState<Copied>(null);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(t);
  }, [copied]);

  const source = data.ui.handoffSource;
  const from = sourceName(source, data.providers);
  const route = currentRoute(data);
  const target = providerById(data.providers, route?.provider ?? data.ui.lastProvider);
  const workspace = data.workspaces.find((w) => w.id === data.ui.workspaceId) ?? null;
  const next = pickNext(data.accounts, { provider: target.id }, now);
  const targetAccounts = accountsFor(data.accounts, target.id);
  const backAt = nextReset(targetAccounts, now);

  const pack = buildPack({
    sourceName: from,
    workspaceName: workspace?.name ?? null,
    brief: workspace ? brief : "",
    summary,
    task,
    focus: route?.focus ?? "",
  });

  const setUi = (patch: Partial<UiState>) => update((x) => ({ ...x, ui: { ...x.ui, ...patch } }));

  const copy = async (text: string, what: Copied) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      return true;
    } catch (e) {
      showToast(`Could not copy: ${String(e)}`, "error");
      return false;
    }
  };

  const handOff = async () => {
    if (!next || !(await copy(pack, "pack"))) return;
    try {
      await api.openAccount(next.id);
    } catch (e) {
      showToast(`The handoff is copied, but ${next.label} did not open: ${String(e)}`, "error");
      return;
    }
    showToast(`Handoff copied. Paste it into ${target.name}.`);
    onClose();
  };

  let status: string;
  if (!route) status = "Add a route in Settings to choose where handoffs go.";
  else if (targetAccounts.length === 0) status = `Add a ${target.name} account to hand off there.`;
  else if (!next) {
    status = `No ${target.name} account is ready.`;
    if (backAt) status += ` The next one is back at ${formatClock(backAt, now)}.`;
  } else status = `Opens ${next.label} in ${placeText(next).replace(" · ", ", ")}`;

  return (
    <div className={styles.shell}>
      <header className={d.header}>
        <span className={d.headerIcon} aria-hidden="true">
          <HopperLogo size={50} title="" />
        </span>
        <div>
          <h2 id={titleId} className={d.title}>
            Handoff
          </h2>
          <p className={d.subtitle}>
            {from ?? "Another assistant"} to {target.name}
            {workspace && ` · ${workspace.name}`}
          </p>
        </div>
        <button type="button" className={`icon-btn ${d.close}`} onClick={onClose} aria-label="Close">
          <CloseIcon size={26} />
        </button>
      </header>

      <div className={styles.body}>
        <ol className={styles.steps}>
          <li className={styles.step}>
            <h3 className={styles.stepTitle}>Ask the chat you are leaving for a summary</h3>
            <div className={styles.chips} role="group" aria-label="Assistant you are leaving">
              {[...data.providers.map((p) => p.id), OTHER_SOURCE].map((s) => (
                <button
                  key={s}
                  type="button"
                  className="chip"
                  aria-pressed={s === source}
                  onClick={() => s !== source && void setUi({ handoffSource: s })}
                >
                  {sourceName(s, data.providers) ?? "Other"}
                </button>
              ))}
            </div>
            <div className={styles.copyRow}>
              <button type="button" className="btn btn-outline" onClick={() => void copy(SUMMARY_REQUEST, "request")}>
                {copied === "request" ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
                {copied === "request" ? "Copied" : "Copy summary request"}
              </button>
              <span className={styles.hint}>Paste it into {from ?? "that chat"}, then copy its reply.</span>
            </div>
          </li>

          <li className={styles.step}>
            <h3 className={styles.stepTitle}>
              <label htmlFor={`${titleId}-summary`}>Paste the summary</label>
            </h3>
            <textarea
              id={`${titleId}-summary`}
              className={`input ${styles.textarea}`}
              rows={6}
              placeholder={`The reply from ${from ?? "the other assistant"}`}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </li>

          <li className={styles.step}>
            <h3 className={styles.stepTitle} id={`${titleId}-routes`}>
              Choose where it goes
            </h3>
            {data.routes.length > 0 ? (
              <div className={styles.routes} role="radiogroup" aria-labelledby={`${titleId}-routes`}>
                {data.routes.map((r) => {
                  const selected = r.id === route?.id;
                  const to = providerById(data.providers, r.provider);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={styles.route}
                      onClick={() => !selected && void setUi({ routeId: r.id })}
                    >
                      <ProviderTile provider={to} size={36} />
                      <span className={styles.routeText}>
                        <span className={styles.routeLabel}>{r.label}</span>
                        <span className={styles.routeProvider}>{to.name}</span>
                      </span>
                      {selected && (
                        <span className={styles.routeCheck}>
                          <CheckIcon size={16} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className={styles.hint}>No routes yet. Add one in Settings under Handoff routes.</p>
            )}
          </li>

          <li className={styles.step}>
            <h3 className={styles.stepTitle}>
              <label htmlFor={`${titleId}-task`}>Tell it what to do next</label>
              <span className={styles.optional}>Optional</span>
            </h3>
            <textarea
              id={`${titleId}-task`}
              className={`input ${styles.textarea}`}
              rows={3}
              placeholder="For example: write the tests for the parser we designed"
              value={task}
              onChange={(e) => setTask(e.target.value)}
            />
          </li>
        </ol>

        <div className={styles.side}>
          <BriefPanel data={data} onBrief={setBrief} />
          <details className={styles.preview}>
            <summary>Preview what gets pasted</summary>
            <pre tabIndex={0}>{pack}</pre>
          </details>
        </div>
      </div>

      <footer className={`${d.footer} ${styles.footer}`}>
        <p className={styles.status} data-ready={!!next}>
          {next ? <CheckIcon size={18} /> : null}
          {status}
        </p>
        <button type="button" className="btn btn-outline" onClick={() => void copy(pack, "pack")}>
          {copied === "pack" ? "Copied" : "Copy handoff"}
        </button>
        <button type="button" className="btn btn-primary" disabled={!next} onClick={() => void handOff()}>
          Hand off to {target.name}
        </button>
      </footer>
    </div>
  );
}
