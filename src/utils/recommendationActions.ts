// F-17 PLAN-REC-01 PR-Ia: pure client mapping from a server-owned plan to the
// next-step card. The client never chooses an action or computes a recommendation;
// it only renders the plan's primary action and at most one secondary action.

import type {
  MessageAction,
  RecommendationMessageAction,
  SimulationMode,
} from '../context/conversationContextTypes';
import { recommendationProgressFromPlan } from '../services/apiClient';
import type {
  ActivityTodayProgress,
  RecommendationActionView,
  RecommendationNextSetView,
  RecommendationPlanResponse,
  RecommendationProgressView,
} from '../services/apiClient';

export type RecommendedUiIntent =
  | { kind: 'enable_english' }
  | { kind: 'open_account_settings' }
  | { kind: 'open_app_settings' }
  | { kind: 'open_learning_goals' }
  | { kind: 'close_actions' };

const SAFE_KEY_PREFIX = 'recommendation.action.';

function isSimulationMode(value: unknown): value is SimulationMode {
  return value === 'standard' || value === 'practice' || value === 'study';
}

/**
 * F-17 PR-G2: the recommended mode comes only from the server's primary action.
 * A missing or malformed plan yields no preselection on the client.
 */
export function recommendedModeFromPlan(
  response: RecommendationPlanResponse | null | undefined,
): SimulationMode | null {
  const primary = response?.engineMode === 'on' ? response.plan?.primary : undefined;
  return primary?.type === 'start_mode' && isSimulationMode(primary.params.mode)
    ? primary.params.mode
    : null;
}

/** Server keys are data; only the known i18n namespace may be looked up. */
function safeKey(raw: string | undefined, fallback: string): string {
  return raw && raw.startsWith(SAFE_KEY_PREFIX) ? raw : fallback;
}

export function recommendationTitleKey(action: RecommendationActionView): string {
  const mode = action.params?.mode;
  if (action.type === 'start_mode' && (mode === 'standard' || mode === 'practice' || mode === 'study')) {
    return `recommendation.action.start_mode.${mode}.title`;
  }
  return `recommendation.action.${action.type}.title`;
}

export function recommendationCtaKey(action: RecommendationActionView): string {
  return `recommendation.action.${action.type}.cta`;
}

export function toRecommendationMessageAction(
  action: RecommendationActionView,
  snapshotId: string | null,
  variant: 'primary' | 'secondary',
  translate: (key: string) => string,
): RecommendationMessageAction {
  const titleKey = safeKey(action.titleKey, recommendationTitleKey(action));
  const ctaKey = safeKey(action.ctaKey, recommendationCtaKey(action));
  return {
    kind: 'recommendation',
    actionId: action.id,
    actionType: action.type,
    params: { ...action.params },
    titleKey,
    ctaKey,
    reasons: (action.reasons ?? []).map(reason => ({
      code: reason.code,
      params: { ...reason.params },
    })),
    snapshotId,
    label: translate(ctaKey),
    variant,
  };
}

/**
 * Builds the welcome-card actions only when the server reports `on`. Off and
 * No actions are built when the engine is off.
 */
export function buildRecommendedActions(
  response: RecommendationPlanResponse | null | undefined,
  translate: (key: string) => string,
): RecommendationMessageAction[] {
  if (!response || response.engineMode !== 'on') return [];
  const primary = response.plan?.primary;
  if (!primary || typeof primary.id !== 'string' || typeof primary.type !== 'string') return [];
  const snapshotId = typeof response.snapshotId === 'string' ? response.snapshotId : null;
  const actions: RecommendationMessageAction[] = [
    toRecommendationMessageAction(primary, snapshotId, 'primary', translate),
  ];
  const secondary = response.plan?.secondary?.[0];
  if (secondary && typeof secondary.id === 'string' && typeof secondary.type === 'string') {
    actions.push(toRecommendationMessageAction(secondary, snapshotId, 'secondary', translate));
  }
  return actions;
}

export interface RecommendationPanelState extends RecommendationProgressView {
  engineVersion: string;
  generatedAt: string;
  degraded: boolean;
  snapshotId: string | null;
  primaryAction: RecommendationMessageAction | null;
  /** Plan v4 §9.1: the engine's secondary actions, capped at two. */
  secondaryActions: readonly RecommendationMessageAction[];
  /** Plan v4 §9.1: the server's next set (size and time) for the preview. */
  nextSet?: RecommendationNextSetView | null;
  /** Plan v4 §9.3: today's answered count and daily budget. */
  todayProgress?: ActivityTodayProgress | null;
}

/**
 * F-17 PR-Ib: the right panel consumes the same server plan as the card. No
 * progress facts are synthesized here, and an off engine gets null so the
 * legacy panel stays untouched.
 */
export function buildRecommendationPanel(
  response: RecommendationPlanResponse | null | undefined,
  translate: (key: string) => string,
): RecommendationPanelState | null {
  if (!response || response.engineMode !== 'on') return null;
  const progress = recommendationProgressFromPlan(response.plan);
  if (!progress) return null;
  const snapshotId = typeof response.snapshotId === 'string' ? response.snapshotId : null;
  const [primaryAction] = buildRecommendedActions(response, translate);
  const secondaryActions = (response.plan.secondary ?? [])
    .filter(action => typeof action.id === 'string' && typeof action.type === 'string')
    .slice(0, 2)
    .map(action => toRecommendationMessageAction(action, snapshotId, 'secondary', translate));
  return {
    ...progress,
    engineVersion: response.plan.engineVersion,
    generatedAt: response.plan.generatedAt,
    degraded: response.plan.degraded,
    snapshotId,
    primaryAction: primaryAction ?? null,
    secondaryActions,
    ...(response.nextSet ? { nextSet: response.nextSet } : {}),
    ...(response.todayProgress ? { todayProgress: response.todayProgress } : {}),
  };
}

export function modeFromRecommendedAction(action: RecommendationMessageAction): SimulationMode {
  const mode = action.params?.mode;
  return mode === 'standard' || mode === 'study' ? mode : 'practice';
}

export function focusFromRecommendedAction(
  action: RecommendationMessageAction,
): { focusIds: string[]; allFocusAreas: boolean } {
  const raw = action.params?.focusCategoryIds;
  const focusIds = Array.isArray(raw)
    ? raw.filter((entry): entry is string => typeof entry === 'string')
    : [];
  return {
    focusIds,
    allFocusAreas: action.params?.allFocusAreas === true || focusIds.length === 0,
  };
}

/** Actions that open existing UI instead of starting a session. */
export function uiIntentForRecommendedAction(
  action: RecommendationMessageAction,
): RecommendedUiIntent | null {
  switch (action.actionType) {
    case 'practice_english': return { kind: 'enable_english' };
    case 'set_location_state': return { kind: 'open_account_settings' };
    case 'confirm_test_version': return { kind: 'open_app_settings' };
    case 'set_weekly_target': return { kind: 'open_learning_goals' };
    case 'update_interview_timeframe':
    case 'complete_learning_profile': return { kind: 'open_account_settings' };
    case 'special_list_unavailable': return { kind: 'close_actions' };
    default: return null;
  }
}

export function isRecommendationAction(action: MessageAction): action is RecommendationMessageAction {
  return action.kind === 'recommendation';
}
