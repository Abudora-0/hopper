import type { ProviderId } from "../core/model";
import { providerVars } from "../theme/providers";
import { ProviderMark } from "./marks/ProviderMark";

/** Gradient square with the provider's mark, always in that provider's own colors. */
export function ProviderTile({ provider, size = 48, radius }: { provider: ProviderId; size?: number; radius?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{
        ...providerVars(provider),
        display: "inline-grid",
        placeItems: "center",
        flex: "none",
        width: size,
        height: size,
        borderRadius: radius ?? size * 0.28,
        background: "var(--p-gradient)",
        color: "var(--p-ink)",
      }}
    >
      <ProviderMark provider={provider} size={Math.round(size * 0.55)} />
    </span>
  );
}
