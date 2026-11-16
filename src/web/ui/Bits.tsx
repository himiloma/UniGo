import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export interface StatusPillProps {
  /** success = Active/Open, neutral = Used/Closed, warning = Expires soon, danger = Expired, brand = info. */
  tone?: 'success' | 'neutral' | 'warning' | 'danger' | 'brand';
  children: ReactNode;
}

/** Small non-interactive status label: "Active", "Used", "Open", "Closed". */
export function StatusPill({ tone = 'neutral', children }: StatusPillProps) {
  return <span className={`ui-pill ui-pill--${tone}`}>{children}</span>;
}

export interface KeyValueRowProps {
  label: string;
  value: ReactNode;
  /** Optional element after the value (check badge, link). */
  trailing?: ReactNode;
}

/** Label on top / left, value below: detail lists ("Verified email — s123…"). Wrap rows in <dl className="ui-kv">. */
export function KeyValueRow({ label, value, trailing }: KeyValueRowProps) {
  return (
    <div className="ui-kv__row">
      <div className="ui-kv__text">
        <dt className="ui-kv__label">{label}</dt>
        <dd className="ui-kv__value">{value}</dd>
      </div>
      {trailing && <div className="ui-kv__trailing">{trailing}</div>}
    </div>
  );
}

export interface ResultScreenProps {
  /** success = teal check, error = red alert, neutral = grey info. */
  tone?: 'success' | 'error' | 'neutral';
  icon?: IconName;
  title: string;
  message?: ReactNode;
  /** Details block under the message (points earned, new level, …). */
  children?: ReactNode;
  /** Buttons, stacked at the bottom. Navigate with `replace` so Back cannot re-submit. */
  actions: ReactNode;
}

/** Full-screen outcome of an action: report submitted, reward redeemed, coupon used. */
export function ResultScreen({ tone = 'success', icon, title, message, children, actions }: ResultScreenProps) {
  const fallback: IconName = tone === 'success' ? 'check' : tone === 'error' ? 'alert' : 'info';
  return (
    <div className="ui-page ui-result">
      <main className="ui-page__body ui-result__body">
        <span className={`ui-result__icon ui-result__icon--${tone}`}><Icon name={icon ?? fallback} size={36} /></span>
        <h1 className="ui-result__title">{title}</h1>
        {message && <p className="ui-result__message">{message}</p>}
        {children && <div className="ui-result__details">{children}</div>}
      </main>
      <div className="ui-page__footer">{actions}</div>
    </div>
  );
}
