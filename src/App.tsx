import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { BrowserGate } from "./features/browser/BrowserGate";
import { MainWindow } from "./features/main/MainWindow";
import { TraySwitcher } from "./features/tray/TraySwitcher";
import type { Theme } from "./core/model";
import { startSync, useApp } from "./state/store";

export default function App() {
  const data = useApp((s) => s.data);
  const toast = useApp((s) => s.toast);
  const [error, setError] = useState<string | null>(null);
  const kind = api.windowKind();

  useEffect(() => {
    startSync().catch((e) => setError(String(e)));
  }, []);

  useTheme(data?.settings.theme ?? "system");

  if (error) return <BrowserGate error={error} />;
  if (!data) return null;

  return (
    <>
      {kind === "switcher" ? <TraySwitcher data={data} /> : <MainWindow data={data} />}
      {toast && <Toast key={toast.id} text={toast.text} tone={toast.tone} />}
    </>
  );
}

/** Puts light or dark on <html>, following Windows when set to "system". */
function useTheme(theme: Theme) {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
}

/** A popover sits in the top layer, so the toast stays visible above an open dialog. */
function Toast({ text, tone }: { text: string; tone: "info" | "error" }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.showPopover(), []);
  return (
    <div ref={ref} popover="manual" className="toast" role="status" data-tone={tone}>
      {text}
    </div>
  );
}
