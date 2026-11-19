import { useState, type FormEvent } from 'react';
import { DISPLAY_NAME_MAX, ROLE_LABELS } from '../../../shared/constants';
import type { LedgerEntry } from '../../../shared/types';
import { api, errorMessage } from '../../api';
import { formatDateTime, formatDelta, formatPoints } from '../../format';
import { useLiveQuery } from '../../live';
import { useSession, userInitial } from '../../session';
import {
  Button, EmptyState, ErrorRetry, Icon, KeyValueRow, ListRow, LockedState, Page, Sheet, SkeletonList, TextField, useToast,
} from '../../ui';
import './profile.css';

function Activity() {
  const ledger = useLiveQuery(() => api.points.ledger(), []);
  if (ledger.loading) return <SkeletonList rows={3} />;
  if (ledger.error || !ledger.data) return <ErrorRetry error={ledger.error} onRetry={ledger.reload} />;
  const { balance, entries, pointsFromReportsToday, dailyCap } = ledger.data;
  return (
    <>
      <div className="profile-balance">
        <div>
          <p className="profile-balance__label">Points balance</p>
          <p className="profile-balance__value">{formatPoints(balance)}</p>
        </div>
        <p className="profile-balance__cap">
          {pointsFromReportsToday} of {dailyCap} report points earned today
        </p>
      </div>
      {entries.length === 0 ? (
        <EmptyState icon="clock" title="No activity yet" message="Report an area to earn your first points." />
      ) : (
        <ul className="profile-ledger">
          {entries.map((entry: LedgerEntry) => (
            <li key={entry.id} className="profile-ledger__row">
              <span className="profile-ledger__text">
                <span className="profile-ledger__label">{entry.label}</span>
                <span className="profile-ledger__when">{formatDateTime(entry.createdAt)}</span>
              </span>
              <span className={`profile-ledger__delta${entry.delta > 0 ? ' is-plus' : ''}`}>
                {formatDelta(entry.delta)} <span className="visually-hidden">points</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function EditNameSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, setUser } = useSession();
  const toast = useToast();
  const [name, setName] = useState(user?.displayName ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      setUser((await api.me.update(name)).user);
      toast('Name updated', 'success');
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Edit display name">
      <form className="profile-edit" onSubmit={save} noValidate>
        <TextField
          label="Display name"
          value={name}
          onChange={(value) => {
            setName(value);
            setError(null);
          }}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="nickname"
          error={error}
        />
        <Button type="submit" disabled={!name.trim()} loading={saving}>
          Save
        </Button>
      </form>
    </Sheet>
  );
}

export default function ProfilePage() {
  const { user, signOut } = useSession();
  const [editing, setEditing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  if (!user) return null; // guarded by the router

  return (
    <Page title="Profile" back="/home">
      <section className="profile-id">
        <span className="profile-id__avatar" aria-hidden="true">{userInitial(user)}</span>
        <div className="profile-id__text">
          <h2 className="profile-id__name">{user.displayName}</h2>
          <p className="profile-id__role">{ROLE_LABELS[user.role]}</p>
        </div>
        <button type="button" className="profile-id__edit" onClick={() => setEditing(true)} aria-label="Edit display name">
          <Icon name="edit" size={20} />
        </button>
      </section>

      <h2 className="profile__heading">Account details</h2>
      <dl className="ui-kv">
        <KeyValueRow
          label="Verified email"
          value={user.email}
          trailing={<span className="profile__check"><Icon name="check" size={16} label="Verified" /></span>}
        />
      </dl>

      <h2 className="profile__heading">My activity</h2>
      {user.role === 'hku' ? <Activity /> : <LockedState message="Points and activity are for HKU members. Guests can still browse the campus map and nearby places." />}

      <h2 className="profile__heading">More</h2>
      <ul>
        <li><ListRow to="/about" leading={<Icon name="info" />} title="About UniGo" subtitle="How it works, terms and privacy" /></li>
        <li><ListRow to="/demo" leading={<Icon name="refresh" />} title="Demo tools" subtitle="Reset data, simulate reports, staff PIN" /></li>
      </ul>

      <div className="profile__signout">
        <Button
          variant="secondary"
          icon={<Icon name="signout" size={20} />}
          loading={leaving}
          onClick={() => {
            setLeaving(true);
            void signOut(); // the router guard then shows Welcome
          }}
        >
          Sign out
        </Button>
      </div>

      {editing && <EditNameSheet open onClose={() => setEditing(false)} />}
    </Page>
  );
}
