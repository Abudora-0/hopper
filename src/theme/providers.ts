import type { CSSProperties } from "react";
import type { BuiltinProviderId, Provider } from "../core/model";
import { isBuiltin } from "../core/providers";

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

const BUILTIN_THEMES: Record<BuiltinProviderId, ProviderTheme> = {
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

/** Swatches offered for custom providers: bright enough to carry dark ink. */
export const PROVIDER_COLORS = [
  { value: "#FF6B6B", name: "Coral" },
  { value: "#FFB020", name: "Amber" },
  { value: "#9BE15D", name: "Lime" },
  { value: "#22C3B5", name: "Teal" },
  { value: "#38BDF8", name: "Sky" },
  { value: "#7C83FF", name: "Indigo" },
  { value: "#B56BFF", name: "Violet" },
  { value: "#FF6FB5", name: "Pink" },
];

export function providerTheme(provider: Pick<Provider, "id" | "color">): ProviderTheme {
  if (isBuiltin(provider.id)) return BUILTIN_THEMES[provider.id as BuiltinProviderId];
  return themeFromColor(provider.color ?? PROVIDER_COLORS[5].value);
}

export function providerVars(provider: Pick<Provider, "id" | "color">): CSSProperties {
  return themeVars(providerTheme(provider));
}

/**
 * Builds a full theme from one color. Lightness is fixed per role, so ink on
 * soft and white on deep keep their contrast whatever the hue.
 */
export function themeFromColor(hex: string): ProviderTheme {
  const { h, s } = hexToHsl(hex);
  const sat = Math.max(s, 45);
  return {
    a: hex,
    b: hsl(h + 25, sat, 78),
    deep: hsl(h, Math.min(sat, 75), 30),
    ink: hsl(h, 55, 11),
    muted: hsl(h, 30, 30),
    soft: hsl(h, 85, 93),
    track: hsl(h, 75, 82),
    displayFont: "'Sora Variable', system-ui, sans-serif",
  };
}

function hsl(h: number, s: number, l: number): string {
  return `hsl(${Math.round(((h % 360) + 360) % 360)} ${Math.round(s)}% ${l}%)`;
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return { h, s: s * 100, l: l * 100 };
}
