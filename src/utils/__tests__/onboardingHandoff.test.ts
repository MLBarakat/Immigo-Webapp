import { afterEach, describe, expect, it } from 'vitest';
import {
  clearOnboardingHandoff,
  onboardingHandoffKey,
  readOnboardingHandoff,
  writeOnboardingHandoff,
} from '../onboardingHandoff';

afterEach(() => {
  localStorage.clear();
});

describe('onboarding handoff marker', () => {
  it('round-trips a same-day mode handoff', () => {
    writeOnboardingHandoff('user-1', { mode: 'practice', skipped: false, date: '2026-11-23' });

    expect(readOnboardingHandoff('user-1', '2026-11-23')).toEqual({
      mode: 'practice',
      skipped: false,
      date: '2026-11-23',
    });
  });

  it('ignores a handoff from a previous day', () => {
    writeOnboardingHandoff('user-1', { mode: 'study', skipped: false, date: '2026-11-22' });

    expect(readOnboardingHandoff('user-1', '2026-11-23')).toBeNull();
  });

  it('rejects malformed or unknown mode values', () => {
    localStorage.setItem(onboardingHandoffKey('user-1'), JSON.stringify({
      mode: 'interview',
      skipped: false,
      date: '2026-11-23',
    }));

    expect(readOnboardingHandoff('user-1', '2026-11-23')).toBeNull();
  });

  it('keeps accounts isolated and clears only the requested account', () => {
    writeOnboardingHandoff('user-1', { mode: 'standard', skipped: true, date: '2026-11-23' });
    writeOnboardingHandoff('user-2', { mode: 'practice', skipped: false, date: '2026-11-23' });

    clearOnboardingHandoff('user-1');

    expect(readOnboardingHandoff('user-1', '2026-11-23')).toBeNull();
    expect(readOnboardingHandoff('user-2', '2026-11-23')).toMatchObject({
      mode: 'practice',
      skipped: false,
    });
  });
});
