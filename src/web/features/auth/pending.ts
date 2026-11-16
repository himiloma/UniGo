// The sign-in in progress (email + simulated code), kept for the tab so /verify survives a reload.
import type { RequestCodeResponse } from '../../../shared/types';

const KEY = 'unigo.pendingSignIn';

export type PendingSignIn = Pick<RequestCodeResponse, 'email' | 'role' | 'demoCode' | 'expiresAt'>;

export function savePending(pending: PendingSignIn): void {
  sessionStorage.setItem(KEY, JSON.stringify(pending));
}

export function loadPending(): PendingSignIn | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as PendingSignIn | null;
  } catch {
    return null;
  }
}

export function clearPending(): void {
  sessionStorage.removeItem(KEY);
}
