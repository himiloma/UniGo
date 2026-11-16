import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './Icon';

export interface ListRowProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Leading element, usually <Icon/>; drawn inside a 44px teal-tint tile unless `plainLeading`. */
  leading?: ReactNode;
  plainLeading?: boolean;
  /** Trailing element (badge, value). A chevron is added automatically for interactive rows. */
  trailing?: ReactNode;
  to?: string;
  onClick?: () => void;
  /** Hairline under the row, inset to the text. Default true. */
  divider?: boolean;
}

/** One row of a list. Wrap rows in <ul> / <li> when they form a list. */
export function ListRow({ title, subtitle, leading, plainLeading, trailing, to, onClick, divider = true }: ListRowProps) {
  const interactive = Boolean(to || onClick);
  const className = `ui-row${divider ? ' ui-row--divider' : ''}${interactive ? ' ui-row--action' : ''}`;
  const content = (
    <>
      {leading && <span className={plainLeading ? 'ui-row__leading' : 'ui-row__leading ui-row__tile'}>{leading}</span>}
      <span className="ui-row__main">
        <span className="ui-row__text">
          <span className="ui-row__title">{title}</span>
          {subtitle && <span className="ui-row__subtitle">{subtitle}</span>}
        </span>
        {trailing && <span className="ui-row__trailing">{trailing}</span>}
        {interactive && <Icon name="chevron" size={20} className="ui-row__chevron" />}
      </span>
    </>
  );
  if (to) return <Link className={className} to={to}>{content}</Link>;
  if (onClick) return <button type="button" className={className} onClick={onClick}>{content}</button>;
  return <div className={className}>{content}</div>;
}
