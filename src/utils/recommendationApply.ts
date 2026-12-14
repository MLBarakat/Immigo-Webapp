// Plan v4 §7/§9.1: the one place that turns a recommended action into the
// settings PATCH. App applies it; the right panel previews it. Because both
// call this pure function, the "Saved when you start" rows cannot drift from
// what is actually written.

import type { RecommendationMessageAction } from '../context/conversationContextTypes';
import type { TestVersion } from '../services/sessionEvaluationService';
import type { UserSettings } from '../types/settings';
import { serializeLearningGoal } from '../constants/focusCategories';

export type RecommendationSettingsPatch = Pick<
  Partial<UserSettings>,
  'preferred_mode' | 'learning_goal' | 'include_english_simulation' | 'weekly_graded_answer_target'
>;

export interface RecommendationSettingsSource {
  preferred_mode?: UserSettings['preferred_mode'];
  learning_goal?: UserSettings['learning_goal'];
  include_english_simulation?: UserSettings['include_english_simulation'];
  weekly_graded_answer_target?: UserSettings['weekly_graded_answer_target'];
}

/**
 * Only settings that actually change are returned, so the preview shows the
 * same rows as the PATCH body and an unchanged setting is never rewritten.
 */
export function buildRecommendationSettingsPatch(
  action: Pick<RecommendationMessageAction, 'actionType' | 'params'>,
  settings: RecommendationSettingsSource,
  testVersion: TestVersion,
): RecommendationSettingsPatch {
  const params = action.params ?? {};
  const proposed: RecommendationSettingsPatch = {};
  if ((params.mode === 'standard' || params.mode === 'practice' || params.mode === 'study')
    && params.mode !== settings.preferred_mode) {
    proposed.preferred_mode = params.mode;
  }
  if (params.mode !== 'standard' && Array.isArray(params.focusCategoryIds)) {
    const goal = serializeLearningGoal(
      params.focusCategoryIds.filter((id): id is string => typeof id === 'string'),
      '',
      testVersion,
      params.allFocusAreas === true,
    ).trim() || null;
    if (goal !== settings.learning_goal) proposed.learning_goal = goal;
  }
  if (typeof params.includeEnglish === 'boolean'
    && params.includeEnglish !== settings.include_english_simulation) {
    proposed.include_english_simulation = params.includeEnglish;
  }
  if (action.actionType === 'set_weekly_target'
    && typeof params.suggestedWeeklyTarget === 'number'
    && params.suggestedWeeklyTarget !== settings.weekly_graded_answer_target) {
    proposed.weekly_graded_answer_target = params.suggestedWeeklyTarget;
  }
  return proposed;
}
