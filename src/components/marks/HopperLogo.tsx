import { useId } from "react";

interface Props {
  size?: number;
  /** "color" is the gradient arc; "mono" uses currentColor for contexts without color. */
  variant?: "color" | "mono";
  title?: string;
}

// Shared with HandoffIcon, which draws the same mark in one color.
export const LOGO_ARC = "M24 70 C 24 6, 96 6, 96 62";
export const LOGO_ARROW = "M85 54 L96 66 L107 54";
export const LOGO_DOTS = [24, 60, 96];

export function HopperLogo({ size = 40, variant = "color", title = "Hopper" }: Props) {
  const gradientId = useId();
  const mono = variant === "mono";
  const stroke = mono ? "currentColor" : `url(#${gradientId})`;

  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={title}>
      {!mono && (
        <defs>
          <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="24" y1="0" x2="96" y2="0">
            <stop offset="0" stopColor="#FF7A3D" />
            <stop offset="0.5" stopColor="#2EE59D" />
            <stop offset="1" stopColor="#6EA8FF" />
          </linearGradient>
        </defs>
      )}
      <g fill="none" stroke={stroke} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round">
        <path d={LOGO_ARC} />
        <path d={LOGO_ARROW} />
      </g>
      <circle cx={24} cy={92} r={13} fill={mono ? "currentColor" : "#FF7A3D"} />
      <circle cx={60} cy={92} r={13} fill={mono ? "currentColor" : "#2EE59D"} />
      <circle cx={96} cy={92} r={13} fill={mono ? "currentColor" : "#6EA8FF"} />
    </svg>
  );
}

export function HopperWordmark({ size = 28 }: { size?: number }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: size * 0.3,
        fontFamily: "var(--font-brand)",
        fontWeight: 700,
        fontSize: size,
        letterSpacing: "-0.04em",
      }}
    >
      <HopperLogo size={size * 1.3} title="" />
      Hopper
    </span>
  );
}
