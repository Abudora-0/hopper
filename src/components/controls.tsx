import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CheckIcon } from "./icons";

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="toggle-row">
      <span className="toggle-text">
        <span className="toggle-label">{label}</span>
        {hint && <span className="toggle-hint">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className="toggle"
        onClick={() => onChange(!checked)}
      >
        <span className="toggle-knob" />
        <span className="visually-hidden">{checked ? "On" : "Off"}</span>
      </button>
    </label>
  );
}

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

/**
 * A listbox in place of <select>, whose open list cannot be themed. Name it
 * with `label` (read by screen readers only) or `labelledBy` (a visible label's id).
 */
export function Select<T extends string>({
  value,
  options,
  onChange,
  className = "",
  label,
  labelledBy,
}: {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  className?: string;
  label?: string;
  labelledBy?: string;
}) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [place, setPlace] = useState<CSSProperties | null>(null);
  const [active, setActive] = useState(0);
  const selected = Math.max(0, options.findIndex((o) => o.value === value));
  const nameIds = `${labelledBy ?? `${id}-label`} ${id}-button`;

  const open = () => {
    const r = buttonRef.current!.getBoundingClientRect();
    const height = Math.min(options.length * 48 + 12, 300);
    const up = r.bottom + height + 8 > window.innerHeight && r.top > height + 8;
    setActive(selected);
    setPlace({
      left: r.left,
      minWidth: r.width,
      ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
    });
  };
  const close = (refocus: boolean) => {
    setPlace(null);
    if (refocus) buttonRef.current?.focus();
  };
  const choose = (i: number) => {
    if (options[i].value !== value) onChange(options[i].value);
    close(true);
  };

  useEffect(() => {
    if (!place) return;
    listRef.current?.focus();
    const outside = (e: Event) => {
      const t = e.target as Node;
      if (!listRef.current?.contains(t) && !buttonRef.current?.contains(t)) close(false);
    };
    const moved = (e: Event) => {
      if (!listRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("scroll", moved, true);
    window.addEventListener("resize", moved);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("scroll", moved, true);
      window.removeEventListener("resize", moved);
    };
  }, [place]);

  useEffect(() => {
    if (place) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [place, active]);

  const onListKey = (e: React.KeyboardEvent) => {
    const last = options.length - 1;
    switch (e.key) {
      case "ArrowDown":
        setActive((i) => Math.min(i + 1, last));
        break;
      case "ArrowUp":
        setActive((i) => Math.max(i - 1, 0));
        break;
      case "Home":
        setActive(0);
        break;
      case "End":
        setActive(last);
        break;
      case "Enter":
      case " ":
        choose(active);
        break;
      case "Escape":
        close(true);
        break;
      case "Tab":
        close(false);
        return;
      default: {
        if (e.key.length !== 1) return;
        // Type-ahead: keys pressed close together build one search.
        const now = Date.now();
        const t = typed.current;
        t.text = now - t.at < 600 ? t.text + e.key.toLowerCase() : e.key.toLowerCase();
        t.at = now;
        const order = options.map((_, i) => (active + (t.text.length > 1 ? 0 : 1) + i) % options.length);
        const hit = order.find((i) => options[i].label.toLowerCase().startsWith(t.text));
        if (hit !== undefined) setActive(hit);
      }
    }
    // Also keeps Escape from closing the dialog around us.
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <span className={`select ${className}`}>
      {label && (
        <span id={`${id}-label`} className="visually-hidden">
          {label}
        </span>
      )}
      <button
        ref={buttonRef}
        id={`${id}-button`}
        type="button"
        className="select-trigger"
        aria-haspopup="listbox"
        aria-expanded={place !== null}
        aria-controls={place ? `${id}-list` : undefined}
        aria-labelledby={nameIds}
        onClick={() => (place ? close(true) : open())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            open();
          }
        }}
      >
        <span className="select-value">{options[selected]?.label ?? ""}</span>
        <svg className="select-arrow" width={16} height={16} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {place && (
        <ul
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          tabIndex={-1}
          className="select-list"
          style={place}
          aria-labelledby={labelledBy ?? `${id}-label`}
          aria-activedescendant={`${id}-option-${active}`}
          onKeyDown={onListKey}
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-option-${i}`}
              role="option"
              aria-selected={i === selected}
              data-active={i === active}
              className="select-option"
              onPointerMove={() => setActive(i)}
              onClick={() => choose(i)}
            >
              {o.label}
              {i === selected && <CheckIcon size={18} strokeWidth={3} />}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

/**
 * Native <dialog> for focus trapping, Escape and the top layer.
 * Closing through Escape or the backdrop calls onClose.
 */
export function Dialog({
  open,
  onClose,
  className = "",
  style,
  labelledBy,
  children,
}: {
  open: boolean;
  onClose: () => void;
  className?: string;
  style?: React.CSSProperties;
  labelledBy: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      style={style}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open && children}
    </dialog>
  );
}
