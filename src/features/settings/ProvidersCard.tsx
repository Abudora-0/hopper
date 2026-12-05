import { useState } from "react";
import type { HopperData, Provider } from "../../core/model";
import { isBuiltin } from "../../core/providers";
import { PlusIcon } from "../../components/icons";
import { ProviderTile } from "../../components/ProviderTile";
import { ProviderDialog } from "../providers/ProviderDialog";
import styles from "./SettingsDialog.module.css";

/** Custom providers next to the built-in three: any AI site the user signs in to. */
export function ProvidersCard({ data }: { data: HopperData }) {
  const [editing, setEditing] = useState<Provider | "new" | null>(null);
  const custom = data.providers.filter((p) => !isBuiltin(p.id));

  return (
    <section className={styles.card}>
      <h3>Your providers</h3>
      <p className={styles.cardHint}>Claude, ChatGPT and Gemini are built in. Add any other AI service you use on the web.</p>
      {custom.length > 0 && (
        <ul className={styles.providerList}>
          {custom.map((p) => {
            const count = data.accounts.filter((a) => a.provider === p.id).length;
            return (
              <li key={p.id} className={styles.providerRow}>
                <ProviderTile provider={p} size={44} />
                <span className={styles.providerText}>
                  <span className={styles.providerName}>{p.name}</span>
                  <span className={styles.providerMeta}>
                    {hostOf(p.url)} · {count === 1 ? "1 account" : `${count} accounts`}
                  </span>
                </span>
                <button type="button" className="btn btn-outline" onClick={() => setEditing(p)}>
                  Edit
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="chip chip-dashed" onClick={() => setEditing("new")}>
        <PlusIcon size={18} /> Add provider
      </button>
      <ProviderDialog
        open={editing !== null}
        provider={editing === "new" || editing === null ? undefined : editing}
        data={data}
        onClose={() => setEditing(null)}
      />
    </section>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
