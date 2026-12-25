import { useEffect, useState } from "react";
import { api } from "../../api";
import { clearCooldown, formatDurationText, isReady } from "../../core/cooldown";
import { replaceAccount } from "../../core/data";
import { accountsFor, lastUsed, latestLimitHit, nextReset, pickNext } from "../../core/hop";
import { isBuiltin, providerById } from "../../core/providers";
import type { Account, HopperData, ProviderId } from "../../core/model";
import { useNow } from "../../hooks/useNow";
import { useApp } from "../../state/store";
import { NEUTRAL_THEME, providerVars, themeVars } from "../../theme/providers";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { AccountDialog } from "../accounts/AccountDialog";
import { HandoffDialog } from "../handoff/HandoffDialog";
import { IntroDialog } from "../intro/IntroDialog";
import { LimitHitDialog } from "../limit/LimitHitDialog";
import { ProviderDialog } from "../providers/ProviderDialog";
import { SettingsDialog } from "../settings/SettingsDialog";
import { Dock } from "./Dock";
import { HopPath, type StoneAction } from "./HopPath";
import styles from "./MainWindow.module.css";
import { Rail } from "./Rail";

type Panel =
  | { kind: "settings" }
  | { kind: "handoff" }
  | { kind: "add" }
  | { kind: "provider"; id: string | null }
  | { kind: "edit"; id: string }
  | { kind: "limit"; id: string }
  | { kind: "delete"; id: string }
  | { kind: "intro" }
  | null;

export function MainWindow({ data }: { data: HopperData }) {
  const now = useNow(10_000, data);
  const update = useApp((s) => s.update);
  const open = useApp((s) => s.open);
  // Hide the shortcut hint when pressing it would do nothing.
  const hopShortcutFailed = useApp((s) => s.shortcutErrors.some((e) => e.field === "hop" || e.field === null));
  const [panel, setPanel] = useState<Panel>(
    () => namedPanel(api.initialPanel()) ?? (data.ui.introSeen ? null : { kind: "intro" }),
  );

  useEffect(() => {
    const off = api.onOpenPanel((p) => {
      const next = namedPanel(p);
      if (next) setPanel(next);
    });
    return () => void off.then((fn) => fn());
  }, []);

  const providerId = data.ui.lastProvider;
  const tag = data.ui.tagFilter;
  const provider = providerById(data.providers, providerId);
  const all = accountsFor(data.accounts, providerId);
  const shown = accountsFor(data.accounts, providerId, tag);
  const next = pickNext(data.accounts, { provider: providerId, tag }, now);
  const last = lastUsed(data.accounts, providerId);
  const limitHit = latestLimitHit(data.accounts, providerId, now);
  const readyAll = all.filter((a) => isReady(a, now)).length;
  const nextBack = nextReset(all, now);
  // "Limit hit" applies to the account in use: the most recently used one that is still ready.
  // Falls back to the next-up account when none was opened through Hopper yet.
  const limitTarget =
    [...all]
      .filter((a) => isReady(a, now) && a.lastUsedAt !== null)
      .sort((x, y) => (y.lastUsedAt ?? 0) - (x.lastUsedAt ?? 0))[0] ?? next;

  const theme = data.settings.rethemePerProvider ? providerVars(provider) : themeVars(NEUTRAL_THEME);
  const usedTags = data.settings.tags.filter((t) => all.some((a) => a.tag === t));

  const setUi = (patch: Partial<HopperData["ui"]>) => update((d) => ({ ...d, ui: { ...d.ui, ...patch } }));

  const closeIntro = (next: Panel = null) => {
    setPanel(next);
    if (!data.ui.introSeen) void setUi({ introSeen: true });
  };

  const selectProvider = (id: ProviderId) => {
    if (id !== providerId) void setUi({ lastProvider: id, tagFilter: null });
  };

  const onAction = (account: Account, action: StoneAction) => {
    if (action === "edit") setPanel({ kind: "edit", id: account.id });
    else if (action === "limit") setPanel({ kind: "limit", id: account.id });
    else if (action === "clear") void update((d) => replaceAccount(d, clearCooldown(account)));
    else if (action === "delete") setPanel({ kind: "delete", id: account.id });
    else if (action === "signin") void open(account.id, true);
  };

  let summary: string;
  if (all.length === 0) summary = "No accounts yet";
  else if (readyAll === all.length) summary = `All ${all.length} ready`;
  else {
    summary = `${readyAll} of ${all.length} ready`;
    if (nextBack) summary += ` · next one frees up in ${formatDurationText(nextBack - now)}`;
  }

  const panelAccount = panel && "id" in panel ? data.accounts.find((a) => a.id === panel.id) : undefined;

  return (
    <div className={styles.app} style={theme}>
      <Rail
        providers={data.providers}
        accounts={data.accounts}
        selected={providerId}
        now={now}
        onSelect={selectProvider}
        onAddProvider={() => setPanel({ kind: "provider", id: null })}
        onSettings={() => setPanel({ kind: "settings" })}
        onHandoff={() => setPanel({ kind: "handoff" })}
      />
      <main className={styles.stage}>
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>Hopping on</p>
            <h1 className={styles.title}>{provider.name}</h1>
            <p className={styles.summary}>
              {summary}
              {!isBuiltin(provider.id) && (
                <button
                  type="button"
                  className={styles.editProvider}
                  onClick={() => setPanel({ kind: "provider", id: provider.id })}
                >
                  Edit provider
                </button>
              )}
            </p>
          </div>
          {usedTags.length > 0 && (
            <div className={styles.filters} role="group" aria-label="Filter by purpose">
              {[null, ...usedTags].map((t) => (
                <button
                  key={t ?? "all"}
                  type="button"
                  className="chip"
                  aria-pressed={tag === t}
                  onClick={() => setUi({ tagFilter: t })}
                >
                  {t ?? "All"}
                </button>
              ))}
            </div>
          )}
        </header>

        <section className={styles.path}>
          <HopPath
            accounts={shown}
            now={now}
            nextId={next?.id ?? null}
            lastUsedId={last?.id ?? null}
            providerName={provider.name}
            onOpen={(a) => void open(a.id)}
            onAction={onAction}
            onAdd={() => setPanel({ kind: "add" })}
          />
          {shown.length > 0 && (
            <ul className={styles.legend}>
              <li>
                <span className={styles.legendReady} aria-hidden="true" /> Ready to use
              </li>
              <li>
                <span className={styles.legendRing} aria-hidden="true" /> Resting · ring shows time passed
              </li>
            </ul>
          )}
        </section>

        <Dock
          providerName={provider.name}
          now={now}
          limitHit={limitHit}
          next={next}
          readyOthers={readyAll}
          nextResetAt={nextBack}
          hopShortcut={hopShortcutFailed ? "" : data.settings.shortcuts.hop}
          canLimitHit={!!limitTarget}
          onHop={() => next && void open(next.id)}
          onLimitHit={() => limitTarget && setPanel({ kind: "limit", id: limitTarget.id })}
          onAdd={() => setPanel({ kind: "add" })}
        />
        <p className={styles.privacy}>Logins stay inside your browser. Hopper never sees passwords or cookies.</p>
      </main>

      <SettingsDialog
        open={panel?.kind === "settings"}
        data={data}
        onClose={() => setPanel(null)}
        onShowIntro={() => setPanel({ kind: "intro" })}
      />
      {panel?.kind === "intro" && (
        <IntroDialog data={data} onClose={() => closeIntro()} onAddAccount={() => closeIntro({ kind: "add" })} />
      )}
      <HandoffDialog open={panel?.kind === "handoff"} data={data} onClose={() => setPanel(null)} />
      <ProviderDialog
        open={panel?.kind === "provider"}
        provider={panel?.kind === "provider" ? data.providers.find((p) => p.id === panel.id) : undefined}
        data={data}
        onClose={() => setPanel(null)}
      />
      <AccountDialog
        open={panel?.kind === "add" || (panel?.kind === "edit" && !!panelAccount)}
        account={panel?.kind === "edit" ? panelAccount : undefined}
        data={data}
        defaultProvider={providerId}
        onClose={() => setPanel(null)}
      />
      {panel?.kind === "limit" && panelAccount && (
        <LimitHitDialog account={panelAccount} data={data} onClose={() => setPanel(null)} />
      )}
      <ConfirmDialog
        open={panel?.kind === "delete" && !!panelAccount}
        title={`Delete ${panelAccount?.label ?? "account"}?`}
        body={
          panelAccount?.space
            ? "Hopper forgets this account and deletes its private space, including the login saved there."
            : "Hopper forgets this account. The browser profile and its logins are not touched."
        }
        confirmLabel="Delete account"
        onCancel={() => setPanel(null)}
        onConfirm={() => {
          const id = panelAccount?.id;
          setPanel(null);
          if (id) void update((d) => ({ ...d, accounts: d.accounts.filter((a) => a.id !== id) }));
        }}
      />
    </div>
  );
}

/** Panels other windows can ask for, e.g. from the tray switcher. */
function namedPanel(name: string | null): Panel {
  return name === "settings" || name === "handoff" ? { kind: name } : null;
}
