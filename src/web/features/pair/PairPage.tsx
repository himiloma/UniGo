// /pair — type the same 6-digit number on two devices; afterwards each mirrors the other
// (present from a phone, show it on a big screen). Public: the big screen is usually signed out.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { PAIR_WAIT_SECONDS } from '../../../shared/constants';
import { errorMessage } from '../../api';
import { usePair } from '../../pair/PairProvider';
import { useSession } from '../../session';
import { Button, CodeInput, Page, useToast } from '../../ui';
import './pair.css';

/** Phone + screen, drawn in the style of ui/Icon (24x24, stroke). */
function DevicesIcon({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.5 16.5H4a1 1 0 01-1-1V6a1 1 0 011-1h13a1 1 0 011 1v2M6.5 19.5h3" />
      <rect x="13" y="10" width="8" height="10.5" rx="1.5" />
      <path d="M16.5 18h1" />
    </svg>
  );
}

function useSecondsLeft(expiresAt: string | null): number {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!expiresAt) return;
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return expiresAt ? Math.max(0, Math.min(PAIR_WAIT_SECONDS, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000))) : 0;
}

export default function PairPage() {
  const { status, code: activeCode, expiresAt, peerOnline, join, leave } = usePair();
  const { user } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const secondsLeft = useSecondsLeft(status === 'waiting' ? expiresAt : null);

  // Paired just now, on this screen: carry on into the app. The other device does the same.
  const previous = useRef(status);
  const cancelled = useRef(false);
  useEffect(() => {
    const was = previous.current;
    previous.current = status;
    if (was !== 'paired' && status === 'paired') {
      toast('Devices paired', 'success');
      navigate(user ? (user.displayName ? '/home' : '/setup') : '/', { replace: true });
    }
    if (was === 'waiting' && status === 'off' && !cancelled.current) {
      setError('That number expired before the other device joined. Enter it again on both devices.');
    }
    cancelled.current = false;
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps -- reacts to the status change only

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (code.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await join(code);
      setCode('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    cancelled.current = true;
    setBusy(true);
    await leave();
    setBusy(false);
  };

  let body;
  if (status === 'paired') {
    body = (
      <>
        <span className="pair__icon"><DevicesIcon /></span>
        <h1 className="pair__title">Devices paired</h1>
        <p className="pair__lead">
          Whatever you do on this device also happens on the other one{activeCode ? <> (paired with number <strong>{activeCode}</strong>)</> : null}.
          {!peerOnline && ' The other device is not responding right now.'}
        </p>
        <div className="pair__actions">
          <Button to={user ? '/home' : '/'}>Continue</Button>
          <Button variant="danger" loading={busy} onClick={stop}>Unpair</Button>
        </div>
      </>
    );
  } else if (status === 'waiting') {
    body = (
      <>
        <span className="pair__icon"><DevicesIcon /></span>
        <h1 className="pair__title">Waiting for the other device…</h1>
        <p className="pair__lead">Open <strong>Pair</strong> on the other device and enter this number there.</p>
        <p className="pair__code" aria-label={`Pairing number ${activeCode}`}>
          {(activeCode ?? '').split('').map((digit, i) => <span key={i}>{digit}</span>)}
        </p>
        <p className="pair__status" role="status">
          <span className="ui-spinner" aria-hidden="true" />
          Expires in {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
        </p>
        <div className="pair__actions">
          <Button variant="secondary" loading={busy} onClick={stop}>Cancel</Button>
        </div>
      </>
    );
  } else {
    body = (
      <>
        <span className="pair__icon"><DevicesIcon /></span>
        <h1 className="pair__title">Pair devices</h1>
        <p className="pair__lead">Enter the same 6-digit number on both devices. After that, what you do on one also happens on the other.</p>
        <form className="pair__form" onSubmit={submit} noValidate>
          <CodeInput value={code} onChange={(v) => { setCode(v); setError(null); }} label="Pairing number" error={error} autoFocus disabled={busy} />
          <p className="pair__hint">Pick any number. Both devices have 2 minutes to enter it.</p>
          <Button type="submit" disabled={code.length !== 6} loading={busy}>Pair</Button>
        </form>
      </>
    );
  }

  return (
    <Page back className="pair">
      <div className="pair__body" data-pair-ignore>{body}</div>
    </Page>
  );
}
