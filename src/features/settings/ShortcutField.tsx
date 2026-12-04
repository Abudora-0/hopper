import { useState, type KeyboardEvent } from "react";

const MODIFIER_CODES = new Set(["ControlLeft", "ControlRight", "AltLeft", "AltRight", "ShiftLeft", "ShiftRight", "MetaLeft", "MetaRight"]);

/** Turns a key event into the accelerator format the Rust side parses, e.g. "Ctrl+Alt+Space". */
function toAccelerator(e: KeyboardEvent): string | null {
  if (MODIFIER_CODES.has(e.code)) return null;
  let key: string | null = null;
  if (e.code === "Space") key = "Space";
  else if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3);
  else if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);
  else if (/^F\d{1,2}$/.test(e.code)) key = e.code;
  else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown", "Insert"].includes(e.code)) key = e.code;
  if (!key) return null;
  const mods = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Super"].filter(Boolean);
  // A bare key or Shift+key would swallow normal typing everywhere.
  if (!e.ctrlKey && !e.altKey && !e.metaKey) return null;
  return [...mods, key].join("+");
}

export function ShortcutField({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) {
  const [recording, setRecording] = useState(false);

  return (
    <div className="shortcut-row">
      <span className="toggle-label">{label}</span>
      <button
        type="button"
        className="shortcut-key"
        data-recording={recording}
        aria-label={`${label}: ${value || "none"}. Press to change.`}
        onClick={() => setRecording(true)}
        onBlur={() => setRecording(false)}
        onKeyDown={(e) => {
          if (!recording) return;
          e.preventDefault();
          e.stopPropagation();
          if (e.key === "Escape") return setRecording(false);
          if (e.key === "Backspace" || e.key === "Delete") {
            onChange("");
            return setRecording(false);
          }
          const accel = toAccelerator(e);
          if (accel) {
            onChange(accel);
            setRecording(false);
          }
        }}
      >
        {recording ? "Press keys…" : value ? value.split("+").join(" + ") : "Not set"}
      </button>
    </div>
  );
}
