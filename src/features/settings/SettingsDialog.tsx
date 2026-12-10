import { useEffect, useId, useRef, useState } from "react";
import { api, type BrowserViewStatus, type ShortcutError } from "../../api";
import { presetResetAt, presetShortLabel } from "../../core/cooldown";
import { exportAccounts, importAccounts } from "../../core/data";
import { SITE_URL, SUPPORT_URL } from "../../core/links";
import { BROWSER_KINDS, type HopperData, type Preset, type ProviderId, type Settings, type Theme } from "../../core/model";
import { Dialog, Select, Toggle } from "../../components/controls";
import { CloseIcon, PlusIcon } from "../../components/icons";
import { HopperLogo } from "../../components/marks/HopperLogo";
import { ProviderTile } from "../../components/ProviderTile";
import { useApp } from "../../state/store";
import { providerVars } from "../../theme/providers";
import { ProvidersCard } from "./ProvidersCard";
import { RoutesCard } from "./RoutesCard";
import { ShortcutField } from "./ShortcutField";
import styles from "./SettingsDialog.module.css";

const PRESET_CHOICES: Preset[] = [
  ...[1, 2, 3, 4, 5, 6, 8, 12, 24].map((hours) => ({ kind: "hours" as const, hours })),
  { kind: "tomorrow", time: "09:00" },
];

const samePreset = (a: Preset, b: Preset) =>
  a.kind === b.kind && (a.kind === "hours" ? a.hours === (b as typeof a).hours : true);

const isWindows = navigator.userAgent.includes("Windows");

const THEME_CHOICES: { value: Theme; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

interface Props {
  data: HopperData;
  onClose(): void;
  onShowIntro(): void;
}

export function SettingsDialog({ open, ...props }: Props & { open: boolean }) {
  const titleId = useId();
  return (
    <Dialog open={open} onClose={props.onClose} labelledBy={titleId} className={styles.dialog}>
      <SettingsBody {...props} titleId={titleId} />
    </Dialog>
  );
}

function SettingsBody({ data, onClose, onShowIntro, titleId }: Props & { titleId: string }) {
  const update = useApp((s) => s.update);
  const browsers = useApp((s) => s.browsers);
  const scanBrowsers = useApp((s) => s.scanBrowsers);
  const shortcutErrors = useApp((s) => s.shortcutErrors);
  const showToast = useApp((s) => s.showToast);
  const browserLabelId = useId();
  const themeLabelId = useId();
  const [adding, setAdding] = useState<ProviderId | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const s = data.settings;
  const shortcutError = (field: ShortcutError["field"]) => shortcutErrors.find((e) => e.field === field)?.message;
  const generalShortcutErrors = shortcutErrors.filter((e) => e.field === null);

  useEffect(() => {
    void scanBrowsers();
  }, [scanBrowsers]);

  const setSettings = (patch: Partial<Settings>) => update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));

  const setPresets = (id: ProviderId, change: (presets: Preset[]) => Preset[]) =>
    update((d) => ({
      ...d,
      providers: d.providers.map((p) => (p.id === id ? { ...p, cooldownPresets: change(p.cooldownPresets) } : p)),
    }));

  const exportFile = () => {
    const blob = new Blob([exportAccounts(data, Date.now())], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hopper-accounts-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importFile = async (file: File) => {
    try {
      const text = await file.text();
      let summary = "";
      await update((d) => {
        const result = importAccounts(d, text);
        summary = `Imported ${result.added} new and updated ${result.updated} accounts.`;
        if (result.skipped) summary += ` Skipped ${result.skipped} for providers this Hopper does not have.`;
        return result.data;
      });
      showToast(summary);
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const found = browsers.filter((b) => b.installed).map((b) => b.name);
  const usedTags = new Set(data.accounts.map((a) => a.tag));

  return (
    <div className={styles.body}>
      <header className={styles.header}>
        <HopperLogo size={44} title="" />
        <h2 id={titleId}>Settings</h2>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close settings">
          <CloseIcon size={24} />
        </button>
      </header>

      <div className={styles.columns}>
        <div className={styles.column}>
          <section className={styles.card}>
            <h3>Cooldown presets</h3>
            <p className={styles.cardHint}>The quick choices shown in the Limit hit dialog</p>
            {data.providers.map((p) => (
              <div key={p.id} className={styles.presetRow} style={providerVars(p)}>
                <ProviderTile provider={p} size={40} />
                <span className={styles.presetName}>{p.name}</span>
                <ul className={styles.presetChips} aria-label={`${p.name} presets`}>
                  {p.cooldownPresets.map((preset, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        className={styles.presetChip}
                        aria-label={`Remove ${presetShortLabel(preset)} from ${p.name}`}
                        title="Remove"
                        onClick={() => setPresets(p.id, (list) => list.filter((_, j) => j !== i))}
                      >
                        {presetShortLabel(preset)}
                        <CloseIcon size={14} className={styles.chipX} />
                      </button>
                    </li>
                  ))}
                  <li className={styles.addWrap}>
                    <button
                      type="button"
                      className={styles.addPreset}
                      aria-label={`Add a preset for ${p.name}`}
                      aria-expanded={adding === p.id}
                      onClick={() => setAdding(adding === p.id ? null : p.id)}
                    >
                      <PlusIcon size={18} />
                    </button>
                    {adding === p.id && (
                      <div className={`menu ${styles.presetMenu}`} role="menu">
                        {PRESET_CHOICES.filter((c) => !p.cooldownPresets.some((x) => samePreset(x, c))).map((choice, i) => (
                          <button
                            key={i}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setAdding(null);
                              void setPresets(p.id, (list) =>
                                [...list, choice].sort((a, b) => presetResetAt(a, 0) - presetResetAt(b, 0)),
                              );
                            }}
                          >
                            {choice.kind === "tomorrow" ? "Tomorrow, 9:00" : presetShortLabel(choice)}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                </ul>
              </div>
            ))}
          </section>

          <section className={styles.card}>
            <h3>Browsers</h3>
            <div className={styles.inlineField}>
              <span id={browserLabelId} className="toggle-label">
                Default browser
              </span>
              <Select
                className={styles.browserSelect}
                labelledBy={browserLabelId}
                value={s.defaultBrowser}
                onChange={(defaultBrowser) => setSettings({ defaultBrowser })}
                options={BROWSER_KINDS.map((kind) => ({
                  value: kind,
                  label: browsers.find((b) => b.kind === kind)?.name ?? kind,
                }))}
              />
            </div>
            <div className={styles.inlineField}>
              <span className={styles.found}>{found.length ? `Found: ${found.join(" · ")}` : "No browsers found yet"}</span>
              <button
                type="button"
                className={`btn ${styles.accentOutline}`}
                onClick={async () => {
                  await scanBrowsers();
                  showToast("Browser profiles rescanned.");
                }}
              >
                Rescan profiles
              </button>
            </div>
          </section>

          <ProvidersCard data={data} />

          <RoutesCard data={data} />

          <section className={styles.card}>
            <h3>Purpose tags</h3>
            <p className={styles.cardHint}>Add new tags from the Add account dialog. Tags in use cannot be removed.</p>
            <ul className={styles.tagList}>
              {s.tags.map((t) => (
                <li key={t}>
                  <button
                    type="button"
                    className={styles.presetChip}
                    disabled={usedTags.has(t)}
                    aria-label={usedTags.has(t) ? `${t}, in use` : `Remove tag ${t}`}
                    onClick={() => setSettings({ tags: s.tags.filter((x) => x !== t) })}
                  >
                    {t}
                    {!usedTags.has(t) && <CloseIcon size={14} className={styles.chipX} />}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className={styles.column}>
          <section className={styles.card}>
            <h3>Notifications</h3>
            <Toggle
              label="Tell me when an account is ready"
              hint="A desktop notification when a cooldown ends"
              checked={s.notifyOnReady}
              onChange={(v) => setSettings({ notifyOnReady: v })}
            />
            <Toggle label="Play a sound" checked={s.playSound} onChange={(v) => setSettings({ playSound: v })} />
          </section>

          <section className={styles.card}>
            <h3>Shortcuts</h3>
            <ShortcutField
              label="Hop to next available"
              value={s.shortcuts.hop}
              error={shortcutError("hop")}
              onChange={(hop) => setSettings({ shortcuts: { ...s.shortcuts, hop } })}
            />
            <ShortcutField
              label="Open the switcher"
              value={s.shortcuts.switcher}
              error={shortcutError("switcher")}
              onChange={(switcher) => setSettings({ shortcuts: { ...s.shortcuts, switcher } })}
            />
            <ShortcutField
              label="Wrap copied reply as context"
              value={s.shortcuts.shuttle}
              error={shortcutError("shuttle")}
              onChange={(shuttle) => setSettings({ shortcuts: { ...s.shortcuts, shuttle } })}
            />
            {generalShortcutErrors.length > 0 && (
              <ul className={styles.errors} role="alert">
                {generalShortcutErrors.map((e) => (
                  <li key={e.message}>{e.message}</li>
                ))}
              </ul>
            )}
            <p className={styles.cardHint}>Shortcuts work everywhere while Hopper runs. Backspace clears one.</p>
          </section>

          <section className={styles.card}>
            <h3>General</h3>
            <Toggle
              label={isWindows ? "Start with Windows" : "Start at login"}
              checked={s.startWithOS}
              onChange={(v) => setSettings({ startWithOS: v })}
            />
            <Toggle
              label="Re-theme for each provider"
              checked={s.rethemePerProvider}
              onChange={(v) => setSettings({ rethemePerProvider: v })}
            />
            <Toggle
              label="Show next reset in tray"
              hint="In the tray icon's tooltip"
              checked={s.showNextResetInTray}
              onChange={(v) => setSettings({ showNextResetInTray: v })}
            />
            <Toggle
              label="Notice limits in private spaces"
              hint="Brave and Edge spaces watch for the limit message and start the cooldown"
              checked={s.autoLimit}
              onChange={(v) => setSettings({ autoLimit: v })}
            />
            <div className={styles.inlineField}>
              <span id={themeLabelId} className="toggle-label">
                Appearance
              </span>
              <Select
                className={styles.browserSelect}
                labelledBy={themeLabelId}
                value={s.theme}
                onChange={(theme) => setSettings({ theme })}
                options={THEME_CHOICES}
              />
            </div>
          </section>

          <BrowserViewCard enabled={s.browserView} setEnabled={(v) => setSettings({ browserView: v })} />

          <section className={styles.card}>
            <h3>Your data</h3>
            <p className={styles.cardHint}>
              Accounts are saved on this computer only. Exports contain labels and profile names, never logins.
            </p>
            <div className={styles.dataButtons}>
              <button type="button" className={`btn ${styles.accentOutline}`} onClick={exportFile}>
                Export accounts
              </button>
              <button type="button" className={`btn ${styles.accentOutline}`} onClick={() => fileRef.current?.click()}>
                Import accounts
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void importFile(file);
                }}
              />
            </div>
          </section>

          <AboutCard settings={s} setSettings={setSettings} onShowIntro={onShowIntro} />
        </div>
      </div>
    </div>
  );
}

function BrowserViewCard({ enabled, setEnabled }: { enabled: boolean; setEnabled(v: boolean): Promise<void> }) {
  const showToast = useApp((s) => s.showToast);
  const [status, setStatus] = useState<BrowserViewStatus | null>(null);
  const inBrowser = api.host === "browser";

  useEffect(() => {
    if (!inBrowser) api.browserViewStatus().then(setStatus, () => setStatus(null));
  }, [enabled, inBrowser]);

  const run = async (action: () => Promise<unknown>, done?: string) => {
    try {
      await action();
      if (done) showToast(done);
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  if (inBrowser) {
    return (
      <section className={styles.card}>
        <h3>Browser view</h3>
        <p className={styles.cardHint}>
          You are using Hopper in a browser. To turn this off or reset the pairing link, use the Hopper desktop app.
        </p>
      </section>
    );
  }

  return (
    <section className={styles.card}>
      <h3>Browser view</h3>
      <Toggle
        label="Use Hopper in a browser tab"
        hint="Served on this computer only, while Hopper runs. Install it from the browser as an app."
        checked={enabled}
        onChange={(v) => void setEnabled(v)}
      />
      {status?.error && (
        <ul className={styles.errors} role="alert">
          <li>{status.error}</li>
        </ul>
      )}
      {enabled && status?.running && (
        <>
          <p className={styles.cardHint}>Open in browser pairs your default browser with Hopper.</p>
          <div className={styles.dataButtons}>
            <button type="button" className={`btn ${styles.accentOutline}`} onClick={() => void run(api.openBrowserView)}>
              Open in browser
            </button>
            <button
              type="button"
              className={`btn ${styles.accentOutline}`}
              onClick={() =>
                void run(
                  () => api.resetBrowserViewLink().then(setStatus),
                  "Link reset. Browsers paired before need to be paired again.",
                )
              }
            >
              Reset link
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function AboutCard({
  settings,
  setSettings,
  onShowIntro,
}: {
  settings: Settings;
  setSettings(patch: Partial<Settings>): Promise<void>;
  onShowIntro(): void;
}) {
  const showToast = useApp((s) => s.showToast);
  const found = useApp((s) => s.newVersion);
  const [busy, setBusy] = useState<"checking" | "installing" | null>(null);
  const desktop = api.host === "desktop";

  const check = async () => {
    setBusy("checking");
    try {
      const info = await api.checkUpdate();
      useApp.setState({ newVersion: info });
      if (!info) showToast(`Hopper ${__APP_VERSION__} is the newest version.`);
    } catch (e) {
      showToast(String(e), "error");
    } finally {
      setBusy(null);
    }
  };

  const install = async () => {
    setBusy("installing");
    try {
      // Hopper closes while the installer runs and opens again afterwards.
      await api.installUpdate();
    } catch (e) {
      showToast(String(e), "error");
      setBusy(null);
    }
  };

  const link = (url: string) => api.openLink(url).catch((e) => showToast(String(e), "error"));

  return (
    <section className={styles.card}>
      <h3>About</h3>
      <div className={styles.about}>
        <HopperLogo size={48} title="" />
        <div>
          <p className={styles.aboutName}>Hopper {__APP_VERSION__}</p>
          <p className={styles.cardHint}>Free, and made as a hobby project.</p>
        </div>
      </div>
      {found && (
        <div className={styles.update} role="status">
          <p className={styles.updateTitle}>Hopper {found.version} is available</p>
          {found.notes && <p className={styles.updateNotes}>{found.notes}</p>}
          <button type="button" className="btn btn-primary" disabled={busy !== null} onClick={() => void install()}>
            {busy === "installing" ? "Installing..." : `Install ${found.version}`}
          </button>
        </div>
      )}
      {desktop && (
        <Toggle
          label="Check for updates"
          hint="When Hopper starts, then every few hours"
          checked={settings.checkForUpdates}
          onChange={(v) => void setSettings({ checkForUpdates: v })}
        />
      )}
      {desktop && settings.checkForUpdates && (
        <Toggle
          label="Install updates automatically"
          hint="Once Hopper's window is closed. Turn off to be asked first."
          checked={settings.autoUpdate}
          onChange={(v) => void setSettings({ autoUpdate: v })}
        />
      )}
      <div className={`${styles.dataButtons} ${styles.aboutButtons}`}>
        {desktop && !found && (
          <button
            type="button"
            className={`btn ${styles.accentOutline}`}
            disabled={busy !== null}
            onClick={() => void check()}
          >
            {busy === "checking" ? "Checking..." : "Check now"}
          </button>
        )}
        <button type="button" className={`btn ${styles.accentOutline}`} onClick={onShowIntro}>
          Show the intro
        </button>
        <button type="button" className={`btn ${styles.accentOutline}`} onClick={() => void link(SITE_URL)}>
          Website
        </button>
        {SUPPORT_URL && (
          <button type="button" className={`btn ${styles.support}`} onClick={() => void link(SUPPORT_URL)}>
            Support Hopper
          </button>
        )}
      </div>
    </section>
  );
}
