// F-17 PLAN-REC-01 PR-07: candidate rules, priorities, cooldowns and selection.

import { expandCategoryIds } from './bankAdapter';
import { decideOnboardingMode, isProfileComplete } from './onboardingTable';
import { makeAction, makeReason } from './explain';
import {
  BEHIND_MULTIPLIER,
  CHOICE_RESPECT_DAYS,
  COOLDOWN_HOURS,
  FOCUS_MAX_CATEGORIES,
  FINAL_WEEK_MULTIPLIER,
  MAX_SECONDARY,
  MOCK_RECENT_HOURS,
  RELAXED_MULTIPLIER,
  USER_FOCUS_RECENCY_DAYS,
} from './params';
import { diffDays, toMillis } from './time';
import type {
  ActionParams,
  AggregateResult,
  EnglishResult,
  ExamFormat,
  FocusSelection,
  ItemModelResult,
  LearnerSnapshot,
  PacingResult,
  PoolResolution,
  ReadinessResult,
  Reason,
  RecommendedAction,
  SessionPlan,
  SimulationMode,
  StageResult,
} from './types';

export interface PolicyInput {
  snapshot: LearnerSnapshot;
  pool: PoolResolution;
  format: ExamFormat;
  aggregate: AggregateResult;
  model: ItemModelResult;
  readiness: ReadinessResult;
  english: EnglishResult;
  pacing: PacingResult;
  stage: StageResult;
  nextItemIds?: string[];
}

export interface PolicyResult {
  primary: RecommendedAction;
  secondary: RecommendedAction[];
  sessionPlan: SessionPlan;
  focus: FocusSelection;
  reasons: Reason[];
}

interface FocusResult {
  focus: FocusSelection;
  userFocusRespected: boolean;
}

function daysBetween(from: string, to: string): number {
  return diffDays(from, to);
}

function withinDays(iso: string, now: string, days: number): boolean {
  return daysBetween(iso, now) <= days;
}

function latestCompletedMock(snapshot: LearnerSnapshot) {
  return snapshot.mockExams
    .filter((exam) => exam.status === 'completed' && exam.completedAt !== null)
    .sort((left, right) => toMillis(right.completedAt ?? right.createdAt) - toMillis(left.completedAt ?? left.createdAt))[0];
}

function hasMockWithinHours(snapshot: LearnerSnapshot, hours: number): boolean {
  const latest = latestCompletedMock(snapshot);
  if (!latest?.completedAt) return false;
  return (toMillis(snapshot.now) - toMillis(latest.completedAt)) / (60 * 60 * 1000) < hours;
}

function latestInProgressMock(snapshot: LearnerSnapshot) {
  return snapshot.mockExams
    .filter((exam) => exam.status === 'in_progress' && withinDays(exam.createdAt, snapshot.now, 14))
    .sort((left, right) => toMillis(right.createdAt) - toMillis(left.createdAt))[0];
}

function dueCount(input: PolicyInput): number {
  return Object.values(input.model.items).filter((state) => state.overdueRatio > 0).length;
}

function lapsedCount(input: PolicyInput): number {
  return Object.values(input.model.items).filter((state) => state.status === 'lapsed').length;
}

function calibrationReason(input: PolicyInput): Reason | null {
  if (input.model.calibration.label === 'self_higher') return makeReason('SELF_RATING_HIGHER');
  if (input.model.calibration.label === 'self_lower') return makeReason('SELF_RATING_LOWER');
  return null;
}

function withCalibration(input: PolicyInput, reasons: Reason[]): Reason[] {
  const reason = calibrationReason(input);
  return reason ? [...reasons, reason] : reasons;
}

function focusCategories(input: PolicyInput, stageId: string): FocusResult {
  const saved = input.snapshot.settings.learningGoal;
  if (saved && input.snapshot.settings.settingsUpdatedAt
    && withinDays(input.snapshot.settings.settingsUpdatedAt, input.snapshot.now, USER_FOCUS_RECENCY_DAYS)) {
    const ids = new Set<string>();
    for (const chunk of saved.split(';')) {
      for (const id of expandCategoryIds(chunk, input.pool.version)) ids.add(id);
    }
    if (ids.size > 0) {
      return { focus: { categoryIds: [...ids], all: false }, userFocusRespected: true };
    }
  }

  if (input.stage.id === 'profile_only' || stageId === 'profile_only') {
    return { focus: { categoryIds: [], all: true }, userFocusRespected: false };
  }

  const usable = input.aggregate.categories.filter((category) => category.poolSize > 0);
  if (usable.length === 0) {
    return { focus: { categoryIds: [], all: true }, userFocusRespected: false };
  }
  const everyStrong = usable.every((category) => category.status === 'strong');
  if (everyStrong) {
    return { focus: { categoryIds: [], all: true }, userFocusRespected: false };
  }

  const ordered = input.stage.id === 'foundation'
    ? [...usable].sort((left, right) => left.coverage - right.coverage || left.categoryId.localeCompare(right.categoryId))
    : [...usable]
      .filter((category) => category.status !== 'strong')
      .sort((left, right) =>
        (right.marginalGain ?? 0) - (left.marginalGain ?? 0)
        || left.coverage - right.coverage
        || left.categoryId.localeCompare(right.categoryId));
  return {
    focus: {
      categoryIds: ordered.slice(0, FOCUS_MAX_CATEGORIES).map((category) => category.categoryId),
      all: false,
    },
    userFocusRespected: false,
  };
}

function sessionMix(stageId: string, overlays: readonly string[]): SessionPlan['mix'] {
  if (overlays.includes('returning') || overlays.includes('final_week')) {
    return { new: 0, weak: 0.4, review: 0.6 };
  }
  switch (stageId) {
    case 'foundation':
    case 'profile_only':
      return { new: 0.7, weak: 0.2, review: 0.1 };
    case 'building':
      return { new: 0.4, weak: 0.4, review: 0.2 };
    case 'rehearsing':
      return { new: 0.2, weak: 0.5, review: 0.3 };
    case 'ready':
      return { new: 0.1, weak: 0.3, review: 0.6 };
    default:
      return { new: 0.7, weak: 0.2, review: 0.1 };
  }
}

function sessionQuestionCount(input: PolicyInput, mode: SimulationMode, stageId: string): number {
  if (mode === 'standard') return input.format.questionCount;
  if (input.stage.overlays.includes('returning') || input.stage.overlays.includes('final_week')) return 10;
  switch (stageId) {
    case 'building':
    case 'rehearsing':
      return 15;
    default:
      return 10;
  }
}

function actionParams(_input: PolicyInput, mode: SimulationMode, focus: FocusSelection, questionCount: number): ActionParams {
  if (mode === 'standard') {
    return { mode, allFocusAreas: true, focusCategoryIds: [], questionCount };
  }
  return { mode, allFocusAreas: focus.all, focusCategoryIds: focus.categoryIds, questionCount };
}

function learningMultiplier(input: PolicyInput): number {
  if (input.pacing.urgency === 'behind') return BEHIND_MULTIPLIER;
  if (input.pacing.urgency === 'final_week') return FINAL_WEEK_MULTIPLIER;
  if (input.pacing.urgency === 'relaxed') return RELAXED_MULTIPLIER;
  return 1;
}

function baseStartAction(
  input: PolicyInput,
  mode: SimulationMode,
  priority: number,
  reasons: Reason[],
): RecommendedAction {
  const focus = focusCategories(input, input.stage.id);
  const questionCount = sessionQuestionCount(input, mode, input.stage.id);
  const actionReasons = focus.userFocusRespected
    ? [...reasons, makeReason('USER_FOCUS_RESPECTED')]
    : reasons;
  return makeAction({
    type: 'start_mode',
    params: actionParams(input, mode, focus.focus, questionCount),
    reasons: actionReasons,
    priority: priority * learningMultiplier(input),
    dismissible: true,
  });
}

function reviewAction(
  input: PolicyInput,
  priority: number,
  questionCount: number,
  reasons: Reason[],
  allFocusAreas: boolean = false,
): RecommendedAction {
  const focus: FocusResult = allFocusAreas
    ? { focus: { categoryIds: [], all: true }, userFocusRespected: false }
    : focusCategories(input, input.stage.id);
  return makeAction({
    type: 'review_due',
    params: { mode: 'practice', questionCount, allFocusAreas, focusCategoryIds: focus.focus.categoryIds },
    reasons: focus.userFocusRespected ? [...reasons, makeReason('USER_FOCUS_RESPECTED')] : reasons,
    priority: priority * learningMultiplier(input),
    dismissible: true,
  });
}

function mockAction(input: PolicyInput, priority: number, reasons: Reason[]): RecommendedAction {
  return makeAction({
    type: 'take_mock_interview',
    params: { includeEnglish: input.english.required },
    reasons,
    priority: priority * learningMultiplier(input),
    dismissible: true,
  });
}

function englishPracticeAction(_input: PolicyInput, section: 'reading' | 'writing', reason: Reason): RecommendedAction {
  return makeAction({
    type: 'practice_english',
    params: { section },
    reasons: [reason],
    priority: 480,
    dismissible: true,
  });
}

function p40Action(input: PolicyInput): RecommendedAction {
  const wantsStudy = input.snapshot.profile.learningMotivation === 'learn_civics'
    || input.snapshot.profile.selfRatedCivics === 'almost_none';
  const mode: SimulationMode = wantsStudy && input.pacing.urgency !== 'behind' ? 'study' : 'practice';
  const focus = focusCategories(input, 'foundation');
  const reasons: Reason[] = [
    makeReason('COVERAGE_LOW', {
      seen: input.aggregate.overall.distinctItemsSeen,
      poolSize: input.pool.items.length,
    }),
  ];
  const converted = mode === 'practice' && wantsStudy;
  if (converted) reasons.push(makeReason('BEHIND_SCHEDULE', {
    days: input.pacing.projectedReadyInDays !== null && input.pacing.assumedDaysLeft !== null
      ? Math.max(0, input.pacing.projectedReadyInDays - input.pacing.assumedDaysLeft)
      : null,
  }));
  if (input.snapshot.profile.learningMotivation === 'learn_civics') reasons.push(makeReason('GOAL_LEARN'));
  if (!converted && focus.focus.categoryIds.length > 0) {
    reasons.push(makeReason('CATEGORY_NEW', { categoryIds: focus.focus.categoryIds }));
  }
  if (input.snapshot.profile.selfRatedCivics === 'almost_none') reasons.push(makeReason('PROFILE_NEW_TO_CIVICS'));
  return makeAction({
    type: 'start_mode',
    params: actionParams(input, mode, focus.focus, 10),
    reasons: withCalibration(input, focus.userFocusRespected ? [...reasons, makeReason('USER_FOCUS_RESPECTED')] : reasons),
    priority: 650 * learningMultiplier(input),
    dismissible: true,
  });
}

function p50Action(input: PolicyInput): RecommendedAction {
  const focus = focusCategories(input, 'building');
  const reasons = [makeReason('READINESS_BUILDING')];
  if (focus.focus.categoryIds.length > 0) {
    reasons.push(makeReason('CATEGORY_WEAK', { categoryIds: focus.focus.categoryIds }));
  }
  return makeAction({
    type: 'start_mode',
    params: actionParams(input, 'practice', focus.focus, 15),
    reasons: withCalibration(input, focus.userFocusRespected ? [...reasons, makeReason('USER_FOCUS_RESPECTED')] : reasons),
    priority: 600 * learningMultiplier(input),
    dismissible: true,
  });
}

function p60Action(input: PolicyInput): RecommendedAction {
  const confidence = input.snapshot.profile.learningMotivation === 'build_confidence';
  const activeDays = input.aggregate.activity.activeDaysSinceLastMock;
  const answers = input.aggregate.activity.answersSinceLastMock;
  const needsMock = latestCompletedMock(input.snapshot) === undefined
    || activeDays >= (confidence ? 2 : 3)
    || answers >= (confidence ? 30 : 40);
  if (needsMock) {
    return mockAction(input, 620, [makeReason('MOCK_DUE')]);
  }
  const focus = focusCategories(input, 'rehearsing');
  return makeAction({
    type: 'start_mode',
    params: actionParams(input, 'practice', focus.focus, 15),
    reasons: [makeReason('READINESS_ON_TRACK')],
    priority: 600 * learningMultiplier(input),
    dismissible: true,
  });
}

function p70Action(input: PolicyInput): RecommendedAction {
  const latest = latestCompletedMock(input.snapshot);
  if (!latest?.completedAt || daysBetween(latest.completedAt, input.snapshot.now) > 7) {
    return mockAction(input, 560, [makeReason('READINESS_READY'), makeReason('MOCK_DUE')]);
  }
  return reviewAction(input, 540, 10, [
    makeReason('READINESS_READY'),
    makeReason('MOCK_PASSED_RECENTLY'),
  ], true);
}

function p80Action(input: PolicyInput): RecommendedAction | null {
  if (!input.english.required) return null;
  if (input.stage.id !== 'building' && input.stage.id !== 'rehearsing' && input.stage.id !== 'ready'
    && input.snapshot.profile.learningMotivation !== 'practice_english') {
    return null;
  }
  const section = input.english.reading === 'needs_work' || input.english.reading === 'not_assessed'
    ? 'reading' as const
    : input.english.writing === 'needs_work' || input.english.writing === 'not_assessed'
      ? 'writing' as const
      : null;
  if (section === null) return null;
  const status = section === 'reading' ? input.english.reading : input.english.writing;
  return englishPracticeAction(
    input,
    section,
    status === 'not_assessed'
      ? makeReason('ENGLISH_NOT_ASSESSED', { section })
      : makeReason('ENGLISH_NEEDS_WORK', { section }),
  );
}

function p90Priority(input: PolicyInput): number {
  const next = input.nextItemIds ?? [];
  const itemById = new Map(input.pool.items.map((item) => [item.id, item]));
  const relevant = next.slice(0, 3).some((itemId) => itemById.get(itemId)?.jurisdictionDependent === true);
  return input.stage.id !== 'profile_only' && relevant ? 750 : 450;
}

function candidateActions(input: PolicyInput): Array<{ action: RecommendedAction; rule: number }> {
  const actions: Array<{ action: RecommendedAction; rule: number }> = [];
  const push = (rule: number, action: RecommendedAction): void => {
    actions.push({ rule, action });
  };

  const inProgress = latestInProgressMock(input.snapshot);
  if (inProgress) {
    push(10, makeAction({
      type: 'resume_mock_interview',
      params: { examId: inProgress.id },
      reasons: [makeReason('MOCK_IN_PROGRESS')],
      priority: 900,
      dismissible: false,
    }));
  }

  if (input.pacing.urgency === 'final_week') {
    if (!hasMockWithinHours(input.snapshot, MOCK_RECENT_HOURS)) {
      push(20, mockAction(input, 850, [makeReason('FINAL_WEEK')]));
    } else {
      push(20, reviewAction(input, 840, 15, [
        makeReason('FINAL_WEEK'),
        makeReason('ITEMS_DUE', { count: dueCount(input) }),
      ], true));
    }
  }

  if (input.stage.overlays.includes('returning')) {
    push(30, reviewAction(input, 820, 10, [
      makeReason('BREAK_RETURN'),
      makeReason('ITEMS_DUE', { count: dueCount(input) }),
      makeReason('ITEMS_LAPSED', { count: lapsedCount(input) }),
    ], false));
  }

  if (input.stage.id === 'profile_only') {
    const decision = decideOnboardingMode(input.snapshot, {
      pool: input.pool,
      english: input.english,
      pacing: input.pacing,
    });
    const focus: FocusSelection = { categoryIds: [], all: true };
    push(35, makeAction({
      type: 'start_mode',
      params: actionParams(input, decision.mode, focus, sessionQuestionCount(input, decision.mode, 'profile_only')),
      reasons: decision.reasons,
      priority: 700,
      dismissible: true,
    }));
  } else if (input.stage.id === 'foundation') {
    push(40, p40Action(input));
  } else if (input.stage.id === 'building') {
    push(50, p50Action(input));
  } else if (input.stage.id === 'rehearsing') {
    push(60, p60Action(input));
  } else if (input.stage.id === 'ready') {
    push(70, p70Action(input));
  }

  const english = p80Action(input);
  if (english) push(80, english);

  if (input.english.speaking === 'needs_work'
    && input.snapshot.profile.learningMotivation === 'practice_english') {
    const focus = focusCategories(input, input.stage.id);
    push(85, makeAction({
      type: 'start_mode',
      params: actionParams(input, 'practice', focus.focus, sessionQuestionCount(input, 'practice', input.stage.id)),
      reasons: [makeReason('ENGLISH_SPEAKING_PRACTICE')],
      priority: 470 * learningMultiplier(input),
      dismissible: true,
    }));
  }

  if (input.snapshot.settings.locationState === null && input.pool.jurisdictionDependentCount > 0) {
    push(90, makeAction({
      type: 'set_location_state',
      params: {},
      reasons: [makeReason('STATE_MISSING', { dependentItems: input.pool.jurisdictionDependentCount })],
      priority: p90Priority(input),
      dismissible: true,
    }));
  }

  if (input.snapshot.profile.n400FilingWindow === 'unsure') {
    push(91, makeAction({
      type: 'confirm_test_version',
      params: {},
      reasons: [makeReason('TEST_VERSION_UNSURE')],
      priority: 440,
      dismissible: true,
    }));
  }

  if (input.pacing.assumedDaysLeft !== null && input.pacing.assumedDaysLeft <= 0) {
    push(92, makeAction({
      type: 'update_interview_timeframe',
      params: {},
      reasons: [makeReason('TIMEFRAME_PASSED', { timeframe: input.pacing.timeframe })],
      priority: 430,
      dismissible: true,
    }));
  }

  if (input.snapshot.settings.weeklyTarget === null && input.stage.id !== 'profile_only') {
    push(93, makeAction({
      type: 'set_weekly_target',
      params: { suggestedWeeklyTarget: input.pacing.proposedWeeklyTarget },
      reasons: [makeReason('PACE_SUGGESTION', { suggestedWeeklyTarget: input.pacing.proposedWeeklyTarget })],
      priority: 300,
      dismissible: true,
    }));
  }

  if (!isProfileComplete(input.snapshot.profile)) {
    push(94, makeAction({
      type: 'complete_learning_profile',
      params: {},
      reasons: [makeReason('PROFILE_INCOMPLETE')],
      priority: 420,
      dismissible: true,
    }));
  }

  if (input.snapshot.profile.ageResidencyException === 'special_65_20'
    && input.pool.specialListUnavailable) {
    push(95, makeAction({
      type: 'special_list_unavailable',
      params: {},
      reasons: [makeReason('SPECIAL_LIST_UNAVAILABLE')],
      priority: 410,
      dismissible: false,
    }));
  }

  return actions;
}

function cooldownAllows(input: PolicyInput, action: RecommendedAction): boolean {
  const dismissed = input.snapshot.recentEvents.filter((event) =>
    event.event === 'dismissed'
    && event.actionType === action.type
    && withinDays(event.createdAt, input.snapshot.now, COOLDOWN_HOURS / 24));
  if (dismissed.length === 0) return true;
  const stageChanged = input.snapshot.previousSnapshot !== null
    && input.snapshot.previousSnapshot.stage !== input.stage.id;
  const urgencyEscalated = input.pacing.urgency === 'behind' || input.pacing.urgency === 'final_week';
  return stageChanged || urgencyEscalated;
}

export function evaluatePolicyCandidates(input: PolicyInput): RecommendedAction[] {
  return candidateActions(input)
    .sort((left, right) => right.action.priority - left.action.priority || left.rule - right.rule)
    .map((entry) => entry.action)
    .filter((action) => cooldownAllows(input, action));
}

function choiceRespectAction(input: PolicyInput, mode: SimulationMode): RecommendedAction {
  const focus = focusCategories(input, input.stage.id);
  return makeAction({
    type: 'start_mode',
    params: actionParams(input, mode, focus.focus, sessionQuestionCount(input, mode, input.stage.id)),
    reasons: [makeReason('USER_CHOICE_RESPECTED', { mode })],
    priority: 1000,
    dismissible: true,
  });
}

function chosenMode(input: PolicyInput): SimulationMode | null {
  const latest = [...input.snapshot.sessions]
    .sort((left, right) => toMillis(right.startedAt) - toMillis(left.startedAt))[0];
  if (latest?.currentMode && withinDays(latest.startedAt, input.snapshot.now, CHOICE_RESPECT_DAYS)) {
    return latest.currentMode;
  }
  const overridden = input.snapshot.recentEvents.some((event) =>
    event.event === 'overridden'
    && withinDays(event.createdAt, input.snapshot.now, CHOICE_RESPECT_DAYS));
  return overridden ? input.snapshot.profile.preferredMode : null;
}

function choiceRespectApplies(input: PolicyInput): boolean {
  if (input.snapshot.previousSnapshot === null) return false;
  if (input.snapshot.previousSnapshot.stage !== input.stage.id) return false;
  if (input.pacing.urgency === 'behind' || input.pacing.urgency === 'final_week') return false;
  const completedSince = input.snapshot.mockExams.some((exam) =>
    exam.status === 'completed'
    && exam.completedAt !== null
    && toMillis(exam.completedAt) > toMillis(input.snapshot.previousSnapshot?.createdAt ?? exam.completedAt));
  if (completedSince) return false;
  const mode = chosenMode(input);
  return mode !== null && mode !== input.snapshot.previousSnapshot.primaryMode;
}

function flipFlopApplies(input: PolicyInput, primary: RecommendedAction): boolean {
  const previous = input.snapshot.previousSnapshot;
  if (!previous?.primaryMode || !primary.params.mode) return false;
  if (primary.params.mode === previous.primaryMode) return false;
  if (previous.stage !== input.stage.id) return false;
  if (input.pacing.urgency === 'behind' || input.pacing.urgency === 'final_week') return false;
  return !input.snapshot.mockExams.some((exam) =>
    exam.status === 'completed'
    && exam.completedAt !== null
    && toMillis(exam.completedAt) > toMillis(previous.createdAt));
}

function keepPreviousMode(input: PolicyInput, primary: RecommendedAction, previousMode: SimulationMode): RecommendedAction {
  const focus = focusCategories(input, input.stage.id);
  return makeAction({
    type: 'start_mode',
    params: actionParams(input, previousMode, focus.focus, sessionQuestionCount(input, previousMode, input.stage.id)),
    reasons: primary.reasons,
    priority: primary.priority,
    dismissible: true,
  });
}

function sessionFor(input: PolicyInput, primary: RecommendedAction): SessionPlan {
  const mode: SimulationMode = primary.type === 'review_due'
    ? 'practice'
    : primary.type === 'start_mode'
      ? primary.params.mode ?? 'practice'
      : 'standard';
  const questionCount = primary.params.questionCount
    ?? (mode === 'standard' ? input.format.questionCount : sessionQuestionCount(input, mode, input.stage.id));
  const focus: FocusSelection = primary.params.allFocusAreas === true
    ? { categoryIds: [], all: true }
    : {
      categoryIds: primary.params.focusCategoryIds ?? [],
      all: (primary.params.focusCategoryIds ?? []).length === 0,
    };
  return {
    mode,
    questionCount,
    mix: sessionMix(input.stage.id, input.stage.overlays),
    focus,
  };
}

export function computePolicy(input: PolicyInput): PolicyResult {
  let candidates = evaluatePolicyCandidates(input);
  if (candidates.length === 0) {
    candidates = [baseStartAction(input, 'practice', 0, [makeReason('COVERAGE_LOW', {
      seen: input.aggregate.overall.distinctItemsSeen,
      poolSize: input.pool.items.length,
    })])];
  }

  let primary = candidates[0];
  if (!primary) throw new Error('Policy produced no primary action.');
  if (choiceRespectApplies(input)) {
    const mode = chosenMode(input);
    if (mode) {
      const respected = choiceRespectAction(input, mode);
      if (cooldownAllows(input, respected)) primary = respected;
    }
  } else if (flipFlopApplies(input, primary) && input.snapshot.previousSnapshot?.primaryMode) {
    const kept = keepPreviousMode(input, primary, input.snapshot.previousSnapshot.primaryMode);
    if (cooldownAllows(input, kept)) primary = kept;
  }

  const secondary: RecommendedAction[] = [];
  for (const action of candidates) {
    if (secondary.length >= MAX_SECONDARY) break;
    if (action.type === primary.type) continue;
    if (secondary.some((entry) => entry.type === action.type)) continue;
    secondary.push(action);
  }

  const sessionPlan = sessionFor(input, primary);
  const reasons: Reason[] = [];
  for (const action of [primary, ...secondary]) {
    for (const reason of action.reasons) {
      if (!reasons.some((entry) => entry.code === reason.code)) reasons.push(reason);
    }
  }

  return {
    primary,
    secondary,
    sessionPlan,
    focus: sessionPlan.focus,
    reasons,
  };
}
