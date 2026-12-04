import { OFFLINE, UNPAIRED } from "../../api";
import { HopperLogo, HopperWordmark } from "../../components/marks/HopperLogo";
import { NEUTRAL_THEME, themeVars } from "../../theme/providers";
import styles from "./BrowserGate.module.css";

/** Full-page message when the UI cannot reach its data: not paired, Hopper not running, or a plain error. */
export function BrowserGate({ error }: { error: string }) {
  const [title, body, retry] =
    error === UNPAIRED
      ? [
          "Open Hopper from the desktop app",
          "For your privacy, only browsers you pair can use Hopper. In the Hopper app, open Settings and choose Open in browser under Browser view. If you reset the link, pair again the same way.",
          false,
        ]
      : error === OFFLINE
        ? [
            "Hopper is not running",
            "The browser view works while the Hopper desktop app is running and its browser view is turned on. Start Hopper, then try again.",
            true,
          ]
        : ["Hopper could not load its data", error, true];

  return (
    <main className={styles.page} style={themeVars(NEUTRAL_THEME)}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <HopperLogo size={48} title="" />
          <HopperWordmark size={30} />
        </div>
        <h1>{title}</h1>
        <p>{body}</p>
        {retry && (
          <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
            Try again
          </button>
        )}
      </div>
    </main>
  );
}
