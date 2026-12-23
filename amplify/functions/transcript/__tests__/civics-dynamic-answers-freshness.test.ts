import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Officeholder answers (president, senators, governors, ...) change with
 * elections and appointments, and the civics test asks for them. A learner who
 * is marked wrong for naming the current governor is a product defect.
 *
 * This test turns "someone must keep the data fresh" into a failing build:
 * - the data must carry a valid `asOf` date that is not in the future,
 * - the date must be no older than MAX_AGE_DAYS,
 * - every state must have the fields the engine reads.
 * When it fails, update the entries from the sources listed in the file, set
 * `asOf` to the verification date, and (before release) set
 * `verificationStatus` to "verified".
 *
 * The release gate below runs with RELEASE_CHECK=1 and requires the data to be
 * marked verified by a human, not an initial draft.
 */
const MAX_AGE_DAYS = 90;

interface DynamicAnswers {
  asOf: string;
  verificationStatus: string;
  federal: Record<string, unknown>;
  states: Record<string, { name?: string; capital?: unknown; senators?: unknown; representatives?: unknown; governor?: unknown }>;
}

const data = JSON.parse(
  readFileSync(resolve(__dirname, '../civics-dynamic-answers.json'), 'utf8'),
) as DynamicAnswers;

const DAY_MS = 24 * 60 * 60 * 1000;

describe('civics dynamic answers are kept current', () => {
  it(`asOf is a valid date, not in the future, and at most ${MAX_AGE_DAYS} days old`, () => {
    expect(data.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const asOf = new Date(`${data.asOf}T00:00:00Z`).getTime();
    expect(Number.isNaN(asOf)).toBe(false);
    const ageDays = Math.floor((Date.now() - asOf) / DAY_MS);
    expect(ageDays, 'asOf must not be in the future').toBeGreaterThanOrEqual(0);
    expect(
      ageDays,
      `civics-dynamic-answers.json asOf=${data.asOf} is ${ageDays} days old (limit ${MAX_AGE_DAYS}). ` +
        'Re-verify officeholders against the listed sources and refresh asOf.',
    ).toBeLessThanOrEqual(MAX_AGE_DAYS);
  });

  it('covers all 50 states plus the federal answers, with non-empty answer lists', () => {
    expect(Object.keys(data.states)).toHaveLength(50);
    for (const [code, state] of Object.entries(data.states)) {
      expect(state.name, `${code} name`).toBeTruthy();
      for (const field of ['capital', 'senators', 'representatives', 'governor'] as const) {
        const value = state[field];
        expect(value, `${code}.${field}`).toBeTruthy();
        if (Array.isArray(value)) expect(value.length, `${code}.${field} entries`).toBeGreaterThan(0);
      }
    }
    for (const [key, value] of Object.entries(data.federal)) {
      expect(Array.isArray(value) ? value.length : 1, `federal.${key}`).toBeGreaterThan(0);
    }
  });

  it.runIf(process.env.RELEASE_CHECK === '1')(
    'release gate: the data has been verified by a human, not left as an initial draft',
    () => {
      expect(data.verificationStatus).not.toBe('initial-draft');
    },
  );
});
