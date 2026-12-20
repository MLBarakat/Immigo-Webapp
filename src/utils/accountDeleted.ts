import { useSyncExternalStore } from 'react';

/**
 * Set the moment the server confirms an account deletion. The app then shows
 * the goodbye page straight away, so nothing from the old workspace (or the
 * Welcome Modal) can flash while sign-out finishes.
 */
export interface AccountDeletedState {
  deleted: boolean;
  /** Which sign-in screen to open after the goodbye page. */
  next: 'login' | 'signup';
}

let state: AccountDeletedState = { deleted: false, next: 'login' };
const listeners = new Set<() => void>();

function emit(next: AccountDeletedState): void {
  state = next;
  listeners.forEach(listener => listener());
}

export function markAccountDeleted(): void {
  emit({ deleted: true, next: 'login' });
}

export function dismissAccountDeleted(next: 'login' | 'signup'): void {
  emit({ deleted: false, next });
}

export function useAccountDeleted(): AccountDeletedState {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    () => state,
  );
}
