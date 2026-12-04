import { useState, type CSSProperties } from "react";
import { HopperLogo, HopperWordmark } from "./components/marks/HopperLogo";
import { ProviderMark } from "./components/marks/ProviderMark";
import { PROVIDER_IDS, providerCssVars, type ProviderId } from "./theme/providers";

const NAMES: Record<ProviderId, string> = { claude: "Claude", chatgpt: "ChatGPT", gemini: "Gemini" };

// Temporary Phase 0 preview of tokens, fonts and marks. Replaced by the main window in Phase 1.
export default function App() {
  const [provider, setProvider] = useState<ProviderId>("claude");

  return (
    <div style={{ ...(providerCssVars(provider) as CSSProperties), display: "flex", height: "100%" }}>
      <nav
        aria-label="Providers"
        style={{ width: 120, background: "var(--rail)", display: "flex", flexDirection: "column", alignItems: "center", gap: 16, padding: "20px 0" }}
      >
        <HopperLogo size={44} />
        {PROVIDER_IDS.map((id) => {
          const selected = id === provider;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selected}
              aria-label={NAMES[id]}
              onClick={() => setProvider(id)}
              style={{
                ...(providerCssVars(id) as CSSProperties),
                width: selected ? 84 : 72,
                height: selected ? 84 : 72,
                borderRadius: 22,
                border: "none",
                background: "var(--p-gradient)",
                color: "var(--p-ink)",
                boxShadow: selected ? "0 0 0 3px #fff" : "none",
                display: "grid",
                placeItems: "center",
                transition: "all 200ms var(--ease)",
              }}
            >
              <ProviderMark provider={id} size={selected ? 38 : 32} />
            </button>
          );
        })}
      </nav>

      <main
        style={{
          flex: 1,
          padding: 48,
          background: "radial-gradient(1200px 600px at 80% -10%, var(--p-soft), transparent 60%), var(--bg)",
        }}
      >
        <HopperWordmark size={22} />
        <p style={{ margin: "40px 0 0", color: "var(--p-muted)", fontWeight: 600 }}>Hopping on</p>
        <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 96, lineHeight: 1, color: "var(--p-deep)", letterSpacing: "-0.03em" }}>
          {NAMES[provider]}
        </h1>
        <div style={{ display: "flex", gap: 12, marginTop: 32 }}>
          {(["a", "b", "deep", "ink", "muted", "soft", "track"] as const).map((k) => (
            <div key={k} style={{ textAlign: "center", fontSize: 12, color: "var(--text-muted)" }}>
              <div style={{ width: 56, height: 56, borderRadius: 16, background: `var(--p-${k})`, border: "1px solid var(--border)" }} />
              {k}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
