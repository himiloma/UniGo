import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../../api';
import { useSession } from '../../session';
import { Button, CodeInput, Page, useToast } from '../../ui';
import { clearPending, loadPending, savePending } from './pending';
import './auth.css';

const RESEND_SECONDS = 30;

export default function VerifyPage() {
  const { setUser } = useSession();
  const toast = useToast();
  const [pending, setPending] = useState(loadPending);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  if (!pending) return <Navigate to="/signin" replace />;

  const verify = async (e?: FormEvent) => {
    e?.preventDefault();
    if (code.length !== 6 || verifying) return;
    setVerifying(true);
    setError(null);
    try {
      const { user } = await api.auth.verify(pending.email, code);
      clearPending();
      setUser(user); // the router guard now moves on to /setup or /home
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError && err.code !== 'INVALID_CODE') setCode('');
      setVerifying(false);
    }
  };

  const resend = async () => {
    setResending(true);
    setError(null);
    try {
      const next = await api.auth.requestCode(pending.email);
      savePending(next);
      setPending(next);
      setCode('');
      setWait(RESEND_SECONDS);
      toast('New code sent', 'success');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setResending(false);
    }
  };

  return (
    <Page back="/signin" backLabel="Change email" className="auth">
      <section className="auth-mail" aria-label="Simulated email">
        <div className="auth-mail__head">
          <span className="auth-mail__tag">Simulated email</span>
          <span className="auth-mail__meta">UniGo · now</span>
        </div>
        <p className="auth-mail__subject">Your UniGo verification code</p>
        <p className="auth-mail__body">
          <strong className="auth-mail__code">{pending.demoCode}</strong> is your verification code.
        </p>
        <div className="auth-mail__foot">
          <span>Demo: no real email is sent.</span>
          <button type="button" className="auth-mail__use" onClick={() => { setCode(pending.demoCode); setError(null); }}>
            Use this code
          </button>
        </div>
      </section>

      <h1 className="auth__title auth__title--after-mail">Enter the code</h1>
      <p className="auth__subtitle">
        We sent a 6-digit code to <strong className="auth__email">{pending.email}</strong>
      </p>
      <p className="auth__change">
        <Link to="/signin">Change email</Link>
      </p>

      <form className="auth__form" onSubmit={verify} noValidate>
        <CodeInput value={code} onChange={(v) => { setCode(v); setError(null); }} error={error} autoFocus disabled={verifying} />
        <p className="auth__resend">
          Didn’t receive it?{' '}
          {wait > 0 ? (
            <span className="auth__resend-wait">Resend in 00:{String(wait).padStart(2, '0')}</span>
          ) : (
            <button type="button" className="auth__link-btn" onClick={resend} disabled={resending}>
              {resending ? 'Sending…' : 'Resend code'}
            </button>
          )}
        </p>
        <Button type="submit" disabled={code.length !== 6} loading={verifying}>
          Verify email
        </Button>
      </form>
    </Page>
  );
}
