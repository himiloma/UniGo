import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { OfferView, WalletItem } from '../../../shared/types';
import { ApiError, api, errorMessage } from '../../api';
import { formatDate } from '../../format';
import { useLive, useLiveQuery } from '../../live';
import { Button, ErrorRetry, Icon, LockedState, Page, Sheet, Skeleton, SkeletonGroup, StatusPill, useToast } from '../../ui';
import { PlacePhoto, useBack } from './bits';
import './beyond.css';

/** Offer dates are Hong Kong calendar days ("2026-12-31"). */
const offerDate = (day: string) => formatDate(`${day}T12:00:00+08:00`);

/** "Who can claim: UniGo members…" -> label + text; a term without a label is shown as text only. */
function splitTerm(term: string): { label: string | null; text: string } {
  const at = term.indexOf(': ');
  return at > 0 && at < 40 ? { label: term.slice(0, at), text: term.slice(at + 2) } : { label: null, text: term };
}

function OfferBody({ offer }: { offer: OfferView }) {
  return (
    <>
      <PlacePhoto src={offer.placePhoto} className="beyond-offer__photo" />

      <p className="beyond-offer__kicker">
        HKU members only
        {offer.state === 'in_wallet' && <StatusPill tone="brand">In your Wallet</StatusPill>}
        {offer.state === 'used' && <StatusPill>Used</StatusPill>}
        {offer.state === 'ended' && <StatusPill>Ended</StatusPill>}
      </p>
      <h2 className="beyond-offer__title">{offer.title}</h2>
      <Link className="beyond-offer__place" to={`/beyond/places/${offer.placeId}`}>
        {offer.placeName}
        <Icon name="chevron" size={16} />
      </Link>
      <p className="beyond-offer__description">{offer.description}</p>

      <ul className="beyond-offer__notes">
        <li>
          <Icon name="wallet" size={20} />
          <span>Free for HKU members. The coupon is kept in your Wallet with a QR code.</span>
        </li>
        {offer.bonusPoints > 0 && (
          <li>
            <Icon name="gift" size={20} />
            <span><strong>+{offer.bonusPoints} points</strong> when you use it.</span>
          </li>
        )}
      </ul>

      <section className="beyond-section">
        <h2 className="beyond-section__title">Terms &amp; conditions</h2>
        <dl className="beyond-terms">
          <div>
            <dt>Valid until</dt>
            <dd>{offerDate(offer.validUntil)}</dd>
          </div>
          <div>
            <dt>When to use</dt>
            <dd>{offer.usableNote}</dd>
          </div>
          {offer.terms.map(splitTerm).map((term, i) => (
            <div key={i}>
              {term.label && <dt>{term.label}</dt>}
              <dd>{term.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      {offer.state === 'locked' && (
        <div className="beyond-offer__locked">
          <LockedState message="Student offers are for HKU members. Guests can still browse places and opening hours." />
        </div>
      )}
    </>
  );
}

export default function OfferPage() {
  const { offerId = '' } = useParams();
  const live = useLive();
  const toast = useToast();
  const q = useLiveQuery(() => api.offers.get(offerId), [offerId]);
  const offer = q.data?.offer;
  const back = useBack(offer ? `/beyond/places/${offer.placeId}` : '/beyond');
  const [claiming, setClaiming] = useState(false);
  const [saved, setSaved] = useState<WalletItem | null>(null);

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
    footer = <Button loading={claiming} onClick={claim}>Claim offer · free</Button>;
  } else if (offer?.state === 'in_wallet' && offer.walletItemId) {
    footer = <Button to={`/wallet/${offer.walletItemId}`} icon={<Icon name="wallet" size={20} />}>View in Wallet</Button>;
  } else if (offer?.state === 'used') {
    footer = (
      <>
        <p className="beyond-offer__footnote">You have used this coupon. Each offer can be claimed once.</p>
        {offer.walletItemId && <Button variant="secondary" to={`/wallet/${offer.walletItemId}`}>View in Wallet</Button>}
      </>
    );
  } else if (offer?.state === 'ended') {
    footer = <Button disabled>Offer ended {offerDate(offer.validUntil)}</Button>;
  }

  return (
    <Page title="Student offer" back={back} footer={footer}>
      {q.loading ? (
        <SkeletonGroup label="Loading offer">
          <Skeleton height={180} radius={16} />
          <Skeleton width="40%" height={14} />
          <Skeleton width="80%" height={26} />
          <Skeleton width="50%" height={16} />
          <Skeleton height={60} radius={12} />
        </SkeletonGroup>
      ) : q.error || !offer ? (
        <ErrorRetry error={q.error} onRetry={q.reload} />
      ) : (
        <OfferBody offer={offer} />
      )}

      {saved && (
        <Sheet
          open
          onClose={() => setSaved(null)}
          title="Coupon saved to Wallet"
          footer={
            <>
              <Button to={`/wallet/${saved.id}`} icon={<Icon name="wallet" size={20} />}>View in Wallet</Button>
              <Button variant="secondary" to="/beyond">Keep browsing</Button>
            </>
          }
        >
          <div className="beyond-saved">
            <span className="beyond-saved__icon"><Icon name="check" size={28} /></span>
            <div>
              <p className="beyond-saved__title">{saved.title}</p>
              <p className="beyond-saved__text">
                {saved.placeName ?? saved.subtitle} · valid until {formatDate(saved.validUntil)}
              </p>
            </div>
          </div>
          <p className="beyond-saved__how">
            Show the coupon’s QR code to staff before you pay.
            {saved.bonusPoints > 0 && ` You earn +${saved.bonusPoints} points when they scan it.`}
          </p>
        </Sheet>
      )}
    </Page>
  );
}
