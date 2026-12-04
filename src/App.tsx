import { useEffect, useState } from "react";
import { api } from "./api";
import { MainWindow } from "./features/main/MainWindow";
import { TraySwitcher } from "./features/tray/TraySwitcher";
import { startSync, useApp } from "./state/store";

export default function App() {
  const data = useApp((s) => s.data);
  const toast = useApp((s) => s.toast);
  const [error, setError] = useState<string | null>(null);
  const kind = api.windowKind();

  useEffect(() => {
    startSync().catch((e) => setError(String(e)));
  }, []);

  if (error) return <p style={{ padding: 32 }}>Hopper could not load its data: {error}</p>;
  if (!data) return null;

  return (
    <>
      {kind === "switcher" ? <TraySwitcher data={data} /> : <MainWindow data={data} />}
      {toast && (
        <div className="toast" role="status" data-tone={toast.tone}>
          {toast.text}
        </div>
      )}
    </>
  );
}
