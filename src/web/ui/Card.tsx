import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface CardProps {
  children: ReactNode;
  /** surface = grey fill (default), outline = white with hairline border, tint = teal tint. */
  tone?: 'surface' | 'outline' | 'tint';
  /** Makes the whole card a link. */
  to?: string;
  /** Makes the whole card a button. */
  onClick?: () => void;
  /** Accessible name when the card is interactive and its content is not a good label. */
  label?: string;
  className?: string;
}

export function Card({ children, tone = 'surface', to, onClick, label, className }: CardProps) {
  const cls = `ui-card ui-card--${tone}${to || onClick ? ' ui-card--action' : ''}${className ? ` ${className}` : ''}`;
  if (to) {
    return (
      <Link className={cls} to={to} aria-label={label}>
        {children}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" className={cls} onClick={onClick} aria-label={label}>
        {children}
      </button>
    );
  }
  return <div className={cls}>{children}</div>;
}
