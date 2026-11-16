import type { ReactNode } from 'react';
import { AppBar, type AppBarProps } from './AppBar';

export interface PageProps extends AppBarProps {
  children: ReactNode;
  /** Sticky bottom area for the primary action(s). */
  footer?: ReactNode;
  /** Remove the 24px side gutter from the body (full-bleed maps, lists with inset dividers). */
  flush?: boolean;
  /** Hide the app bar entirely (Welcome, result screens). */
  noBar?: boolean;
  className?: string;
}

/** Standard screen: app bar + scrolling body + optional sticky footer. */
export function Page({ children, footer, flush, noBar, className, ...bar }: PageProps) {
  return (
    <div className={`ui-page${className ? ` ${className}` : ''}`}>
      {!noBar && <AppBar {...bar} />}
      <main className={`ui-page__body${flush ? ' ui-page__body--flush' : ''}`}>{children}</main>
      {footer && <div className="ui-page__footer">{footer}</div>}
    </div>
  );
}
