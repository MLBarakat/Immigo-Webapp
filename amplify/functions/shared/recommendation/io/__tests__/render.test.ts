// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { renderRecommendedAction, renderRecommendationText } from '../render';
import type { RecommendedAction } from '../../types';

describe('recommendation render', () => {
  it('resolves a reason key to the localized string', () => {
    expect(renderRecommendationText(
      'recommendation.reason.PROFILE_NEW_TO_CIVICS',
      {},
      'en-US',
    )).toBe('You told us civics is new for you.');
  });

  it('interpolates template parameters and returns null for unknown keys', () => {
    expect(renderRecommendationText('systemError', { message: 'boom' }, 'en-US'))
      .toBe('System Intercept Exception: boom');
    expect(renderRecommendationText('recommendation.reason.NOT_A_REASON', {}, 'en-US'))
      .toBeNull();
  });

  it('resolves title and CTA keys for a recommended action', () => {
    const action = {
      titleKey: 'recommendation.action.start_mode.practice.title',
      ctaKey: 'recommendation.action.start_mode.cta',
    } as RecommendedAction;

    expect(renderRecommendedAction(action, 'en-US')).toEqual({ title: 'Practice', cta: 'Start' });
    expect(renderRecommendedAction(action, 'ar-SA')).not.toBeNull();
  });
});
