import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  /** primary = filled teal (one per screen); secondary = grey fill; ghost = text only; danger = red text on grey. */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  /** md = 52px high full-width (default); sm = 44px high, width of its content. */
  size?: 'md' | 'sm';
  /** Shows a spinner, sets aria-busy and blocks clicks. */
  loading?: boolean;
  /** Render as a router link instead of a <button>. */
  to?: string;
  /** With `to`: replace the history entry (use when leaving result screens). */
  replace?: boolean;
  /** Icon element placed before the label. */
  icon?: ReactNode;
  children: ReactNode;
}

export function Button({
  variant = 'primary', size = 'md', loading = false, disabled, to, replace, icon, children, type = 'button', ...rest
}: ButtonProps) {
  const className = `ui-btn ui-btn--${variant} ui-btn--${size}${loading ? ' is-loading' : ''}`;
  const content = (
    <>
      {loading ? <span className="ui-spinner" aria-hidden="true" /> : icon}
      <span>{children}</span>
    </>
  );
  if (to && !disabled && !loading) {
    return (
      <Link className={className} to={to} replace={replace}>
        {content}
      </Link>
    );
  }
  return (
    <button {...rest} type={type} className={className} disabled={disabled || loading} aria-busy={loading || undefined}>
      {content}
    </button>
  );
}
