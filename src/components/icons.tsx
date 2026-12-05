import type { SVGProps } from "react";
import { LOGO_ARC, LOGO_ARROW, LOGO_DOTS } from "./marks/HopperLogo";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 20, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const CheckIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icon>
);

export const ClockIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx={12} cy={12} r={8.5} />
    <path d="M12 7.5V12l3 2" />
  </Icon>
);

export const ArrowRightIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Icon>
);

export const SlidersIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 8h10M18 8h2M4 16h2M10 16h10" />
    <circle cx={16} cy={8} r={2} />
    <circle cx={8} cy={16} r={2} />
  </Icon>
);

export const CloseIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);

export const PlusIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);

export const MoreIcon = (p: IconProps) => (
  <Icon {...p} fill="currentColor" stroke="none">
    <circle cx={5.5} cy={12} r={2} />
    <circle cx={12} cy={12} r={2} />
    <circle cx={18.5} cy={12} r={2} />
  </Icon>
);

/** Two stops joined by a hop, echoing the logo. */
/** The Hopper mark in one color. */
export const HandoffIcon = (p: IconProps) => (
  <Icon viewBox="0 0 120 120" strokeWidth={10} {...p}>
    <path d={LOGO_ARC} />
    <path d={LOGO_ARROW} />
    {LOGO_DOTS.map((cx) => (
      <circle key={cx} cx={cx} cy={92} r={13} fill="currentColor" stroke="none" />
    ))}
  </Icon>
);

export const CopyIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x={8} y={8} width={12} height={12} rx={2.5} />
    <path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" />
  </Icon>
);
