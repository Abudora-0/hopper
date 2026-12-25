import { useCallback, useEffect, useState } from "react";
import { api, type SpacesInfo } from "../../api";
import { useApp } from "../../state/store";
import styles from "./SettingsDialog.module.css";

const sizeText = (bytes: number) =>
  bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;

/** Where private spaces are stored, and how much room they take. */
export function SpacesCard() {
  const showToast = useApp((s) => s.showToast);
  const [info, setInfo] = useState<SpacesInfo | null>(null);
  const [busy, setBusy] = useState<"cleaning" | "moving" | null>(null);

  const refresh = useCallback(() => api.spacesInfo().then(setInfo, () => setInfo(null)), []);
  useEffect(() => void refresh(), [refresh]);

  const run = async (kind: "cleaning" | "moving", action: () => Promise<string | null>) => {
    setBusy(kind);
    try {
      const done = await action();
      if (done) showToast(done);
    } catch (e) {
      showToast(String(e), "error");
    } finally {
      await refresh();
      setBusy(null);
    }
  };

  const clean = () =>
    run("cleaning", async () => {
      const { freed, open } = await api.cleanSpaces();
      const skipped = open ? ` Skipped ${open} still open in the browser.` : "";
      return `Freed ${sizeText(freed)}.${skipped}`;
    });

  const move = (toDefault: boolean) =>
    run("moving", async () => ((await api.moveSpaces(toDefault)) ? "Your spaces are in their new folder." : null));

  return (
    <section className={styles.card}>
      <h3>Private spaces</h3>
      <p className={styles.cardHint}>
        {info ? `Using ${sizeText(info.bytes)}. ` : ""}Freeing space keeps you signed in. It clears caches and downloads
        the browser can fetch again.
      </p>
      {info && <p className={styles.folder}>{info.folder}</p>}
      {info?.missing && (
        <ul className={styles.errors} role="alert">
          <li>This folder is not there. Connect its drive, or choose another folder.</li>
        </ul>
      )}
      <div className={styles.dataButtons}>
        <button type="button" className={`btn ${styles.accentOutline}`} disabled={busy !== null} onClick={() => void clean()}>
          {busy === "cleaning" ? "Freeing..." : "Free up space"}
        </button>
        <button type="button" className={`btn ${styles.accentOutline}`} disabled={busy !== null} onClick={() => void move(false)}>
          {busy === "moving" ? "Moving..." : "Change folder"}
        </button>
        <button type="button" className={`btn ${styles.accentOutline}`} onClick={() => void api.showSpacesFolder()}>
          Open folder
        </button>
        {info?.custom && (
          <button type="button" className={`btn ${styles.accentOutline}`} disabled={busy !== null} onClick={() => void move(true)}>
            Use default folder
          </button>
        )}
      </div>
    </section>
  );
}
