import { describe, expect, it } from 'vitest';
import { accountDateOf, accountDaysBetween } from '../learningActivityService';

describe('accountDateOf', () => {
  it('maps a UTC instant to the America/New_York account-local date', () => {
    // 2026-12-14T20:00:00Z is 2026-12-14 15:00 EST.
    expect(accountDateOf('2026-12-14T20:00:00.000Z', 'America/New_York')).toBe('2026-12-14');
  });

  it('maps a UTC instant to UTC account-local date', () => {
    expect(accountDateOf('2026-12-14T20:00:00.000Z', 'UTC')).toBe('2026-12-14');
  });

  it('returns null for invalid input', () => {
    expect(accountDateOf('', 'UTC')).toBeNull();
    expect(accountDateOf('not-a-date', 'UTC')).toBeNull();
    expect(accountDateOf('2026-13-01', 'UTC')).toBeNull();
  });
});

describe('accountDaysBetween', () => {
  it('returns a positive gap for dates 6 days apart', () => {
    expect(accountDaysBetween('2026-12-08', '2026-12-14')).toBe(6);
  });

  it('returns zero for the same date', () => {
    expect(accountDaysBetween('2026-12-14', '2026-12-14')).toBe(0);
  });

  it('returns one day for consecutive dates', () => {
    expect(accountDaysBetween('2026-12-13', '2026-12-14')).toBe(1);
  });

  it('returns a negative gap when the order is reversed', () => {
    expect(accountDaysBetween('2026-12-14', '2026-12-08')).toBe(-6);
  });

  it('returns null for malformed dates', () => {
    expect(accountDaysBetween('not-a-date', '2026-12-14')).toBeNull();
    expect(accountDaysBetween('2026-12-14', 'not-a-date')).toBeNull();
    expect(accountDaysBetween('', '2026-12-14')).toBeNull();
    expect(accountDaysBetween('2026-12-14', '')).toBeNull();
  });

  it('rejects impossible calendar dates', () => {
    expect(accountDaysBetween('2026-02-31', '2026-03-01')).toBeNull();
    expect(accountDaysBetween('2026-03-01', '2026-02-31')).toBeNull();
  });
});
