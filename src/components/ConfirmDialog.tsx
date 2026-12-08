import { useId } from "react";
import { Dialog } from "./controls";

export function ConfirmDialog(p: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm(): void;
  onCancel(): void;
}) {
  const titleId = useId();
  return (
    <Dialog open={p.open} onClose={p.onCancel} labelledBy={titleId}>
      <div style={{ display: "grid", gap: 16, width: 440, padding: 32 }}>
        <h2 id={titleId} style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 30 }}>
          {p.title}
        </h2>
        <p style={{ margin: 0, color: "var(--p-muted)", fontSize: 16 }}>{p.body}</p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 8 }}>
          <button type="button" className="btn btn-ghost" onClick={p.onCancel}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" style={{ background: "var(--danger)" }} onClick={p.onConfirm}>
            {p.confirmLabel}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
