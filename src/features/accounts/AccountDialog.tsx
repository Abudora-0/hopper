import { useEffect, useId, useState } from "react";
import { newId, replaceAccount } from "../../core/data";
import { BROWSER_KINDS, type Account, type BrowserKind, type HopperData, type ProviderId } from "../../core/model";
import { providerById } from "../../core/providers";
import { Dialog, Select } from "../../components/controls";
import { CloseIcon, PlusIcon } from "../../components/icons";
import { ProviderMark } from "../../components/marks/ProviderMark";
import { useApp } from "../../state/store";
import { providerVars } from "../../theme/providers";
import d from "../dialogs.module.css";
import styles from "./AccountDialog.module.css";

interface Props {
  open: boolean;
  /** Present when editing. */
  account?: Account;
  data: HopperData;
  defaultProvider: ProviderId;
  onClose(): void;
}

export function AccountDialog(props: Props) {
  const titleId = useId();
  return (
    <Dialog open={props.open} onClose={props.onClose} labelledBy={titleId}>
      {/* Remount per open so the form starts fresh. */}
      <AccountForm key={props.account?.id ?? "new"} {...props} titleId={titleId} />
    </Dialog>
  );
}

function AccountForm({ account, data, defaultProvider, onClose, titleId }: Props & { titleId: string }) {
  const update = useApp((s) => s.update);
  const browsers = useApp((s) => s.browsers);
  const scanBrowsers = useApp((s) => s.scanBrowsers);
  const browserLabelId = useId();
  const editing = !!account;

  const [provider, setProvider] = useState<ProviderId>(account?.provider ?? defaultProvider);
  const [label, setLabel] = useState(account?.label ?? "");
  const [browser, setBrowser] = useState<BrowserKind>(account?.browser ?? data.settings.defaultBrowser);
  const [tag, setTag] = useState(account?.tag ?? data.settings.tags[0] ?? "");
  const [profileDir, setProfileDir] = useState(account?.profileDir ?? "");
  const [newTag, setNewTag] = useState<string | null>(null);
  const [tags, setTags] = useState(data.settings.tags);

  useEffect(() => {
    void scanBrowsers();
  }, [scanBrowsers]);

  const info = browsers.find((b) => b.kind === browser);
  const profiles = info?.profiles ?? [];
  // Keep the saved profile selectable even if the scan no longer finds it.
  const profileList =
    account && account.browser === browser && !profiles.some((p) => p.dir === account.profileDir)
      ? [...profiles, { dir: account.profileDir, name: account.profileName || "Not found in last scan" }]
      : profiles;

  useEffect(() => {
    if (!profileList.some((p) => p.dir === profileDir)) setProfileDir(profileList[0]?.dir ?? "");
  }, [browser, profileList.length]);

  const duplicate = data.accounts.find(
    (a) => a.id !== account?.id && a.provider === provider && a.browser === browser && a.profileDir === profileDir,
  );
  const providerName = data.providers.find((p) => p.id === provider)?.name ?? provider;
  const canSave = label.trim().length > 0 && profileDir !== "" && info?.supported !== false;

  const commitNewTag = () => {
    const t = newTag?.trim();
    if (t && !tags.includes(t)) setTags([...tags, t]);
    if (t) setTag(t);
    setNewTag(null);
  };

  const save = async () => {
    const profileName = profileList.find((p) => p.dir === profileDir)?.name ?? "";
    const fields = { provider, label: label.trim(), browser, tag, profileDir, profileName };
    await update((data) => {
      const withTags = { ...data, settings: { ...data.settings, tags } };
      if (account) return replaceAccount(withTags, { ...account, ...fields });
      const created: Account = {
        id: newId(),
        ...fields,
        notes: "",
        resetAt: null,
        cooldownStartedAt: null,
        lastUsedAt: null,
        urlOverride: null,
        createdAt: Date.now(),
      };
      return { ...withTags, accounts: [...withTags.accounts, created], ui: { ...withTags.ui, lastProvider: provider } };
    });
    onClose();
  };

  return (
    <form
      className={d.shell}
      style={providerVars(providerById(data.providers, provider))}
      onSubmit={(e) => {
        e.preventDefault();
        if (canSave) void save();
      }}
    >
      <header className={d.header}>
        <div>
          <h2 id={titleId} className={d.title}>
            {editing ? "Edit account" : "Add account"}
          </h2>
          <p className={d.subtitle}>Pick a provider, then the browser profile it lives in</p>
        </div>
        <button type="button" className={`icon-btn ${d.close}`} onClick={onClose} aria-label="Close">
          <CloseIcon size={26} />
        </button>
      </header>

      <div className={d.body}>
        <div className={styles.providers} role="radiogroup" aria-label="Provider">
          {data.providers.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={provider === p.id}
              className={styles.provider}
              style={providerVars(p)}
              onClick={() => setProvider(p.id)}
            >
              <ProviderMark provider={p} size={30} />
              <span className={styles.providerName}>{p.name}</span>
            </button>
          ))}
        </div>

        <div className={styles.twoCol}>
          <label>
            <span className="field-label">Label</span>
            <input
              className="input"
              value={label}
              maxLength={60}
              placeholder="e.g. Coursework"
              onChange={(e) => setLabel(e.target.value)}
              required
              autoFocus
            />
          </label>
          <div>
            <span id={browserLabelId} className="field-label">
              Browser
            </span>
            <Select
              labelledBy={browserLabelId}
              value={browser}
              onChange={setBrowser}
              options={BROWSER_KINDS.map((kind) => {
                const b = browsers.find((x) => x.kind === kind);
                const suffix = !b ? "" : !b.installed ? " (not found)" : !b.supported ? " (coming soon)" : "";
                return { value: kind, label: (b?.name ?? kind) + suffix };
              })}
            />
          </div>
        </div>

        <fieldset className={styles.fieldset}>
          <legend className="field-label">Purpose tag</legend>
          <div className={styles.tags} role="radiogroup" aria-label="Purpose tag">
            {tags.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={tag === t}
                className={`chip ${styles.tagChip}`}
                onClick={() => setTag(tag === t ? "" : t)}
              >
                {t}
              </button>
            ))}
            {newTag === null ? (
              <button type="button" className="chip chip-dashed" onClick={() => setNewTag("")}>
                <PlusIcon size={16} /> New tag
              </button>
            ) : (
              <input
                className={`input ${styles.newTag}`}
                value={newTag}
                maxLength={30}
                placeholder="Tag name"
                aria-label="New tag name"
                autoFocus
                onChange={(e) => setNewTag(e.target.value)}
                onBlur={commitNewTag}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitNewTag();
                  }
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setNewTag(null);
                  }
                }}
              />
            )}
          </div>
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend className={styles.legendRow}>
            <span className="field-label">Browser profile</span>
            {info?.supported !== false && (
              <span className={styles.count}>
                {profiles.length} detected
                <button type="button" className={styles.rescan} onClick={() => void scanBrowsers()}>
                  Rescan
                </button>
              </span>
            )}
          </legend>
          {info?.supported === false ? (
            <p className={styles.empty}>{info.name} support arrives in the next update. Pick a Chromium browser for now.</p>
          ) : profileList.length === 0 ? (
            <p className={styles.empty}>
              No {info?.name ?? "browser"} profiles found. Open {info?.name ?? "the browser"} once, then press Rescan.
            </p>
          ) : (
            <div className={styles.profiles} role="radiogroup" aria-label="Browser profile">
              {profileList.map((p) => (
                <label key={p.dir} className={styles.profile} data-checked={profileDir === p.dir}>
                  <input
                    type="radio"
                    name="profile"
                    value={p.dir}
                    checked={profileDir === p.dir}
                    onChange={() => setProfileDir(p.dir)}
                  />
                  <span className={styles.profileDir}>{p.dir}</span>
                  <span className={styles.profileName}>{p.name}</span>
                </label>
              ))}
            </div>
          )}
          {duplicate && (
            <p className={styles.warn} role="status">
              "{duplicate.label}" already uses this {providerName} profile.
            </p>
          )}
        </fieldset>

        <p className={d.note}>Sign in once inside that profile. Hopper never sees your password.</p>
      </div>

      <footer className={d.footer}>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={!canSave}>
          {editing ? "Save changes" : "Add account"}
        </button>
      </footer>
    </form>
  );
}
