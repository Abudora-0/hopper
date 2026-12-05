import { useEffect, useId, useState } from "react";
import { api } from "../../api";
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
  const openAccount = useApp((s) => s.open);
  const browsers = useApp((s) => s.browsers);
  const scanBrowsers = useApp((s) => s.scanBrowsers);
  const browserLabelId = useId();
  const editing = !!account;

  const [provider, setProvider] = useState<ProviderId>(account?.provider ?? defaultProvider);
  const [label, setLabel] = useState(account?.label ?? "");
  const [email, setEmail] = useState(account?.email ?? "");
  // A new, empty browser profile made on save, so this account signs in on its own.
  const [fresh, setFresh] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  // Another account of this provider already signed in to that profile.
  const usedBy = (dir: string) =>
    data.accounts.find((a) => a.id !== account?.id && a.provider === provider && a.browser === browser && a.profileDir === dir);

  useEffect(() => {
    if (editing) {
      if (!profileList.some((p) => p.dir === profileDir)) setProfileDir(profileList[0]?.dir ?? "");
      return;
    }
    // New accounts start on a profile no other account of this provider uses,
    // or on a fresh one when every profile is taken.
    const free = profileList.find((p) => !usedBy(p.dir));
    setProfileDir(free?.dir ?? "");
    setFresh(!free);
  }, [browser, provider, profileList.length]);

  const duplicate = fresh ? undefined : usedBy(profileDir);
  const providerName = data.providers.find((p) => p.id === provider)?.name ?? provider;
  const canSave = label.trim().length > 0 && (fresh || profileDir !== "") && info?.supported !== false && !saving;

  const commitNewTag = () => {
    const t = newTag?.trim();
    if (t && !tags.includes(t)) setTags([...tags, t]);
    if (t) setTag(t);
    setNewTag(null);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    let dir = profileDir;
    let profileName = profileList.find((p) => p.dir === profileDir)?.name ?? "";
    if (fresh) {
      try {
        ({ dir, name: profileName } = await api.newProfile(browser));
      } catch (e) {
        setError(String(e));
        setSaving(false);
        return;
      }
    }
    const id = account?.id ?? newId();
    const fields = { provider, label: label.trim(), email: email.trim(), browser, tag, profileDir: dir, profileName };
    await update((data) => {
      const withTags = { ...data, settings: { ...data.settings, tags } };
      if (account) return replaceAccount(withTags, { ...account, ...fields });
      const created: Account = {
        id,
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
    // Opens the sign-in page in the empty profile, ready for this account's login.
    if (fresh) await openAccount(id);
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
          <p className={d.subtitle}>Each account lives in its own browser profile</p>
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

        <label>
          <span className="field-label">Email (optional)</span>
          <input
            className="input"
            inputMode="email"
            autoComplete="off"
            spellCheck={false}
            value={email}
            maxLength={120}
            placeholder="The login for this account, e.g. study@gmail.com"
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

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
          ) : (
            <div className={styles.profiles} role="radiogroup" aria-label="Browser profile">
              {!editing && (
                <label className={styles.profile} data-checked={fresh}>
                  <input type="radio" name="profile" checked={fresh} onChange={() => setFresh(true)} />
                  <span className={styles.profileText}>
                    <span className={styles.profileDir}>
                      <PlusIcon size={16} /> New profile for this account
                    </span>
                    <span className={styles.profileHint}>
                      Hopper makes an empty {info?.name ?? "browser"} profile and opens {providerName} in it. Sign in
                      there once{email.trim() ? ` with ${email.trim()}` : ""}.
                    </span>
                  </span>
                </label>
              )}
              {profileList.map((p) => {
                const other = usedBy(p.dir);
                return (
                  <label key={p.dir} className={styles.profile} data-checked={!fresh && profileDir === p.dir}>
                    <input
                      type="radio"
                      name="profile"
                      value={p.dir}
                      checked={!fresh && profileDir === p.dir}
                      onChange={() => {
                        setFresh(false);
                        setProfileDir(p.dir);
                      }}
                    />
                    <span className={styles.profileText}>
                      <span className={styles.profileDir}>{p.name}</span>
                      {other && (
                        <span className={styles.profileHint}>
                          Used by {other.label}
                          {other.email && ` (${other.email})`}
                        </span>
                      )}
                    </span>
                    <span className={styles.profileName}>{p.dir}</span>
                  </label>
                );
              })}
            </div>
          )}
          {duplicate && (
            <p className={styles.warn} role="status">
              "{duplicate.label}" already signs in to {providerName} in this profile, so both would open the same
              login. Pick another profile or a new one.
            </p>
          )}
        </fieldset>

        {error && (
          <p className={styles.warn} role="alert">
            {error}
          </p>
        )}
        <p className={d.note}>You sign in yourself. Hopper never sees your password or cookies.</p>
      </div>

      <footer className={d.footer}>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={!canSave}>
          {saving ? "Setting up..." : editing ? "Save changes" : fresh ? "Add and sign in" : "Add account"}
        </button>
      </footer>
    </form>
  );
}
