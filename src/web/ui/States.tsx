import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { LOCKED_MESSAGE } from '../../shared/constants';
import { errorMessage } from '../api';
import { useSession } from '../session';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';

export interface EmptyStateProps {
  title: string;
  message?: ReactNode;
  icon?: IconName;
  /** Usually a <Button size="sm" variant="secondary">. */
  action?: ReactNode;
}

/** Shown when a list or search has nothing to show. */
export function EmptyState({ title, message, icon = 'search', action }: EmptyStateProps) {
  return (
    <div className="ui-state">
      <span className="ui-state__icon"><Icon name={icon} size={28} /></span>
      <h2 className="ui-state__title">{title}</h2>
      {message && <p className="ui-state__message">{message}</p>}
      {action && <div className="ui-state__action">{action}</div>}
    </div>
  );
}

export interface ErrorRetryProps {
  /** The thrown value (ApiError messages are shown as is). */
  error?: unknown;
  /** Overrides the message derived from `error`. */
  message?: string;
  onRetry: () => void;
}

/** Shown when loading a screen's data failed. */
export function ErrorRetry({ error, message, onRetry }: ErrorRetryProps) {
  return (
    <div className="ui-state" role="alert">
      <span className="ui-state__icon ui-state__icon--danger"><Icon name="alert" size={28} /></span>
      <h2 className="ui-state__title">Couldn’t load this</h2>
      <p className="ui-state__message">{message ?? errorMessage(error)}</p>
      <div className="ui-state__action">
        <Button size="sm" variant="secondary" onClick={onRetry} icon={<Icon name="refresh" size={18} />}>
          Try again
        </Button>
      </div>
    </div>
  );
}

export interface LockedStateProps {
  /** What the guest is missing, e.g. "Reporting and points are for HKU members." */
  message?: string;
}

/** The one locked state for guests (DECISIONS §4). Signs out and opens sign-in. */
export function LockedState({ message = 'Reports, points, rewards and student offers are for HKU members.' }: LockedStateProps) {
  const { signOut } = useSession();
  const navigate = useNavigate();
  const signInAgain = async () => {
    await signOut();
    // Let the router leave the signed-in screens (it redirects to Welcome) before opening sign-in;
    // navigating in the same tick is overridden by that redirect.
    setTimeout(() => navigate('/signin'), 0);
  };
  return (
    <div className="ui-state">
      <span className="ui-state__icon"><Icon name="lock" size={28} /></span>
      <h2 className="ui-state__title">{LOCKED_MESSAGE}</h2>
      <p className="ui-state__message">{message}</p>
      <div className="ui-state__action">
        <Button size="sm" onClick={signInAgain}>Sign in with HKU email</Button>
      </div>
    </div>
  );
}
