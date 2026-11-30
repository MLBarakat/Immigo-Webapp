// F-17 PLAN-REC-01 PR-14b: the only bridge from a server plan to the small
// amount of text an LLM may phrase. The engine still owns the action, reason
// and focus; this module only renders them from the existing i18n catalog.

import { reasonKey } from '../../shared/recommendation/explain';
import {
  renderRecommendationText,
  renderRecommendedAction,
} from '../../shared/recommendation/io/render';
import type { RecommendationPlan } from '../../shared/recommendation/types';
import type { OnboardingLanguage } from './mode-onboarding';
import type { EnginePlanFacts } from './types';

// D-02: no readiness labels, percentages, bands or projections may be handed
// to the model as "reasons", even when the plan contains those facts for the
// right panel. The default reason stays qualitative.
const UNSAFE_REASON = /\d|%|\breadiness\b|probabilit|\bband\b|\bdays?\b/i;

function renderReason(plan: RecommendationPlan, language: OnboardingLanguage): string {
  for (const reason of plan.primary.reasons.slice(0, 3)) {
    const text = renderRecommendationText(reasonKey(reason.code), reason.params, language);
    if (text && !UNSAFE_REASON.test(text)) return text;
  }
  return renderRecommendationText('recommendation.banner.defaultReason', {}, language)
    ?? 'This matches what you have practiced so far.';
}

export function buildEnginePlanFacts(
  plan: RecommendationPlan,
  language: OnboardingLanguage,
): EnginePlanFacts | null {
  const rendered = renderRecommendedAction(plan.primary, language);
  if (!rendered) return null;
  const reason = renderReason(plan, language);

  const sentence = renderRecommendationText(
    'recommendation.banner.nextStep',
    { title: rendered.title, reason },
    language,
  ) ?? `Next step: ${rendered.title} — ${reason}`;
  const fallback = renderRecommendationText(
    'recommendation.banner.fallback',
    { title: rendered.title, reason },
    language,
  ) ?? `A good next step for you is ${rendered.title} — ${reason}`;

  return {
    nextStep: {
      title: rendered.title,
      reason,
      sentence,
      validatorToken: rendered.title,
      fallback,
    },
    focus: {
      categoryIds: plan.sessionPlan.focus.all ? [] : [...plan.sessionPlan.focus.categoryIds].slice(0, 3),
      all: plan.sessionPlan.focus.all || plan.sessionPlan.focus.categoryIds.length === 0,
    },
  };
}
