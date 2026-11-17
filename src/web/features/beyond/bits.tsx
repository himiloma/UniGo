// Small pieces shared by the Beyond Campus screens.
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { PlaceSummary, StartingPoint } from '../../../shared/types';
import { Icon } from '../../ui';

/** Photo cropped to its box (object-fit: cover); a tinted tile when there is none or it fails to load. */
export function PlacePhoto({ src, className, eager, alt = '' }: { src: string | null; className: string; eager?: boolean; alt?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className={`${className} beyond-photo beyond-photo--empty`} aria-hidden="true">
        <Icon name="pin" size={28} />
      </span>
    );
  }
  return <img className={`${className} beyond-photo`} src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(true)} />;
}

/** Back handler: the previous screen when there is one (keeps list filters), else the parent route. */
export function useBack(fallback: string): () => void {
  const navigate = useNavigate();
  return () => {
    if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1);
    else navigate(fallback, { replace: true });
  };
}

/** "HKU · Exit B1" for an MTR exit, the plain name for any other starting point. */
export function startLabel(point: StartingPoint): string {
  return point.areaName && point.exit ? `${point.areaName} · Exit ${point.exit}` : point.name;
}

/** Screen frame of the Beyond Campus pages: white column, optional sticky footer. */
export function Screen({ children, footer, footerLine, className }: { children: ReactNode; footer?: ReactNode; footerLine?: boolean; className?: string }) {
  return (
    <div className={`beyond-pg${className ? ` ${className}` : ''}`}>
      {children}
      {footer && <div className={`beyond-pg__footer${footerLine ? ' beyond-pg__footer--line' : ''}`}>{footer}</div>}
    </div>
  );
}

/** 48px back arrow at the top left, with an optional small title beside it. */
export function TopBar({ onBack, backLabel = 'Back', title, titleAs: Title = 'p' }: { onBack: () => void; backLabel?: string; title?: string; titleAs?: 'h1' | 'p' }) {
  return (
    <header className="beyond-pg__top">
      <button type="button" className="beyond-pg__back" onClick={onBack} aria-label={backLabel}>
        <img src="/assets/beyond/back.svg" alt="" width={48} height={48} />
      </button>
      {title && <Title className="beyond-pg__title">{title}</Title>}
    </header>
  );
}

/** List card of Explore and Search. The name link covers the whole card; the offer chip sits above it. */
export function PlaceCard({ place }: { place: PlaceSummary }) {
  const classes = ['beyond-item', place.promoted ? 'beyond-item--promoted' : '', place.offer ? 'beyond-item--offer' : ''].filter(Boolean).join(' ');
  return (
    <li className={classes}>
      <PlacePhoto src={place.photo} className="beyond-item__photo" />
      {place.promoted && <p className="beyond-item__promoted">Promoted</p>}
      <Link className="beyond-item__link" to={`/beyond/places/${place.id}`}>
        <span className="beyond-item__name">{place.name}</span>
      </Link>
      <p className="beyond-item__category">{place.category}</p>
      <p className="beyond-item__price">{place.priceBand.label}</p>
      <p className="beyond-item__walk">{place.walk.label}</p>
      <p className="beyond-item__hours">{place.hoursText}</p>
      {place.offer && (
        <Link className="beyond-item__offer" to={`/offers/${place.offer.id}`} aria-label={`Student offer: ${place.offer.chipLabel}`}>
          {place.offer.chipLabel}
          <img src="/assets/beyond/fwd-green.svg" alt="" />
        </Link>
      )}
    </li>
  );
}
