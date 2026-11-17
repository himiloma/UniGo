// The look of the "Vote & Rewards" prototype pages (Report & Earn and Rewards): centred header with a
// back chevron, bright green buttons, pill chips and the tick / exclamation result layout. These pages
// follow their own frames, so they do not use the shared <Page>/<Button>.
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { CrowdLevel } from '../../../shared/types';
import './kit.css';

const ASSET = '/assets/report';

/** Occupancy wording used on these pages (the form's selected-level pill, the nearest-building row). */
export const OCCUPANCY: Record<CrowdLevel, string> = {
  1: 'Almost empty',
  2: 'Lightly occupied',
  3: 'Moderately busy',
  4: 'Busy',
  5: 'Very busy',
};

/** "Study Room 3 · Zone F" -> { short: "Study Room 3", zone: "Zone F" } */
export function splitAreaName(name: string): { short: string; zone: string | null } {
  const [short, ...rest] = name.split(' · ');
  return { short: short ?? name, zone: rest.length > 0 ? rest.join(' · ') : null };
}

export interface VotePageProps {
  title: string;
  /** Route the back chevron goes to. */
  back: string;
  backLabel?: string;
  children: ReactNode;
  /** Sticky bottom area for the buttons. */
  footer?: ReactNode;
  className?: string;
}

/** Screen shell: header (back chevron, centred title, hairline), scrolling body, sticky buttons. */
export function VotePage({ title, back, backLabel = 'Back', children, footer, className }: VotePageProps) {
  const navigate = useNavigate();
  return (
    <div className={`report-page${className ? ` ${className}` : ''}`}>
      <header className="report-header">
        <button type="button" className="report-header__back" aria-label={backLabel} onClick={() => navigate(back)}>
          <img src={`${ASSET}/chevron-left.svg`} alt="" width={24} height={24} />
        </button>
        <h1 className="report-header__title">{title}</h1>
      </header>
      <main className="report-page__body">{children}</main>
      {footer && <div className="report-page__footer">{footer}</div>}
    </div>
  );
}

export interface VoteButtonProps {
  children: ReactNode;
  variant?: 'primary' | 'secondary';
  /** Renders a link instead of a button. */
  to?: string;
  replace?: boolean;
  state?: unknown;
  type?: 'button' | 'submit';
  form?: string;
  disabled?: boolean;
  loading?: boolean;
  onClick?: () => void;
}

export function VoteButton({ children, variant = 'primary', to, replace, state, type = 'button', form, disabled, loading, onClick }: VoteButtonProps) {
  const className = `report-btn report-btn--${variant}${loading ? ' is-loading' : ''}`;
  if (to !== undefined) {
    return <Link className={className} to={to} replace={replace} state={state}>{children}</Link>;
  }
  return (
    <button type={type} form={form} className={className} disabled={disabled || loading} aria-busy={loading || undefined} onClick={onClick}>
      {children}
    </button>
  );
}

/** Pill chip that toggles (floor tabs, reward categories). */
export function VoteChip({ children, selected, onClick }: { children: ReactNode; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`report-chip${selected ? ' is-selected' : ''}`} aria-pressed={selected} onClick={onClick}>
      {children}
    </button>
  );
}

/** Slim chevron at the end of a list row. */
export function RowChevron() {
  return <img className="report-rowchevron" src={`${ASSET}/chevron-right.svg`} alt="" width={7} height={14} />;
}

/** Result body: round status icon, heading, one line of copy, then cards. */
export function VoteResult({ tone, title, message, children }: {
  tone: 'success' | 'warning';
  title: string;
  message: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="report-result">
      <span className={`report-result__icon report-result__icon--${tone}`}>
        <img src={`${ASSET}/${tone === 'success' ? 'icon-check' : 'icon-alert'}.svg`} alt="" width={32} height={32} />
      </span>
      <div className="report-result__copy">
        <h2 className="report-result__title">{title}</h2>
        <p className="report-result__message">{message}</p>
      </div>
      {children}
    </div>
  );
}
