import { useState, type FormEvent } from 'react';
import { DISPLAY_NAME_MAX, ROLE_LABELS } from '../../../shared/constants';
import { api, errorMessage } from '../../api';
import { useSession } from '../../session';
import { Button, Page, TextField } from '../../ui';
import './auth.css';

export default function SetupPage() {
  const { user, setUser, signOut } = useSession();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  if (!user) return null; // guarded by the router

  const trimmed = name.trim();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    try {
      setUser((await api.me.update(trimmed)).user); // the router guard now moves on to /home
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Page back={signOut} backLabel="Sign out and go back" className="auth">
      <h1 className="auth__title auth__title--setup">Set up your profile</h1>
      <p className="auth__subtitle">What should we call you?</p>

      <div className="auth-avatar" aria-hidden="true">
        {(trimmed || user.email).charAt(0).toUpperCase()}
      </div>

      <form className="auth__form" onSubmit={submit} noValidate>
        <TextField
          label="Display name"
          name="displayName"
          value={name}
          onChange={(value) => {
            setName(value);
            setError(null);
          }}
          placeholder="e.g. Alex"
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="nickname"
          error={error}
          autoFocus
        />
        <TextField label="Verified email" value={user.email} onChange={() => undefined} readOnly hint={ROLE_LABELS[user.role]} />
        <Button type="submit" disabled={!trimmed} loading={saving}>
          Start exploring
        </Button>
      </form>
    </Page>
  );
}
