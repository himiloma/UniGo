import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isValidEmail, normaliseEmail, roleForEmail } from '../../../shared/constants';
import { api, errorMessage } from '../../api';
import { Button, Page, TextField } from '../../ui';
import { savePending } from './pending';
import './auth.css';

type Mode = 'hku' | 'other';

const COPY = {
  hku: {
    title: 'Welcome to UniGo',
    subtitle: 'Sign in with your HKU email.',
    label: 'HKU email',
    placeholder: 'example@connect.hku.hk',
    switchPrompt: 'Not from HKU?',
    switchAction: 'Use another email',
  },
  other: {
    title: 'Continue with email',
    subtitle: 'Browse as a guest with any email address.',
    label: 'Email address',
    placeholder: 'guest@example.com',
    switchPrompt: 'Have an HKU email?',
    switchAction: 'Use HKU email',
  },
} as const;

export default function SignInPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('hku');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const copy = COPY[mode];

  const switchMode = () => {
    setMode(mode === 'hku' ? 'other' : 'hku');
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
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
    <Page back="/" className="auth">
      <img className="auth__symbol" src="/assets/logo-symbol.png" alt="" width={36} height={36} />
      <h1 className="auth__title">{copy.title}</h1>
      <p className="auth__subtitle">{copy.subtitle}</p>

      <form className="auth__form" onSubmit={submit} noValidate>
        <TextField
          label={copy.label}
          type="email"
          name="email"
          value={email}
          onChange={(value) => {
            setEmail(value);
            setError(null);
          }}
          placeholder={copy.placeholder}
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          inputMode="email"
          error={error}
          hint="We’ll send a 6-digit code. No password needed."
          autoFocus
        />
        <Button type="submit" disabled={email.trim() === ''} loading={sending}>
          Continue
        </Button>
      </form>

      <div className="auth__switch">
        <p>{copy.switchPrompt}</p>
        <Button variant="secondary" size="sm" onClick={switchMode}>
          {copy.switchAction}
        </Button>
      </div>

      <p className="auth__legal">
        By continuing, you agree to our <Link to="/about">Terms of Use and Privacy Policy.</Link>
      </p>
    </Page>
  );
}
