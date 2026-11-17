import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isValidEmail, normaliseEmail, roleForEmail } from '../../../shared/constants';
import { api, errorMessage } from '../../api';
import { LogoSymbol } from './Logo';
import { savePending } from './pending';
import './auth.css';

type Mode = 'hku' | 'other';

const COPY = {
  hku: {
    title: 'Welcome to UniGo',
    subtitle: 'Sign in with your HKU email.',
    label: 'HKU email',
    placeholder: 'example@connect.hku.hk',
    hint: null,
    switchPrompt: 'Not from HKU?',
    switchAction: 'Use another email',
  },
  other: {
    title: 'Continue with email',
    subtitle: 'Sign in or create an account with your email.',
    label: 'Email address',
    placeholder: 'guest@example.com',
    hint: 'We’ll email you a verification code. No password needed.',
    switchPrompt: 'Have an HKU email?',
    switchAction: 'Use HKU email',
  },
} as const;

export default function SignInPage() {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>('hku');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const copy = COPY[mode];

  const switchMode = () => {
    setMode(mode === 'hku' ? 'other' : 'hku');
    setError(null);
    input.current?.focus();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (sending) return;
    const address = normaliseEmail(email);
    if (!isValidEmail(address)) {
      setError('Enter a valid email address.');
      return;
    }
    if (mode === 'hku' && roleForEmail(address) !== 'hku') {
      setError('Use an address ending in @connect.hku.hk or @hku.hk, or choose “Use another email”.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      savePending(await api.auth.requestCode(address));
      navigate('/verify');
    } catch (err) {
      setError(errorMessage(err));
      setSending(false);
    }
  };

  return (
    <div className="auth-screen">
      <main className={`auth-screen__frame auth-signin auth-signin--${mode}`}>
        <button type="button" className="auth-back" onClick={() => navigate('/')} aria-label="Back">
          <img src="/assets/auth/back.svg" alt="" width={24} height={24} />
        </button>
        <div className="auth-signin__symbol">
          <LogoSymbol width={43} height={40.383} />
        </div>
        <div className="auth-signin__head">
          <h1 className="auth-title">{copy.title}</h1>
          <p className="auth-subtitle">{copy.subtitle}</p>
        </div>

        <form className="auth-form" onSubmit={submit} noValidate>
          <label className="auth-label" htmlFor="auth-email">{copy.label}</label>
          <input
            ref={input}
            id="auth-email"
            className={`auth-input${email ? ' is-filled' : ''}${error ? ' has-error' : ''}`}
            type="email"
            name="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            placeholder={copy.placeholder}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="email"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'auth-email-error' : copy.hint ? 'auth-email-hint' : undefined}
          />
          {error && <p className="auth-error" id="auth-email-error" role="alert">{error}</p>}
          <button type="submit" className="auth-btn auth-signin__continue" disabled={(mode === 'hku' && email.trim() === '') || sending}>
            Continue
          </button>
          <div className="auth-signin__hint">
            {copy.hint && <p id="auth-email-hint">{copy.hint}</p>}
          </div>
        </form>

        <div className="auth-switch">
          <p>{copy.switchPrompt}</p>
          <button type="button" className="auth-switch__btn" onClick={switchMode}>
            {copy.switchAction}
          </button>
        </div>

        <p className="auth-legal">
          By continuing, you agree to our
          <br />
          <Link to="/about">Terms of Use and Privacy Policy.</Link>
        </p>
      </main>
    </div>
  );
}
