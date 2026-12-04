import { useState } from "react";
import { newId } from "../../core/data";
import { PROVIDER_IDS, type HopperData, type Route } from "../../core/model";
import { Select } from "../../components/controls";
import { CloseIcon, PlusIcon } from "../../components/icons";
import { ProviderTile } from "../../components/ProviderTile";
import { useApp } from "../../state/store";
import styles from "./SettingsDialog.module.css";

/** Handoff routes: which provider suits which kind of work, and what to tell it. */
export function RoutesCard({ data }: { data: HopperData }) {
  const update = useApp((s) => s.update);

  const setRoutes = (change: (routes: Route[]) => Route[]) => update((d) => ({ ...d, routes: change(d.routes) }));
  const patch = (id: string, values: Partial<Route>) =>
    setRoutes((routes) => routes.map((r) => (r.id === id ? { ...r, ...values } : r)));

  return (
    <section className={styles.card}>
      <h3>Handoff routes</h3>
      <p className={styles.cardHint}>Where each kind of work goes, and the note added at the end of the handoff.</p>
      <ul className={styles.routeList}>
        {data.routes.map((route) => (
          <RouteRow
            key={route.id}
            route={route}
            providerName={(id) => data.providers.find((p) => p.id === id)?.name ?? id}
            onChange={(values) => void patch(route.id, values)}
            onRemove={() => void setRoutes((routes) => routes.filter((r) => r.id !== route.id))}
          />
        ))}
      </ul>
      <button
        type="button"
        className="chip chip-dashed"
        onClick={() =>
          void setRoutes((routes) => [...routes, { id: newId(), label: "New route", provider: "claude", focus: "" }])
        }
      >
        <PlusIcon size={18} /> Add route
      </button>
    </section>
  );
}

function RouteRow({
  route,
  providerName,
  onChange,
  onRemove,
}: {
  route: Route;
  providerName(id: Route["provider"]): string;
  onChange(values: Partial<Route>): void;
  onRemove(): void;
}) {
  // Text is saved on blur; an empty label would not be valid data.
  const [label, setLabel] = useState(route.label);
  const [focus, setFocus] = useState(route.focus);

  return (
    <li className={styles.routeRow}>
      <ProviderTile provider={route.provider} size={44} />
      <div className={styles.routeFields}>
        <div className={styles.routeTop}>
          <input
            className="input"
            aria-label="Route name"
            maxLength={40}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onBlur={() => {
              const trimmed = label.trim();
              if (!trimmed) setLabel(route.label);
              else if (trimmed !== route.label) onChange({ label: trimmed });
            }}
          />
          <Select
            className={styles.routeProvider}
            aria-label={`Provider for ${route.label}`}
            value={route.provider}
            onChange={(e) => onChange({ provider: e.target.value as Route["provider"] })}
          >
            {PROVIDER_IDS.map((id) => (
              <option key={id} value={id}>
                {providerName(id)}
              </option>
            ))}
          </Select>
          <button type="button" className="icon-btn" aria-label={`Remove ${route.label}`} onClick={onRemove}>
            <CloseIcon size={20} />
          </button>
        </div>
        <textarea
          className={`input ${styles.routeFocus}`}
          aria-label={`Note for ${route.label}`}
          placeholder="A closing note for the next assistant, e.g. write complete, working code"
          maxLength={400}
          rows={2}
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
          onBlur={() => focus !== route.focus && onChange({ focus: focus.trim() })}
        />
      </div>
    </li>
  );
}
