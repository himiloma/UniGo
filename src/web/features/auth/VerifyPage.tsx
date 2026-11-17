import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../../api';
import { useSession } from '../../session';
import { clearPending, loadPending, savePending } from './pending';
import './auth.css';

const RESEND_SECONDS = 30;
const LENGTH = 6;

export default function VerifyPage() {
  const { setUser } = useSession();
  const navigate = useNavigate();
  const [pending, setPending] = useState(loadPending);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);
  // The simulated email notification; it goes away once its code has been used.
  const [banner, setBanner] = useState(true);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  if (!pending) return <Navigate to="/signin" replace />;

  const verify = async (e?: FormEvent) => {
    e?.preventDefault();
    if (code.length !== LENGTH || verifying) return;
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
      setBanner(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="auth-screen">
      <main className="auth-screen__frame auth-verify">
        {banner && (
          <section className="auth-mail" aria-label="Simulated email">
            <button
              type="button"
              className="auth-mail__use"
              aria-label="Use this code"
              aria-describedby="auth-mail-body"
              onClick={() => {
                setCode(pending.demoCode);
                setError(null);
                setBanner(false);
              }}
            >
              <img className="auth-mail__app" src="/assets/auth/outlook.png" alt="" width={61} height={41} />
              <span className="auth-mail__sender">UniGo</span>
              <span className="auth-mail__source">Outlook</span>
              <span className="auth-mail__time">now</span>
              <span className="auth-mail__subject">Your UniGo verification code</span>
              <span className="auth-mail__body" id="auth-mail-body">
                <span className="auth-mail__code">{pending.demoCode}</span> is your verification code.
              </span>
            </button>
          </section>
        )}

        <button type="button" className="auth-back" onClick={() => navigate('/signin')} aria-label="Change email">
          <img src="/assets/auth/back.svg" alt="" width={24} height={24} />
        </button>

        <h1 className="auth-title auth-verify__title">Enter the code</h1>
        <p className="auth-verify__sent">We sent a 6-digit code to</p>
        <p className="auth-verify__email">{pending.email}</p>
        <p className="auth-verify__change">
          <Link to="/signin">Change email</Link>
        </p>

        <form className="auth-form" onSubmit={verify} noValidate>
          <div className={`auth-code${error ? ' has-error' : ''}`}>
            <label className="visually-hidden" htmlFor="auth-code">Verification code</label>
            <input
              id="auth-code"
              className="auth-code__input"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, '').slice(0, LENGTH));
                setError(null);
              }}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="one-time-code"
              maxLength={LENGTH}
              autoFocus
              disabled={verifying}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'auth-code-error' : undefined}
            />
            <div className="auth-code__boxes" aria-hidden="true">
              {Array.from({ length: LENGTH }, (_, i) => (
                <span key={i} className={`auth-code__box${i === code.length ? ' is-current' : ''}`}>
                  {code[i] ?? ''}
                </span>
              ))}
            </div>
          </div>
          {error && <p className="auth-error" id="auth-code-error" role="alert">{error}</p>}

          <p className="auth-resend">
            <span>Didn’t receive it?</span>
            {wait > 0 ? (
              <span className="auth-resend__wait">Resend in 00:{String(wait).padStart(2, '0')}</span>
            ) : (
              <button type="button" className="auth-resend__btn" onClick={resend} disabled={resending}>
                {resending ? 'Sending…' : 'Resend code'}
              </button>
            )}
          </p>
          <button type="submit" className="auth-btn" disabled={code.length !== LENGTH || verifying}>
            Verify email
          </button>
        </form>
      </main>
    </div>
  );
}
