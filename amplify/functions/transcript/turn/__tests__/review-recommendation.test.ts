// @vitest-environment node
// F-17 PLAN-REC-01 PR-14a: the plan owns every recommendation fact on the
// review surface. The model may only write summary and strengths.
import { describe, expect, it } from 'vitest';
import { computePlan } from '../../../shared/recommendation';
import { createEmptyLearnerSnapshot } from '../../../shared/recommendation/io/snapshotBuilder';
import { getStudyCategories } from '../bank';
import { engineReviewRecommendation, engineSuggestedFocus } from '../review-recommendation';
import type { RecommendationPlan } from '../../../shared/recommendation/types';

function planWithPrimary(plan: RecommendationPlan, mode: 'practice' | 'study', categoryIds: string[]): RecommendationPlan {
  return {
    ...plan,
    primary: {
      ...plan.primary,
      type: 'start_mode',
      params: {
        mode,
        allFocusAreas: categoryIds.length === 0,
        focusCategoryIds: categoryIds,
        questionCount: 10,
      },
      reasons: [{ code: 'PROFILE_NEW_TO_CIVICS', params: {} }],
    },
    secondary: [],
    sessionPlan: {
      ...plan.sessionPlan,
      mode,
      focus: { categoryIds, all: categoryIds.length === 0 },
    },
  };
}

describe('engine review recommendation', () => {
  const base = computePlan(createEmptyLearnerSnapshot('user-1', '2026-11-29T10:00:00.000Z'));

  it('fills mode, reason, suggestions and choice from the plan in the learner language', () => {
    const category = getStudyCategories('2020')[0];
    const plan = planWithPrimary(base, 'study', [category.id]);

    expect(engineReviewRecommendation(plan, 'en-US')).toEqual({
      recommendedMode: 'study',
      recommendationReason: 'You told us civics is new for you.',
      suggestions: ['You told us civics is new for you.'],
      recommendedChoice: 'study',
    });
    expect(engineReviewRecommendation(plan, 'es-ES').recommendationReason).toBe(
      'Nos dijiste que el civismo es nuevo para ti.',
    );
  });

  it('uses the best Practice/Study alternative for the valid recommendedMode field', () => {
    const plan: RecommendationPlan = {
      ...base,
      primary: {
        ...base.primary,
        type: 'take_mock_interview',
        params: { includeEnglish: false },
        reasons: [{ code: 'MOCK_DUE', params: {} }],
      },
      secondary: [planWithPrimary(base, 'practice', []).primary],
      sessionPlan: planWithPrimary(base, 'practice', []).sessionPlan,
    };

    expect(engineReviewRecommendation(plan, 'en-US')).toEqual({
      recommendedMode: 'practice',
      recommendationReason: 'It is a good time for a mock interview.',
      suggestions: ['It is a good time for a mock interview.'],
      recommendedChoice: 'new_interview',
    });
  });

  it('maps engine focus ids to the app focus selector without changing the plan', () => {
    const category = getStudyCategories('2008')[1];
    const plan = planWithPrimary(base, 'practice', [category.id]);

    expect(engineSuggestedFocus(plan, '2008')).toEqual([
      { id: category.id === 'the-1800s' ? '1800s' : category.id, label: category.title },
    ]);
  });
});
