import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { StaffItem } from '../../../shared/types';
import { ApiError, api, errorMessage } from '../../api';
import { formatDate, formatTime } from '../../format';
import { Button, CodeInput, Icon, TextField } from '../../ui';
import './staff.css';

const PIN_KEY = 'unigo.staffPin';
const PIN_LENGTH = 4;

// The PIN is remembered for this browser tab only. Storage can be blocked (private mode): then it lasts until reload.
function readPin(): string | null {
  try {
    return sessionStorage.getItem(PIN_KEY);
  } catch {
    return null;
  }
}
function storePin(pin: string | null): void {
  try {
    if (pin) sessionStorage.setItem(PIN_KEY, pin);
    else sessionStorage.removeItem(PIN_KEY);
  } catch {
    /* not remembered */
  }
}

function PinStep({ notice, onUnlock }: { notice: string | null; onUnlock: (pin: string) => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(notice);
  const [checking, setChecking] = useState(false);

  const check = async (value: string) => {
    if (value.length < PIN_LENGTH || checking) return;
    setChecking(true);
    setError(null);
    try {
      await api.staff.checkPin(value);
      onUnlock(value);
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'INVALID_PIN' ? 'That PIN is not right. Try again.' : errorMessage(err));
      setPin('');
      setChecking(false);
    }
  };

  return (
    <form
      className="staff-step"
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void check(pin);
      }}
    >
      <h2 className="staff-step__title">Enter your staff PIN</h2>
      <p className="staff-step__lead">Staff use this page to mark a student’s coupon or voucher as used.</p>
      <div className="staff-pin">
        <CodeInput
          label="Staff PIN"
          length={PIN_LENGTH}
          value={pin}
          onChange={(value) => {
            setPin(value);
            setError(null);
          }}
          onComplete={check}
          error={error}
          autoFocus
          disabled={checking}
        />
      </div>
      <Button type="submit" disabled={pin.length < PIN_LENGTH} loading={checking}>Continue</Button>
      <p className="staff-step__hint">
        Running the demo? The PIN is on the <Link to="/demo">Demo tools</Link> page.
      </p>
    </form>
  );
}

/** The item as staff see it, with one banner for its state. */
function ItemCard({ item, justRedeemed }: { item: StaffItem; justRedeemed: boolean }) {
  let banner = null;
  if (item.status === 'used' && justRedeemed) {
    banner = (
      <div className="staff-banner staff-banner--success" role="status">
        <Icon name="check" size={28} />
        <div>
          <p className="staff-banner__title">Redeemed</p>
          <p>Marked as used{item.usedAt && ` at ${formatTime(item.usedAt)}`}. Give the customer their {item.type === 'coupon' ? 'offer' : 'reward'}.</p>
          {item.bonusPoints > 0 && <p>The customer earned +{item.bonusPoints} pts for using it.</p>}
        </div>
      </div>
    );
  } else if (item.status === 'used') {
    banner = (
      <div className="staff-banner staff-banner--warning" role="alert">
        <Icon name="alert" size={28} />
        <div>
          <p className="staff-banner__title">Already used at {item.usedAt ? formatTime(item.usedAt) : 'an earlier time'}</p>
          <p>{item.usedAt && `On ${formatDate(item.usedAt)}. `}Do not accept this code again.</p>
        </div>
      </div>
    );
  } else if (item.status === 'expired') {
    banner = (
      <div className="staff-banner staff-banner--danger" role="alert">
        <Icon name="clock" size={28} />
        <div>
          <p className="staff-banner__title">Expired on {formatDate(item.validUntil)}</p>
          <p>This code can no longer be redeemed.</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {banner}
      <article className="staff-item">
        <p className="staff-item__tag">{item.type === 'coupon' ? 'Coupon' : 'Voucher'}</p>
        <h2 className="staff-item__title">{item.title}</h2>
        <p className="staff-item__where">{item.placeName ?? item.subtitle}</p>
        <dl className="staff-item__facts">
          <div>
            <dt>Customer</dt>
            <dd>{item.holderName}</dd>
          </div>
          <div>
            <dt>Code</dt>
            <dd className="staff-item__code">{item.code}</dd>
          </div>
          <div>
            <dt>Valid until</dt>
            <dd>{formatDate(item.validUntil)}</dd>
          </div>
        </dl>
      </article>
    </>
  );
}

export default function StaffPage() {
  const [params, setParams] = useSearchParams();
  const [pin, setPin] = useState(readPin);
  const [pinNotice, setPinNotice] = useState<string | null>(null);
  const [code, setCode] = useState(() => params.get('code') ?? '');
  const [item, setItem] = useState<StaffItem | null>(null);
  const [justRedeemed, setJustRedeemed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lock = (notice: string | null = null) => {
    storePin(null);
    setPin(null);
    setPinNotice(notice);
    setItem(null);
    setError(null);
  };

  /** Runs a staff call; a rejected PIN sends the page back to the PIN step. */
  const run = async (call: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await call();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INVALID_PIN') lock('Enter the staff PIN again.');
      else if (err instanceof ApiError && err.code === 'ITEM_EXPIRED' && item) setItem({ ...item, status: 'expired' });
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const lookup = (value: string) =>
    run(async () => {
      setJustRedeemed(false);
      setItem((await api.staff.lookup(pin!, value.trim())).item);
    });

  const redeem = () =>
    run(async () => {
      const res = await api.staff.redeem(pin!, item!.code);
      setJustRedeemed(!res.alreadyUsed);
      setItem(res.item);
    });

  const startOver = () => {
    setItem(null);
    setCode('');
    setError(null);
    setParams({}, { replace: true }); // drop ?code= so a reload does not look the same item up again
  };

  // Arriving from a scanned QR (/staff?code=…): look the item up as soon as the PIN is known.
  useEffect(() => {
    const scanned = params.get('code');
    if (pin && scanned) void lookup(scanned);
  }, [pin]); // only when the PIN becomes known, not on every keystroke

  let body;
  if (!pin) {
    body = (
      <PinStep
        notice={pinNotice}
        onUnlock={(value) => {
          storePin(value);
          setPinNotice(null);
          setPin(value);
        }}
      />
    );
  } else if (!item) {
    body = (
      <form
        className="staff-step"
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (code.trim()) void lookup(code);
        }}
      >
        <h2 className="staff-step__title">Enter the customer’s code</h2>
        <p className="staff-step__lead">Scan the QR on the customer’s phone with your camera, or type the code shown under it.</p>
        <TextField
          label="Coupon or voucher code"
          value={code}
          onChange={(value) => {
            setCode(value.toUpperCase());
            setError(null);
          }}
          placeholder="UNIGO-XXXX-XXXX"
          error={error}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={32}
        />
        <Button type="submit" disabled={!code.trim()} loading={busy} icon={<Icon name="search" size={20} />}>Look up code</Button>
      </form>
    );
  } else {
    body = (
      <div className="staff-step">
        <ItemCard item={item} justRedeemed={justRedeemed} />
        {error && <p className="staff-step__error" role="alert">{error}</p>}
        {item.status === 'active' ? (
          <>
            <Button loading={busy} onClick={redeem}>Confirm redemption</Button>
            <Button variant="secondary" disabled={busy} onClick={startOver}>Cancel</Button>
          </>
        ) : (
          <Button variant={justRedeemed ? 'primary' : 'secondary'} onClick={startOver}>Redeem another code</Button>
        )}
      </div>
    );
  }

  return (
    <div className="staff">
      <header className="staff__header">
        <span className="staff__mark" aria-hidden="true"><Icon name="qr" /></span>
        <div className="staff__brand">
          <h1 className="staff__title">UniGo for staff</h1>
          <p className="staff__subtitle">Redeem student codes</p>
        </div>
        {pin && (
          <button type="button" className="staff__lock" onClick={() => lock()}>
            <Icon name="lock" size={18} /> Lock
          </button>
        )}
      </header>
      <main className="staff__main">{body}</main>
    </div>
  );
}
