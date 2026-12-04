import type { CSSProperties } from "react";
import type { ProviderId } from "../core/model";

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

/** Used when "Re-theme for each provider" is off. */
export const NEUTRAL_THEME: ProviderTheme = {
  a: "#8A80FF",
  b: "#C3BCFF",
  deep: "#5A4DF0",
  ink: "#1A1424",
  muted: "#5C5566",
  soft: "#ECEAFB",
  track: "#D6D2FB",
  displayFont: "'Sora Variable', system-ui, sans-serif",
};

export function themeVars(theme: ProviderTheme): CSSProperties {
  return {
    "--p-a": theme.a,
    "--p-b": theme.b,
    "--p-deep": theme.deep,
    "--p-ink": theme.ink,
    "--p-muted": theme.muted,
    "--p-soft": theme.soft,
    "--p-track": theme.track,
    "--p-gradient": `linear-gradient(135deg, ${theme.a}, ${theme.b})`,
    "--font-display": theme.displayFont,
  } as CSSProperties;
}

export function providerVars(id: ProviderId): CSSProperties {
  return themeVars(PROVIDER_THEMES[id]);
}
