import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import type { WalletItem } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { ErrorRetry, Skeleton, SkeletonGroup } from '../../ui';
import { BackIcon } from './WalletPage';
import { coversNote, dateTime, itemNoun, itemSource, longDate, shortDate, staffUrl } from './walletItem';
import './wallet.css';

function PassQr({ code }: { code: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(staffUrl(code), { width: 675, margin: 0, errorCorrectionLevel: 'M', color: { dark: '#151a19', light: '#ffffff' } }).then(
      (url) => !cancelled && setSrc(url),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [code]);
  if (failed) return <p className="wallet-pass__qr-failed">The QR code could not be drawn. Staff can type the code below.</p>;
  return (
    <div className="wallet-pass__qr">
      {src && <img src={src} alt="QR code for staff to scan" width={225} height={225} />}
    </div>
  );
}

/** Second line under the divider: when and for what the item can be used. */
function UsageLine({ item }: { item: WalletItem }) {
  // The offer carries "When to use"; a coupon whose offer cannot be read shows only what it covers.
  const offerId = item.type === 'coupon' ? item.sourceId : '';
  const q = useLiveQuery(() => (offerId ? api.offers.get(offerId) : Promise.resolve(null)), [offerId]);
  if (item.type !== 'coupon') return item.terms[0] ? <p>{item.terms[0]}</p> : null;
  if (q.loading) return <p>&nbsp;</p>;
  const parts = [q.data?.offer.usableNote, coversNote(item.terms)].filter(Boolean);
  return parts.length > 0 ? <p>{parts.join(' · ')}</p> : null;
}

/** Active item: the pass staff scan. */
function ActivePass({ item }: { item: WalletItem }) {
  const navigate = useNavigate();
  return (
    <div className="wallet-page">
      <header className="wallet-header">
        <button type="button" className="wallet-header__back" onClick={() => navigate('/wallet')} aria-label="Back">
          <BackIcon />
        </button>
        <h1 className="wallet-header__title">Show to staff</h1>
      </header>
      <main className="wallet-pass-body">
        <article className="wallet-pass">
          <p className="wallet-pass__source">{itemSource(item)}</p>
          <h2 className="wallet-pass__title">{item.title}</h2>
          <PassQr code={item.code} />
          <p className="wallet-pass__code" aria-label={`Code ${item.code}`}>{item.code}</p>
          <div className="wallet-pass__details">
            <p>Valid until {longDate(item.validUntil)}</p>
            <UsageLine item={item} />
          </div>
        </article>
        <p className="wallet-pass__help">
          Ask staff to scan this code at checkout. Each {itemNoun(item).toLowerCase()} can be used once.
        </p>
        {/* Opens the real staff page for this code; redeeming there still needs the staff PIN. */}
        <a className="wallet-btn wallet-btn--outline wallet-pass__simulate" href={staffUrl(item.code)} target="_blank" rel="noreferrer">
          Simulate staff scan
        </a>
      </main>
    </div>
  );
}

/** Used or expired item: the receipt. */
function PastPass({ item }: { item: WalletItem }) {
  const used = item.status === 'used';
  return (
    <div className="wallet-page">
      <main className={`wallet-done${used ? '' : ' is-expired'}`} aria-live="polite">
        <span className="wallet-done__circle" aria-hidden="true">
          {used ? (
            <svg width="46.0203" height="41.2779" viewBox="0 0 46.0203 41.2779" fill="none">
              <path d="M3.25 23.0103L18.2676 38.0279L42.77 3.25027" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" stroke="white" />
            </svg>
          ) : (
            <svg width="44" height="44" viewBox="0 0 44 44" fill="none">
              <circle cx="22" cy="22" r="18.75" stroke="#56645f" strokeWidth="4.5" />
              <path d="M22 11.5V22L29 26.5" stroke="#56645f" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </span>
        <h1 className="wallet-done__title">{itemNoun(item)} {used ? 'redeemed' : 'expired'}</h1>
        <p className="wallet-done__subtitle">{item.title} · {itemSource(item)}</p>

        <dl className="wallet-receipt">
          <div>
            <dt>{used ? 'Redeemed' : 'Expired'}</dt>
            <dd>{used && item.usedAt ? dateTime(item.usedAt) : shortDate(item.validUntil)}</dd>
          </div>
          <div>
            <dt>Code</dt>
            <dd>{item.code}</dd>
          </div>
          {used && item.bonusPoints > 0 && (
            <div>
              <dt>Points earned</dt>
              <dd className="wallet-receipt__points">+{item.bonusPoints}</dd>
            </div>
          )}
        </dl>

        <Link className="wallet-btn wallet-done__back" to="/wallet" replace>Back to Wallet</Link>
      </main>
    </div>
  );
}

export default function WalletItemPage() {
  const { itemId = '' } = useParams();
  const navigate = useNavigate();
  // Refetches on every live version change, so the pass flips to the receipt when staff redeems it.
  const q = useLiveQuery(() => api.wallet.get(itemId), [itemId]);

  // Expiry changes nothing on the server, so no live update arrives: reload when validUntil passes.
  const validUntil = q.data?.item.status === 'active' ? q.data.item.validUntil : null;
  const reload = q.reload;
  useEffect(() => {
    if (!validUntil) return;
    const wait = new Date(validUntil).getTime() - Date.now() + 1000;
    if (wait > 86_400_000) return; // more than a day away: this screen will not stay open that long
    const timer = setTimeout(reload, Math.max(1000, wait));
    return () => clearTimeout(timer);
  }, [validUntil, reload]);

  if (q.loading || q.error || !q.data) {
    return (
      <div className="wallet-page">
        <header className="wallet-header">
          <button type="button" className="wallet-header__back" onClick={() => navigate('/wallet')} aria-label="Back">
            <BackIcon />
          </button>
        </header>
        <main className="wallet-pass-body">
          {q.loading ? (
            <SkeletonGroup>
              <Skeleton height={560} radius={20} />
            </SkeletonGroup>
          ) : (
            <ErrorRetry error={q.error} onRetry={q.reload} />
          )}
        </main>
      </div>
    );
  }

  const { item } = q.data;
  return item.status === 'active' ? <ActivePass item={item} /> : <PastPass item={item} />;
}
