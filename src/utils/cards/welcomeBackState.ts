/**
 * Persisted once-per-return dismissal state for the Welcome back card.
 *
 * Keyed by user + account-local day so a gap-return card is hidden for the
 * rest of that account-local day after dismissal, but can reappear on a later
 * account-local day while the learner is still away. An in-memory Set is used
 * as a fallback when localStorage is unavailable.
 */
const KEY_PREFIX = 'immigo.cards.welcome_back:';
const dismissedDays = new Set<string>();

export function welcomeBackDismissalKey(userId: string, accountDate: string): string {
  return `${KEY_PREFIX}${userId}:${accountDate}`;
}

export function isWelcomeBackDismissed(userId: string, accountDate: string): boolean {
  if (!userId || !accountDate) return false;
  const key = welcomeBackDismissalKey(userId, accountDate);
  if (dismissedDays.has(key)) return true;
  try {
    const raw = localStorage.getItem(key);
    if (raw === '1') {
      dismissedDays.add(key);
      return true;
    }
  } catch {
    // Fall through to the in-memory record for this page load.
  }
  return false;
}

export function markWelcomeBackDismissed(userId: string, accountDate: string): void {
  if (!userId || !accountDate) return;
  const key = welcomeBackDismissalKey(userId, accountDate);
  dismissedDays.add(key);
  try {
    localStorage.setItem(key, '1');
  } catch {
    // Best effort; the in-memory record remains available for this page load.
  }
}

export function clearWelcomeBackDismissals(userId: string): void {
  if (!userId) return;
  const prefix = `${KEY_PREFIX}${userId}:`;
  for (const key of dismissedDays) {
    if (key.startsWith(prefix)) dismissedDays.delete(key);
  }
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(prefix)) localStorage.removeItem(key);
    }
  } catch {
    // Best effort; the in-memory keys are still cleared for this page load.
  }
}
