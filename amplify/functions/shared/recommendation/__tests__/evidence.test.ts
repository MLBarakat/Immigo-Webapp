// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { normalizeEvidence } from '../evidence';
import { answer, snapshot } from './fixtures';

describe('recommendation evidence normalization', () => {
  it('maps outcomes, legacy rows and unassisted status', () => {
    const rows = [
      answer('q-001', '2026-11-20T10:00:00.000Z'),
      answer('q-002', '2026-11-20T10:01:00.000Z', { verdict: 'partial' }),
      answer('q-003', '2026-11-20T10:02:00.000Z', { verdict: 'incorrect', usedHint: true, attemptNumber: 2 }),
      answer('q-004', '2026-11-20T10:03:00.000Z', { simulationMode: 'practice', attemptNumber: 1 }),
      answer('q-005', '2026-11-20T10:04:00.000Z', {
        simulationMode: 'practice',
        usedHint: true,
        attemptNumber: 2,
      }),
      answer('q-006', '2026-11-20T10:05:00.000Z', { simulationMode: 'study' }),
      answer('q-007', '2026-11-20T10:06:00.000Z', { simulationMode: 'study', usedHint: true }),
      answer('q-008', '2026-11-20T10:07:00.000Z', {
        simulationMode: 'practice',
        attemptNumber: null,
      }),
      answer('q-009', '2026-11-20T10:08:00.000Z', { attemptNumber: null }),
    ];
    const evidence = normalizeEvidence(snapshot({}, {}, rows));
    const byItem = new Map(evidence.map((entry) => [entry.itemId, entry]));

    expect(byItem.get('q-001')).toMatchObject({ y: 1, w: 1, legacy: false, unassisted: true });
    expect(byItem.get('q-002')).toMatchObject({ y: 0.5, w: 1, legacy: false, unassisted: true });
    expect(byItem.get('q-003')).toMatchObject({ y: 0, w: 0.7, legacy: false, unassisted: false });
    expect(byItem.get('q-004')).toMatchObject({ w: 0.8, legacy: false, unassisted: true });
    expect(byItem.get('q-005')).toMatchObject({ w: 0.4, legacy: false, unassisted: false });
    expect(byItem.get('q-006')).toMatchObject({ w: 0.3, legacy: false, unassisted: true });
    expect(byItem.get('q-007')).toMatchObject({ w: 0.2, legacy: false, unassisted: false });
    expect(byItem.get('q-008')).toMatchObject({ w: 0.6, legacy: true, unassisted: false });
    expect(byItem.get('q-009')).toMatchObject({ w: 1, legacy: true, unassisted: true });
  });

  it('dampens repeated same-session attempts within 15 minutes', () => {
    const first = answer('q-001', '2026-11-20T10:00:00.000Z', { simulationMode: 'practice' });
    const crammed = answer('q-001', '2026-11-20T10:10:00.000Z', { simulationMode: 'practice' });
    const spaced = answer('q-001', '2026-11-20T10:16:00.000Z', { simulationMode: 'practice' });
    const evidence = normalizeEvidence(snapshot({}, {}, [spaced, crammed, first]));

    expect(evidence.map((entry) => entry.w)).toEqual([0.8, 0.4, 0.4]);
    expect(evidence.map((entry) => entry.t)).toEqual([
      '2026-11-20T10:00:00.000Z',
      '2026-11-20T10:10:00.000Z',
      '2026-11-20T10:16:00.000Z',
    ]);
  });
});
