import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { OfferView, WalletItem } from '../../../shared/types';
import { ApiError, api, errorMessage } from '../../api';
import { useLive, useLiveQuery } from '../../live';
import { ErrorRetry, LockedState, Skeleton, SkeletonGroup, useToast } from '../../ui';
import './offer.css';

/** "31 December 2026" in Hong Kong time. */
const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Asia/Hong_Kong', day: 'numeric', month: 'long', year: 'numeric' });

/** Offer dates are Hong Kong calendar days ("2026-12-31"). */
const offerDate = (day: string) => longDate(`${day}T12:00:00+08:00`);

/** The offer's own photo; an offer without one shows its place's photo. */
const OFFER_PHOTOS: Record<string, string> = {
  'foodstation-lunch': '/assets/offers/foodstation-lunch.jpg',
  'twenty-one-coffee': '/assets/offers/twenty-one-coffee.jpg',
  'tori-mama-side': '/assets/offers/tori-mama-side.jpg',
};

/** "Who can claim: UniGo members…" -> label + text; a term without a label is shown as text only. */
function splitTerm(term: string): { label: string | null; text: string } {
  const at = term.indexOf(': ');
  return at > 0 && at < 40 ? { label: term.slice(0, at), text: term.slice(at + 2) } : { label: null, text: term };
}

/** Rows in the order of the design: Who can claim, Valid until, When to use, then the remaining terms. */
function termRows(offer: OfferView): { label: string | null; text: string }[] {
  const terms = offer.terms.map(splitTerm);
  const who = terms.findIndex((t) => t.label === 'Who can claim');
  return [
    ...(who >= 0 ? [terms[who]!] : []),
    { label: 'Valid until', text: offerDate(offer.validUntil) },
    { label: 'When to use', text: offer.usableNote },
    ...terms.filter((_, i) => i !== who),
  ];
}

function BackIcon() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M21 16L15 22L21 28" strokeWidth="1.8" stroke="currentColor" />
    </svg>
  );
}

function OfferBody({ offer }: { offer: OfferView }) {
  const photo = OFFER_PHOTOS[offer.id] ?? offer.placePhoto;
  return (
    <>
      {photo ? <img className="offer-photo" src={photo} alt="" /> : <div className="offer-photo" />}
      <p className="offer-kicker">HKU exclusive</p>
      <h2 className="offer-title">{offer.title}</h2>
      <p className="offer-place">{offer.placeName}</p>
      <p className="offer-description">{offer.description}</p>

      <hr className="offer-divider" />
      <h2 className="offer-terms-title">Terms &amp; conditions</h2>
      <dl className="offer-terms">
        {termRows(offer).map((term, i) => (
          <div key={i}>
            {term.label && <dt>{term.label}</dt>}
            <dd>{term.text}</dd>
          </div>
        ))}
      </dl>

      {offer.state === 'locked' && (
        <div className="offer-locked">
          <LockedState message="Student offers are for HKU members. Guests can still browse places and opening hours." />
        </div>
      )}
    </>
  );
}

/** Bottom sheet shown right after a claim. Closes on backdrop tap or Escape. */
function SavedSheet({ item, onClose }: { item: WalletItem; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !panel.current) return;
      const items = panel.current.querySelectorAll<HTMLElement>('a[href], button');
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);

  return (
    <div className="offer-sheet">
      <button type="button" className="offer-sheet__backdrop" aria-label="Close" tabIndex={-1} onClick={onClose} />
      <div className="offer-sheet__panel" role="dialog" aria-modal="true" aria-labelledby="offer-saved-title" tabIndex={-1} ref={panel}>
        <span className="offer-sheet__handle" aria-hidden="true" />
        <span className="offer-sheet__check" aria-hidden="true">
          <svg width="31.8602" height="28.577" viewBox="0 0 31.8602 28.577" fill="none">
            <path d="M2.25 15.9302L12.6468 26.327L29.61 2.25019" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" stroke="#007C70" />
          </svg>
        </span>
        <h2 id="offer-saved-title" className="offer-sheet__title">Coupon saved to Wallet</h2>
        <p className="offer-sheet__text">
          {item.title} · {item.placeName ?? item.subtitle}
          <br />
          Valid until {longDate(item.validUntil)}
        </p>
        <div className="offer-sheet__actions">
          <Link className="offer-btn" to={`/wallet/${item.id}`}>View in Wallet</Link>
          <Link className="offer-btn offer-btn--outline" to="/beyond">Keep browsing</Link>
        </div>
      </div>
    </div>
  );
}

export default function OfferPage() {
  const { offerId = '' } = useParams();
  const navigate = useNavigate();
  const live = useLive();
  const toast = useToast();
  const q = useLiveQuery(() => api.offers.get(offerId), [offerId]);
  const offer = q.data?.offer;
  const [claiming, setClaiming] = useState(false);
  const [saved, setSaved] = useState<WalletItem | null>(null);

  const back = () => {
    if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1);
    else navigate(offer ? `/beyond/places/${offer.placeId}` : '/beyond', { replace: true });
  };

  const claim = async () => {
    setClaiming(true);
    try {
      const res = await api.offers.claim(offerId);
      setSaved(res.item);
      live.refresh();
    } catch (err) {
      // Claimed in another tab, or the offer ended meanwhile: show the real state.
      if (!(err instanceof ApiError && err.code === 'ALREADY_CLAIMED')) toast(errorMessage(err), 'error');
    } finally {
      q.reload();
      setClaiming(false);
    }
  };

  let footer: React.ReactNode = null;
  if (offer?.state === 'available') {
    footer = (
      <button type="button" className="offer-btn" disabled={claiming} aria-busy={claiming || undefined} onClick={claim}>
        Claim offer
      </button>
    );
  } else if ((offer?.state === 'in_wallet' || offer?.state === 'used') && offer.walletItemId) {
    footer = (
      <>
        {offer.state === 'used' && <p className="offer-footer__note">You have used this coupon. Each offer can be claimed once.</p>}
        <Link className="offer-btn" to={`/wallet/${offer.walletItemId}`}>View claimed offer</Link>
      </>
    );
  } else if (offer?.state === 'ended') {
    footer = <button type="button" className="offer-btn" disabled>Offer ended {offerDate(offer.validUntil)}</button>;
  }

  return (
    <div className="offer-page">
      <header className="offer-header">
        <button type="button" className="offer-header__back" onClick={back} aria-label="Back">
          <BackIcon />
        </button>
        <h1 className="offer-header__title">Offer details</h1>
      </header>

      <main className="offer-body">
        {q.loading ? (
          <SkeletonGroup label="Loading offer">
            <Skeleton height={178} radius={12} />
            <Skeleton width="40%" height={14} />
            <Skeleton width="80%" height={28} />
            <Skeleton width="50%" height={16} />
            <Skeleton height={60} radius={12} />
          </SkeletonGroup>
        ) : q.error || !offer ? (
          <ErrorRetry error={q.error} onRetry={q.reload} />
        ) : (
          <OfferBody offer={offer} />
        )}
      </main>

      {footer && <div className="offer-footer">{footer}</div>}
      {saved && <SavedSheet item={saved} onClose={() => setSaved(null)} />}
    </div>
  );
}
