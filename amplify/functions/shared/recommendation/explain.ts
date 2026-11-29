// F-17 PLAN-REC-01 PR-07: reason/action keys and stable action ids.
// The engine emits keys and params only; it never renders user-facing text.

import { hashSeed } from '../../transcript/turn/seeded-random';
import { MAX_REASONS } from './params';
import type {
  ActionParams,
  ActionType,
  Reason,
  ReasonCode,
  RecommendedAction,
  SimulationMode,
} from './types';

export const REASON_CODES = [
  'PROFILE_NEW_TO_CIVICS',
  'PROFILE_KNOWS_SOME',
  'PROFILE_KNOWS_MOST',
  'PROFILE_KNOWS_NEARLY_ALL',
  'PROFILE_INCOMPLETE',
  'GOAL_LEARN',
  'GOAL_CALM',
  'GOAL_ENGLISH',
  'GOAL_INTERVIEW',
  'TIMEFRAME_URGENT',
  'TIMEFRAME_STEADY',
  'TIMEFRAME_RELAXED',
  'TIMEFRAME_AWAITING_NOTICE',
  'TIMEFRAME_PASSED',
  'COVERAGE_LOW',
  'CATEGORY_NEW',
  'CATEGORY_WEAK',
  'ITEMS_DUE',
  'ITEMS_LAPSED',
  'READINESS_BUILDING',
  'READINESS_ON_TRACK',
  'READINESS_READY',
  'MOCK_DUE',
  'MOCK_IN_PROGRESS',
  'MOCK_PASSED_RECENTLY',
  'MOCK_BELOW_THRESHOLD_RECENTLY',
  'BREAK_RETURN',
  'FINAL_WEEK',
  'BEHIND_SCHEDULE',
  'PACE_SUGGESTION',
  'ENGLISH_EXEMPT',
  'ENGLISH_NOT_ASSESSED',
  'ENGLISH_NEEDS_WORK',
  'ENGLISH_SPEAKING_PRACTICE',
  'ENGLISH_SUPPORT',
  'SPECIAL_CONSIDERATION_65_20',
  'SPECIAL_LIST_UNAVAILABLE',
  'STATE_MISSING',
  'TEST_VERSION_UNSURE',
  'SELF_RATING_HIGHER',
  'SELF_RATING_LOWER',
  'USER_CHOICE_RESPECTED',
  'USER_FOCUS_RESPECTED',
] as const satisfies readonly ReasonCode[];

export const ACTION_TYPES = [
  'start_mode',
  'review_due',
  'take_mock_interview',
  'resume_mock_interview',
  'practice_english',
  'set_location_state',
  'confirm_test_version',
  'set_weekly_target',
  'update_interview_timeframe',
  'complete_learning_profile',
  'special_list_unavailable',
] as const satisfies readonly ActionType[];

export function reasonKey(code: ReasonCode): string {
  return `recommendation.reason.${code}`;
}

export function actionTitleKey(type: ActionType, mode: SimulationMode | null = null): string {
  if (type === 'start_mode') {
    return `recommendation.action.start_mode.${mode ?? 'practice'}.title`;
  }
  return `recommendation.action.${type}.title`;
}

export function actionCtaKey(type: ActionType): string {
  return `recommendation.action.${type}.cta`;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function stableActionId(type: ActionType, params: ActionParams): string {
  const hash = hashSeed(stableStringify({ type, params })).toString(36);
  return `${type}:${hash}`;
}

export function makeReason(code: ReasonCode, params: Reason['params'] = {}): Reason {
  return { code, params };
}

export interface MakeActionInput {
  type: ActionType;
  params: ActionParams;
  reasons: Reason[];
  priority: number;
  dismissible: boolean;
}

export function makeAction(input: MakeActionInput): RecommendedAction {
  return {
    id: stableActionId(input.type, input.params),
    type: input.type,
    params: input.params,
    titleKey: actionTitleKey(input.type, input.params.mode ?? null),
    ctaKey: actionCtaKey(input.type),
    reasons: input.reasons.slice(0, MAX_REASONS),
    priority: input.priority,
    dismissible: input.dismissible,
  };
}
