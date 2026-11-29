// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getExamFormat } from '../examFormats';
import { computeEnglish } from '../english';
import { resolvePool } from '../pool';
import { ONBOARDING_TABLE, decideOnboardingMode } from '../onboardingTable';
import { englishFixture, pacingFixture, snapshot } from './fixtures';

describe('recommendation onboarding table', () => {
  it('evaluates every production row and its post-modifier', () => {
    expect(ONBOARDING_TABLE.map((row) => row.id)).toEqual([
      'special_65_20_high_self_rating',
      'nearly_all',
      'most_with_confidence_or_urgent',
      'most',
      'some_learn_civics',
      'some',
      'almost_none_urgent',
      'almost_none',
      'profile_missing',
    ]);

    for (const row of ONBOARDING_TABLE) {
      const input = snapshot(row.example.profile, row.example.settings);
      const pool = resolvePool(input, 'standard');
      const format = getExamFormat(pool.formatId);
      const english = row.example.english
        ? englishFixture(row.example.english)
        : computeEnglish(input, format);
      const decision = decideOnboardingMode(input, { pool, english, pacing: pacingFixture() });
      expect(decision.rowId, row.id).toBe(row.id);
      expect(decision.mode, row.id).toBe(row.mode);
      for (const reason of row.reasons) {
        expect(decision.reasons.map((entry) => entry.code), row.id).toContain(reason);
      }
    }
  });

  it('applies the English post-modifier to a standard recommendation', () => {
    const input = snapshot({
      selfRatedCivics: 'nearly_all',
      spokenEnglishLevel: 'just_starting',
    });
    const pool = resolvePool(input, 'standard');
    const decision = decideOnboardingMode(input, {
      pool,
      english: computeEnglish(input, getExamFormat(pool.formatId)),
      pacing: pacingFixture(),
    });
    expect(decision.mode).toBe('practice');
    expect(decision.reasons.map((reason) => reason.code)).toContain('ENGLISH_SUPPORT');
  });

  it('adds the matching timeframe context reason', () => {
    const cases = [
      ['within_1_month', 'TIMEFRAME_URGENT'],
      ['one_to_three_months', 'TIMEFRAME_STEADY'],
      ['over_3_months', 'TIMEFRAME_RELAXED'],
      ['awaiting_notice', 'TIMEFRAME_AWAITING_NOTICE'],
    ] as const;
    for (const [timeframe, code] of cases) {
      const input = snapshot({ selfRatedCivics: 'some', interviewTimeframe: timeframe });
      const pool = resolvePool(input, 'standard');
      const decision = decideOnboardingMode(input, {
        pool,
        english: computeEnglish(input, getExamFormat(pool.formatId)),
        pacing: pacingFixture({ timeframe }),
      });
      expect(decision.reasons.map((reason) => reason.code), timeframe).toContain(code);
    }
  });
});
