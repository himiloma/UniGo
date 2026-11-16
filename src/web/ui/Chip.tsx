import type { ReactNode } from 'react';

export interface ChipProps {
  children: ReactNode;
  /** neutral = grey, brand = teal tint (e.g. "Student offer"), warning = yellow tint. */
  tone?: 'neutral' | 'brand' | 'warning';
  /** With onClick: the chip is a toggle button and this is its pressed state. */
  selected?: boolean;
  /** Makes the chip a 44px-high button. Without it the chip is a static label. */
  onClick?: () => void;
  icon?: ReactNode;
}

export function Chip({ children, tone = 'neutral', selected = false, onClick, icon }: ChipProps) {
  const className = `ui-chip ui-chip--${tone}${selected ? ' is-selected' : ''}`;
  if (onClick) {
    return (
      <button type="button" className={`${className} ui-chip--button`} aria-pressed={selected} onClick={onClick}>
        {icon}
        {children}
      </button>
    );
  }
  return (
    <span className={className}>
      {icon}
      {children}
    </span>
  );
}
