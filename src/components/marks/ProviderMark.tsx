import type { ComponentType } from "react";
import type { ProviderId } from "../../theme/providers";

export interface MarkProps {
  size?: number;
}

// Placeholder abstract marks. Swap an entry in MARKS to use an official logo later.

function ClaudeMark({ size = 32 }: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round">
        <path d="M6 22a10 10 0 0 1 20 0" />
        <path d="M10.5 22a5.5 5.5 0 0 1 11 0" />
      </g>
      <circle cx={16} cy={22} r={2} fill="currentColor" />
    </svg>
  );
}

function ChatGptMark({ size = 32 }: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <g fill="currentColor">
        <rect x={5} y={12} width={4} height={8} rx={2} />
        <rect x={11} y={7} width={4} height={18} rx={2} />
        <rect x={17} y={9} width={4} height={14} rx={2} />
        <rect x={23} y={13} width={4} height={6} rx={2} />
      </g>
    </svg>
  );
}

function GeminiMark({ size = 32 }: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth={3}>
        <circle cx={12.5} cy={16} r={7} />
        <circle cx={19.5} cy={16} r={7} />
      </g>
    </svg>
  );
}

const MARKS: Record<ProviderId, ComponentType<MarkProps>> = {
  claude: ClaudeMark,
  chatgpt: ChatGptMark,
  gemini: GeminiMark,
};

export function ProviderMark({ provider, size }: MarkProps & { provider: ProviderId }) {
  const Mark = MARKS[provider];
  return <Mark size={size} />;
}
