import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearWelcomeBackDismissals,
  isWelcomeBackDismissed,
  markWelcomeBackDismissed,
  welcomeBackDismissalKey,
} from '../welcomeBackState';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('welcome back day-state', () => {
  it('builds a user+account-day key', () => {
    expect(welcomeBackDismissalKey('user-1', '2026-12-14')).toBe('immigo.cards.welcome_back:user-1:2026-12-14');
  });

  it('round-trips a dismissal and isolates dates and users', () => {
    markWelcomeBackDismissed('user-1', '2026-12-14');

    expect(isWelcomeBackDismissed('user-1', '2026-12-14')).toBe(true);
    expect(isWelcomeBackDismissed('user-1', '2026-12-15')).toBe(false);
    expect(isWelcomeBackDismissed('user-2', '2026-12-14')).toBe(false);
  });

  it('ignores empty userId or accountDate', () => {
    markWelcomeBackDismissed('', '2026-12-14');
    markWelcomeBackDismissed('user-1', '');
    expect(isWelcomeBackDismissed('', '2026-12-14')).toBe(false);
    expect(isWelcomeBackDismissed('user-1', '')).toBe(false);
    expect(localStorage.length).toBe(0);
  });

  it('clears dismissals for one user', () => {
    markWelcomeBackDismissed('user-1', '2026-12-14');
    markWelcomeBackDismissed('user-1', '2026-12-15');
    markWelcomeBackDismissed('user-2', '2026-12-14');

    clearWelcomeBackDismissals('user-1');

    expect(isWelcomeBackDismissed('user-1', '2026-12-14')).toBe(false);
    expect(isWelcomeBackDismissed('user-1', '2026-12-15')).toBe(false);
    expect(isWelcomeBackDismissed('user-2', '2026-12-14')).toBe(true);
  });

  it('falls back to in-memory storage when localStorage throws', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage unavailable');
    });
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage unavailable');
    });

    markWelcomeBackDismissed('user-1', '2026-12-14');
    expect(isWelcomeBackDismissed('user-1', '2026-12-14')).toBe(true);

    spy.mockRestore();
    setSpy.mockRestore();
  });
});
