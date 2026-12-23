// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { localDate } from '../time';

/** The straightforward reference: read each part from `formatToParts`. */
function reference(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(iso));
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

const ZONES = ['America/New_York', 'America/Los_Angeles', 'Europe/Madrid', 'Asia/Kolkata', 'Asia/Kathmandu', 'Australia/Lord_Howe', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'];
const INSTANTS = [
  '2026-01-01T00:00:00.000Z',
  '2026-03-08T06:59:59.000Z', // US spring-forward edge
  '2026-03-08T07:00:00.000Z',
  '2026-11-01T05:59:59.000Z', // US fall-back edge
  '2026-11-01T06:00:00.000Z',
  '2026-12-31T23:59:59.000Z',
  '2027-02-28T18:29:59.000Z',
  '2027-02-28T18:30:00.000Z', // local midnight in India
];

describe('localDate', () => {
  it.each(ZONES)('matches the formatToParts reference in %s, including DST edges', (zone) => {
    for (const iso of INSTANTS) expect(localDate(iso, zone), `${zone} ${iso}`).toBe(reference(iso, zone));
  });

  it('returns the UTC date without Intl for UTC', () => {
    expect(localDate('2026-12-23T23:30:00.000Z', 'UTC')).toBe('2026-12-23');
  });

  it('falls back to the UTC day for an unknown time zone', () => {
    expect(localDate('2026-12-23T23:30:00.000Z', 'Not/AZone')).toBe('2026-12-23');
  });
});
