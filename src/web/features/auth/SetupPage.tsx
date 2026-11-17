import { useState, type FormEvent } from 'react';
import { DISPLAY_NAME_MAX } from '../../../shared/constants';
import { api, errorMessage } from '../../api';
import { useSession } from '../../session';
import { formatBirthdayInput, parseBirthday, saveBirthday } from './birthday';
import './auth.css';

export default function SetupPage() {
  const { user, setUser, signOut } = useSession();
  const [name, setName] = useState('');
  const [birthday, setBirthday] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [birthdayError, setBirthdayError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  if (!user) return null; // guarded by the router

  const trimmed = name.trim();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed || saving) return;
    const parsed = parseBirthday(birthday);
    if (birthday.trim() && !parsed) {
      setBirthdayError('Enter your birthday as day and month, for example 05 / 12, or leave it empty.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const next = (await api.me.update(trimmed)).user;
      saveBirthday(parsed);
      setUser(next); // the router guard now moves on to /home
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <div className="auth-screen">
      <main className="auth-screen__frame auth-setup">
        <button type="button" className="auth-back" onClick={() => void signOut()} aria-label="Sign out and go back">
          <img src="/assets/auth/back.svg" alt="" width={24} height={24} />
        </button>
        <h1 className="auth-title auth-setup__title">Set up your profile</h1>
        <p className="auth-subtitle">What should we call you?</p>

        {/* No photo storage exists yet: the control is drawn as in the prototype and does nothing. */}
        <button type="button" className="auth-photo">
          <span className="auth-photo__avatar" aria-hidden="true">
            {(trimmed || user.email).charAt(0).toUpperCase()}
          </span>
          <span className="auth-photo__label">Add photo (Optional)</span>
        </button>

        <form className="auth-form auth-setup__form" onSubmit={submit} noValidate>
          <label className="auth-label" htmlFor="auth-name">Display name</label>
          <input
            id="auth-name"
            className={`auth-input is-filled${error ? ' has-error' : ''}`}
            name="displayName"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="e.g. Alex"
            maxLength={DISPLAY_NAME_MAX}
            autoComplete="nickname"
            autoFocus
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'auth-name-error' : undefined}
          />
          {error && <p className="auth-error" id="auth-name-error" role="alert">{error}</p>}

          <label className="auth-label auth-setup__label" htmlFor="auth-verified-email">Verified email</label>
          <input id="auth-verified-email" className="auth-input is-filled" value={user.email} readOnly />

          <label className="auth-label auth-setup__label" htmlFor="auth-birthday">Birthday (Optional)</label>
          <input
            id="auth-birthday"
            className={`auth-input is-filled auth-setup__birthday${birthdayError ? ' has-error' : ''}`}
            name="birthday"
            value={birthday}
            onChange={(e) => {
              setBirthday(formatBirthdayInput(e.target.value));
              setBirthdayError(null);
            }}
            placeholder="DD / MM"
            inputMode="numeric"
            autoComplete="off"
            maxLength={7}
            aria-invalid={birthdayError ? true : undefined}
            aria-describedby={birthdayError ? 'auth-birthday-error' : undefined}
          />
          {birthdayError && <p className="auth-error" id="auth-birthday-error" role="alert">{birthdayError}</p>}

          <div className="auth-setup__gap" />
          <button type="submit" className="auth-btn auth-setup__submit" disabled={!trimmed || saving}>
            Start exploring
          </button>
        </form>
      </main>
    </div>
  );
}
