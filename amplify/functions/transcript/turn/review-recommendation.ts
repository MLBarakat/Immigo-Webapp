// F-17 PLAN-REC-01 PR-14a: server-owned facts for the mock-exam review.
// The engine plan supplies the mode, reason, suggestions and focus. The model
// is only asked for `summary` and `strengths`, so client-visible verdicts stay
// deterministic and localized from the same catalog the cards already use.

import { reasonKey } from '../../shared/recommendation/explain';
import { renderRecommendationText } from '../../shared/recommendation/io/render';
import type {
  Reason,
  RecommendedAction,
  RecommendationPlan,
} from '../../shared/recommendation/types';
import { getStudyCategories } from './bank';
import { LANGUAGE_PROMPT_NAMES, type OnboardingLanguage } from './mode-onboarding';
import type { TestVersion } from './types';

export type RecommendedReviewChoice =
  | 'practice'
  | 'study'
  | 'new_interview'
  | 'finish_for_now';

export interface EngineReviewRecommendation {
  recommendedMode: 'practice' | 'study';
  recommendationReason: string;
  suggestions: string[];
  recommendedChoice: RecommendedReviewChoice;
}

const PROMPT_NAME_TO_LANGUAGE: Readonly<Record<string, OnboardingLanguage>> =
  Object.fromEntries(
    Object.entries(LANGUAGE_PROMPT_NAMES).map(([code, name]) => [name, code as OnboardingLanguage]),
  );

function reviewLanguage(preferredLanguage: string | undefined): OnboardingLanguage {
  if (!preferredLanguage) return 'en-US';
  if (preferredLanguage in LANGUAGE_PROMPT_NAMES) return preferredLanguage as OnboardingLanguage;
  return PROMPT_NAME_TO_LANGUAGE[preferredLanguage] ?? 'en-US';
}

function renderReason(reason: Reason, language: OnboardingLanguage): string | null {
  return renderRecommendationText(reasonKey(reason.code), reason.params, language);
}

function practiceOrStudy(action: RecommendedAction): 'practice' | 'study' | null {
  if (action.type === 'review_due') return 'practice';
  if (action.type !== 'start_mode') return null;
  return action.params.mode === 'study' ? 'study' : action.params.mode === 'practice' ? 'practice' : null;
}

function choiceFor(action: RecommendedAction): RecommendedReviewChoice {
  if (action.type === 'take_mock_interview' || action.type === 'resume_mock_interview') {
    return 'new_interview';
  }
  const mode = practiceOrStudy(action);
  if (mode) return mode;
  return 'finish_for_now';
}

function coverageFallback(plan: RecommendationPlan, language: OnboardingLanguage): string {
  return renderRecommendationText(
    reasonKey('COVERAGE_LOW'),
    { seen: plan.coverage.seen, poolSize: plan.coverage.poolSize },
    language,
  ) ?? 'Keep building your practice history with a short set of questions.';
}

/** Neutral, localized fallback when no engine plan is available. */
export function neutralReviewRecommendation(
  preferredLanguage: string | undefined,
): EngineReviewRecommendation {
  const language = reviewLanguage(preferredLanguage);
  return {
    recommendedMode: 'practice',
    recommendationReason: renderRecommendationText(
      'recommendation.banner.defaultReason',
      {},
      language,
    ) ?? '',
    suggestions: [],
    recommendedChoice: 'practice',
  };
}

/** Fills only the fields the model is no longer allowed to author. */
export function engineReviewRecommendation(
  plan: RecommendationPlan,
  preferredLanguage: string | undefined,
): EngineReviewRecommendation {
  const language = reviewLanguage(preferredLanguage);
  const actions = [plan.primary, ...plan.secondary];
  const modeAction = actions.map(action => ({ action, mode: practiceOrStudy(action) }))
    .find(entry => entry.mode !== null);
  const recommendedMode = modeAction?.mode
    ?? (plan.sessionPlan.mode === 'study' ? 'study' : 'practice');
  const sourceReasons = plan.primary.reasons.length > 0
    ? plan.primary.reasons
    : modeAction?.action.reasons ?? plan.reasons;
  const rendered = sourceReasons
    .map(reason => renderReason(reason, language))
    .filter((text): text is string => Boolean(text));
  const suggestionSet = new Set<string>();
  for (const text of [rendered[0] ?? coverageFallback(plan, language), ...rendered.slice(1)]) {
    suggestionSet.add(text);
  }

  return {
    recommendedMode,
    recommendationReason: rendered[0] ?? coverageFallback(plan, language),
    suggestions: [...suggestionSet].slice(0, 3),
    recommendedChoice: choiceFor(plan.primary),
  };
}

function appFocusId(id: string, version: TestVersion): string {
  if (version === '2008' && id === 'the-1800s') return '1800s';
  if (version === '2008' && id === 'recent-american-history') return 'recent-history';
  return id;
}

/** Engine focus ids are app selector ids; titles remain server-owned. */
export function engineSuggestedFocus(
  plan: RecommendationPlan,
  version: TestVersion,
): Array<{ id: string; label: string }> {
  if (plan.sessionPlan.focus.all) return [];
  return plan.sessionPlan.focus.categoryIds.map((id) => {
    const category = getStudyCategories(version).find(entry => entry.id === id);
    return { id: appFocusId(id, version), label: category?.title ?? id };
  });
}
