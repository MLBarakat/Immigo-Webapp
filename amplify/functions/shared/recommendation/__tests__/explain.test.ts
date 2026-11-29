// @vitest-environment node
import { describe, expect, it } from 'vitest';
import arSA from '../../../../../src/i18n/locales/ar-SA/conversation.json';
import enUS from '../../../../../src/i18n/locales/en-US/conversation.json';
import esES from '../../../../../src/i18n/locales/es-ES/conversation.json';
import frFR from '../../../../../src/i18n/locales/fr-FR/conversation.json';
import {
  ACTION_TYPES,
  REASON_CODES,
  actionCtaKey,
  actionTitleKey,
  makeAction,
  reasonKey,
  stableActionId,
} from '../explain';

const locales: Array<[string, unknown]> = [
  ['en-US', enUS],
  ['es-ES', esES],
  ['fr-FR', frFR],
  ['ar-SA', arSA],
];

function valueAt(root: unknown, path: string): unknown {
  let current = root;
  for (const part of path.split('.')) {
    if (typeof current !== 'object' || current === null || Array.isArray(current)) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

describe('recommendation explanations', () => {
  it('defines a locale key for every emitted reason code', () => {
    for (const [locale, messages] of locales) {
      for (const code of REASON_CODES) {
        expect(valueAt(messages, reasonKey(code)), `${locale} ${code}`).toEqual(expect.any(String));
      }
    }
  });

  it('defines a title and CTA key for every action type', () => {
    for (const [locale, messages] of locales) {
      for (const type of ACTION_TYPES) {
        const modes = type === 'start_mode' ? (['standard', 'practice', 'study'] as const) : [null];
        for (const mode of modes) {
          expect(valueAt(messages, actionTitleKey(type, mode)), `${locale} ${type} title`).toEqual(expect.any(String));
        }
        expect(valueAt(messages, actionCtaKey(type)), `${locale} ${type} cta`).toEqual(expect.any(String));
      }
    }
  });

  it('builds stable ids and caps reasons at three', () => {
    const id = stableActionId('start_mode', { mode: 'practice', allFocusAreas: true });
    expect(stableActionId('start_mode', { allFocusAreas: true, mode: 'practice' })).toBe(id);
    expect(id).toMatch(/^[a-z0-9:_-]+$/);

    const action = makeAction({
      type: 'start_mode',
      params: { mode: 'practice' },
      reasons: [
        { code: 'PROFILE_KNOWS_SOME', params: {} },
        { code: 'TIMEFRAME_STEADY', params: { timeframe: 'one_to_three_months' } },
        { code: 'COVERAGE_LOW', params: { seen: 2, poolSize: 128 } },
        { code: 'CATEGORY_WEAK', params: { categoryIds: ['symbols'] } },
      ],
      priority: 600,
      dismissible: true,
    });
    expect(action.reasons).toHaveLength(3);
    expect(action.titleKey).toBe('recommendation.action.start_mode.practice.title');
    expect(action.ctaKey).toBe('recommendation.action.start_mode.cta');
  });
});
