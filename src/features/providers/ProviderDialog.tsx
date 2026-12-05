import { useId, useState } from "react";
import type { HopperData, Provider } from "../../core/model";
import { addProvider, newProvider, providerFormError, removeProvider, updateProvider } from "../../core/providers";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { Dialog } from "../../components/controls";
import { CheckIcon, CloseIcon } from "../../components/icons";
import { ProviderTile } from "../../components/ProviderTile";
import { useApp } from "../../state/store";
import { PROVIDER_COLORS, providerVars } from "../../theme/providers";
import d from "../dialogs.module.css";
import styles from "./ProviderDialog.module.css";

interface Props {
  open: boolean;
  /** A custom provider to edit; absent when adding one. */
  provider?: Provider;
  data: HopperData;
  onClose(): void;
}

export function ProviderDialog(props: Props) {
  const titleId = useId();
  return (
    <Dialog open={props.open} onClose={props.onClose} labelledBy={titleId}>
      <ProviderForm key={props.provider?.id ?? "new"} {...props} titleId={titleId} />
    </Dialog>
  );
}

function ProviderForm({ provider, data, onClose, titleId }: Props & { titleId: string }) {
  const update = useApp((s) => s.update);
  const [name, setName] = useState(provider?.name ?? "");
  const [url, setUrl] = useState(provider?.url ?? "https://");
  const [color, setColor] = useState(
    provider?.color ?? PROVIDER_COLORS[(data.providers.length - 3) % PROVIDER_COLORS.length].value,
  );
  const [tried, setTried] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const fields = { name, url, color };
  const error = providerFormError(fields, data, provider?.id ?? null);
  const accountCount = provider ? data.accounts.filter((a) => a.provider === provider.id).length : 0;
  // Live preview in the chosen color; the id only matters once saved.
  const preview: Provider = { id: provider?.id ?? "new", name: name || "?", url, color, cooldownPresets: [] };

  const save = async () => {
    setTried(true);
    if (error) return;
    await update((x) => (provider ? updateProvider(x, provider.id, fields) : addProvider(x, newProvider(fields, x))));
    onClose();
  };

  const remove = async () => {
    if (!provider) return;
    setConfirmDelete(false);
    await update((x) => removeProvider(x, provider.id));
    onClose();
  };

  return (
    <form
      className={d.shell}
      style={providerVars(preview)}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <header className={d.header}>
        <span className={d.headerIcon}>
          <ProviderTile provider={preview} size={56} />
        </span>
        <div>
          <h2 id={titleId} className={d.title}>
            {provider ? "Edit provider" : "Add provider"}
          </h2>
          <p className={d.subtitle}>Any AI service you sign in to on the web</p>
        </div>
        <button type="button" className={`icon-btn ${d.close}`} onClick={onClose} aria-label="Close">
          <CloseIcon size={26} />
        </button>
      </header>

      <div className={d.body}>
        <label>
          <span className="field-label">Name</span>
          <input
            className="input"
            value={name}
            maxLength={40}
            placeholder="e.g. Perplexity"
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          <span className="field-label">Web address</span>
          <input
            className="input"
            type="url"
            value={url}
            placeholder="https://www.perplexity.ai/"
            spellCheck={false}
            onChange={(e) => setUrl(e.target.value)}
          />
        </label>
        <fieldset className={styles.fieldset}>
          <legend className="field-label">Color</legend>
          <div className={styles.swatches} role="radiogroup" aria-label="Color">
            {PROVIDER_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={c.value === color}
                aria-label={c.name}
                title={c.name}
                className={styles.swatch}
                style={providerVars({ id: "swatch", color: c.value })}
                onClick={() => setColor(c.value)}
              >
                {c.value === color && <CheckIcon size={22} />}
              </button>
            ))}
          </div>
        </fieldset>
        {tried && error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <p className={d.note}>Hopper opens this address in each account's browser profile, like the built-in providers.</p>
      </div>

      <footer className={d.footer}>
        {provider && (
          <button type="button" className={`btn btn-danger ${d.footerStart}`} onClick={() => setConfirmDelete(true)}>
            Delete provider
          </button>
        )}
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary">
          {provider ? "Save changes" : "Add provider"}
        </button>
      </footer>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${provider?.name ?? "provider"}?`}
        body={
          accountCount > 0
            ? `Its ${accountCount === 1 ? "account" : `${accountCount} accounts`} and any handoff routes to it are removed from Hopper too. Browser profiles and their logins are not touched.`
            : "Any handoff routes to it are removed too."
        }
        confirmLabel="Delete provider"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
    </form>
  );
}
