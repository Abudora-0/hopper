export type ProviderId = "claude" | "chatgpt" | "gemini";

export interface ProviderTheme {
  /** Gradient start. */
  a: string;
  /** Gradient end. */
  b: string;
  /** Primary buttons and headings. */
  deep: string;
  ink: string;
  muted: string;
  /** Backgrounds. */
  soft: string;
  /** Unfilled ring color. */
  track: string;
  displayFont: string;
}

export const PROVIDER_THEMES: Record<ProviderId, ProviderTheme> = {
  claude: {
    a: "#FF7A3D",
    b: "#FFC15E",
    deep: "#C73C0F",
    ink: "#2B1208",
    muted: "#6B3A22",
    soft: "#FFE3D1",
    track: "#FFC9A8",
    displayFont: "'Fraunces Variable', Georgia, serif",
  },
  chatgpt: {
    a: "#2EE59D",
    b: "#9BF2CB",
    deep: "#0B7A55",
    ink: "#04281C",
    muted: "#1F5A44",
    soft: "#D5F7E6",
    track: "#A9EFCB",
    displayFont: "'Sora Variable', system-ui, sans-serif",
  },
  gemini: {
    a: "#6EA8FF",
    b: "#B889FF",
    deep: "#3D4FE0",
    ink: "#0F1440",
    muted: "#3A4380",
    soft: "#E0E8FF",
    track: "#C4CEFF",
    displayFont: "'Outfit Variable', system-ui, sans-serif",
  },
};

export const PROVIDER_IDS = Object.keys(PROVIDER_THEMES) as ProviderId[];

/** CSS custom properties for a provider, scoped to whatever element receives them. */
export function providerCssVars(id: ProviderId): Record<string, string> {
  const t = PROVIDER_THEMES[id];
  return {
    "--p-a": t.a,
    "--p-b": t.b,
    "--p-deep": t.deep,
    "--p-ink": t.ink,
    "--p-muted": t.muted,
    "--p-soft": t.soft,
    "--p-track": t.track,
    "--p-gradient": `linear-gradient(135deg, ${t.a}, ${t.b})`,
    "--font-display": t.displayFont,
  };
}
