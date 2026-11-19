import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import type { WalletItem } from '../../../shared/types';
import { api } from '../../api';
import { formatDate, formatDateTime } from '../../format';
import { useLiveQuery } from '../../live';
import { Button, ErrorRetry, Icon, Page, Skeleton, SkeletonGroup } from '../../ui';
import { TYPE_LABELS, itemSource, staffUrl } from './walletItem';
import './wallet.css';

function PassQr({ code }: { code: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(staffUrl(code), { width: 480, margin: 0, errorCorrectionLevel: 'M' }).then(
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
      {src && <img src={src} alt="QR code for staff to scan" width={220} height={220} />}
    </div>
  );
}

/** Replaces the QR once the item can no longer be used. */
function PastStatus({ item }: { item: WalletItem }) {
  const used = item.status === 'used';
  return (
    <div className={`wallet-pass__status${used ? ' is-used' : ''}`}>
      <span className="wallet-pass__status-icon"><Icon name={used ? 'check' : 'clock'} size={36} /></span>
      <p className="wallet-pass__status-title">{used ? 'Used' : 'Expired'}</p>
      <p className="wallet-pass__status-when">
        {used && item.usedAt ? `Used ${formatDateTime(item.usedAt)}` : `Expired ${formatDate(item.validUntil)}`}
      </p>
      {used && item.bonusPoints > 0 && (
        <p className="wallet-pass__bonus">+{item.bonusPoints} pts added to your balance</p>
      )}
    </div>
  );
}

export default function WalletItemPage() {
  const { itemId = '' } = useParams();
  // Refetches on every live version change, so the pass flips to Used when staff redeems it.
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

  if (q.loading) {
    return (
      <Page title="Pass" back="/wallet">
        <SkeletonGroup>
          <Skeleton height={440} radius={16} />
          <Skeleton width="70%" />
        </SkeletonGroup>
      </Page>
    );
  }
  if (q.error || !q.data) {
    return (
      <Page title="Pass" back="/wallet">
        <ErrorRetry error={q.error} onRetry={q.reload} />
      </Page>
    );
  }

  const { item } = q.data;
  const active = item.status === 'active';

  return (
    <Page title={active ? 'Show to staff' : 'Pass'} back="/wallet">
      <article className={`wallet-pass${active ? '' : ' is-past'}`} aria-live="polite">
        <p className="wallet-pass__source">{TYPE_LABELS[item.type]} · {itemSource(item)}</p>
        <h2 className="wallet-pass__title">{item.title}</h2>

        {active ? <PassQr code={item.code} /> : <PastStatus item={item} />}

        <p className="wallet-pass__code-label">Code</p>
        <p className="wallet-pass__code">{item.code}</p>

        <div className="wallet-pass__details">
          {active && <p className="wallet-pass__valid">Valid until {formatDate(item.validUntil)}</p>}
          {item.terms.length > 0 && (
            <ul className="wallet-pass__terms">
              {item.terms.map((term) => <li key={term}>{term}</li>)}
            </ul>
          )}
        </div>
      </article>

      {active ? (
        <>
          <p className="wallet-pass__help">
            Show this to staff when you pay. They scan the QR or type the code. It can be used once.
            {item.bonusPoints > 0 && <> You earn <strong>+{item.bonusPoints} pts</strong> when it is used.</>}
          </p>
          <p className="wallet-pass__demo">
            <a href={staffUrl(item.code)} target="_blank" rel="noreferrer">
              Demo: open the staff page <Icon name="external" size={16} />
            </a>
          </p>
        </>
      ) : (
        <div className="wallet-pass__back">
          <Button variant="secondary" to="/wallet">Back to Wallet</Button>
        </div>
      )}
    </Page>
  );
}
