// F-17 PLAN-REC-01 PR-06: pure engine input/output types.
// These types are shared by the recommendation engine modules. They carry
// only plain data so the engine can remain deterministic and caller-injected.

export type TestVersion = '2008' | '2020';
export type SimulationMode = 'standard' | 'practice' | 'study';
export type Verdict = 'correct' | 'partial' | 'incorrect';
export type PoolKind = 'full' | 'special_65_20';
export type ExamFormatId = TestVersion | 'special_65_20';
export type StageId = 'profile_only' | 'foundation' | 'building' | 'rehearsing' | 'ready';
export type ItemStatus = 'unseen' | 'lapsed' | 'mastered' | 'solid' | 'shaky' | 'learning';
export type CategoryStatus = 'new' | 'weak' | 'strong' | 'developing';
export type CalibrationLabel = 'aligned' | 'self_higher' | 'self_lower' | 'unknown';
export type SelfRatedCivics = 'almost_none' | 'some' | 'most' | 'nearly_all';
export type SpokenEnglishLevel = 'just_starting' | 'slow_simple' | 'conversational' | 'fluent';
export type N400FilingWindow =
  | 'before_2025_10_20'
  | 'on_or_after_2025_10_20'
  | 'not_filed'
  | 'unsure';
export type AgeResidencyException = 'exception_50_20' | 'exception_55_15' | 'special_65_20' | 'none';
export type LearningMotivation = 'pass_interview' | 'learn_civics' | 'practice_english' | 'build_confidence';
export type InterviewTimeframe = 'within_1_month' | 'one_to_three_months' | 'over_3_months' | 'awaiting_notice';
export type OnboardingStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped';
export type RecommendationEventName = 'shown' | 'accepted' | 'dismissed' | 'overridden' | 'completed';

export interface LearnerProfile {
  learningMotivation: LearningMotivation | null;
  interviewTimeframe: InterviewTimeframe | null;
  selfRatedCivics: SelfRatedCivics | null;
  spokenEnglishLevel: SpokenEnglishLevel | null;
  n400FilingWindow: N400FilingWindow | null;
  ageResidencyException: AgeResidencyException | null;
  learningProfileUpdatedAt: string | null;
  onboardingStatus: OnboardingStatus | null;
  preferredMode: SimulationMode | null;
}

export interface LearnerSettings {
  questionBankTestVersion: TestVersion | null;
  settingsUpdatedAt: string | null;
  includeEnglishSimulation: boolean | null;
  locationState: string | null;
  learningGoal: string | null;
  weeklyTarget: number | null;
}

export interface GradedAnswer {
  itemId: string;
  createdAt: string;
  verdict: Verdict;
  simulationMode: SimulationMode;
  testVersion: TestVersion;
  usedHint: boolean;
  attemptNumber: number | null;
  inputMethod: string | null;
  reasked: boolean | null;
  sessionId: string | null;
  /** Set only for answers recorded inside a tracked learning activity. */
  activityId: string | null;
}

export interface MockExam {
  id: string;
  status: 'completed' | 'in_progress';
  correctCount: number | null;
  incorrectCount: number | null;
  questionIds: string[];
  currentIndex: number | null;
  includeEnglishSimulation: boolean | null;
  readingPassed: boolean | null;
  writingPassed: boolean | null;
  reviewDecision: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface EnglishAnswer {
  section: 'reading' | 'writing';
  verdict: Verdict;
  createdAt: string;
}

export interface SessionRecord {
  id: string;
  localDate: string;
  currentMode: SimulationMode | null;
  startedAt: string;
  endedAt: string | null;
}

export interface ActivityRecord {
  id: string;
  mode: SimulationMode;
  startedAt: string;
  lastActivityAt: string | null;
  endedAt: string | null;
  outcome: 'completed' | 'exited' | 'interrupted' | null;
  /** Frozen set size; null until the set-sizing migration freezes it. */
  setSize: number | null;
  /** Frozen primary sizing reason; null until the set-size freeze. */
  setReason: ActivitySetReason | null;
  answeredCount: number;
}

/** §5.2: the reasons `computeSetPlan` can freeze on an activity. */
export type ActivitySetReason =
  | 'weekly_share'
  | 'time_cap'
  | 'pool_limit'
  | 'warmup'
  | 'new_learner'
  | 'struggling'
  | 'early_exits'
  | 'short_habit'
  | 'final_week'
  | 'bonus'
  | 'fatigue_end';

export interface PreviousSnapshot {
  stage: StageId;
  createdAt: string;
  primaryMode: SimulationMode | null;
  readiness: number | null;
}

export interface RecommendationEvent {
  actionId: string;
  actionType: string;
  event: RecommendationEventName;
  surface: string;
  createdAt: string;
  snapshotId: string | null;
}

export interface LearnerSnapshot {
  userId: string;
  now: string;
  accountTimezone: string;
  /** Account-local calendar date; optional while older callers catch up. */
  localDate?: string;
  profile: LearnerProfile;
  settings: LearnerSettings;
  gradedAnswers: GradedAnswer[];
  mockExams: MockExam[];
  englishAnswers: EnglishAnswer[];
  sessions: SessionRecord[];
  /** Most recent 20 Practice/Study activities, newest first. */
  activities: ActivityRecord[];
  previousSnapshot: PreviousSnapshot | null;
  recentEvents: RecommendationEvent[];
  degradedReasons: string[];
}

export type ProfileOverrides = Partial<LearnerProfile>;
export type SettingsOverrides = Partial<LearnerSettings>;

export interface BankItem {
  id: string;
  number: number;
  version: TestVersion;
  asterisk: boolean;
  jurisdictionDependent: boolean;
  studyCategoryId: string | null;
  topicCluster: string | null;
}

export interface BankCategory {
  id: string;
  title: string;
  firstQuestion: number;
  lastQuestion: number;
}

export interface BankDefinition {
  version: TestVersion;
  edition: string;
  items: BankItem[];
  categories: BankCategory[];
}

export interface ExamFormat {
  id: ExamFormatId;
  poolKind: PoolKind;
  label: string;
  poolSize: number;
  questionCount: number;
  passMark: number;
  earlyStopIncorrect: number;
  englishRequired: boolean;
}

export interface PoolResolution {
  version: TestVersion;
  kind: PoolKind;
  formatId: ExamFormatId;
  items: BankItem[];
  jurisdictionDependentCount: number;
  needsLocationState: boolean;
  needsTestVersionConfirmation: boolean;
  specialListUnavailable: boolean;
}

export interface Evidence {
  itemId: string;
  t: string;
  localDate: string;
  y: number;
  w: number;
  mode: SimulationMode;
  unassisted: boolean;
  sessionId: string | null;
  legacy: boolean;
}

export interface PriorBlend {
  selfMean: number;
  observedMean: number | null;
  blendWeight: number;
  mean: number;
  alpha0: number;
  beta0: number;
  distinctItemsSeen: number;
}

export interface Posterior {
  alpha: number;
  beta: number;
  mu: number;
  sigma: number;
}

export interface HalfLifeResult {
  halfLifeDays: number;
  lastSuccessAt: string | null;
  wasMastered: boolean;
  unassistedSuccesses: number;
  distinctSuccessDates: number;
}

export interface ItemState {
  itemId: string;
  status: ItemStatus;
  pKnow: number;
  sigma: number;
  dueAt: string | null;
  overdueRatio: number;
  halfLifeDays: number;
  lastSuccessAt: string | null;
  attempts: number;
  wasMastered: boolean;
  unassistedSuccesses: number;
  distinctSuccessDates: number;
}

export interface Calibration {
  gap: number | null;
  label: CalibrationLabel;
}

export interface ItemModelResult {
  items: Record<string, ItemState>;
  calibration: Calibration;
  distinctItemsSeen: number;
  prior: PriorBlend;
}

export interface ActivitySignals {
  lastActivityAt: string | null;
  daysSinceLastActivity: number | null;
  activeDaysLast14: number;
  trailingPace: number;
  answersSinceLastMock: number;
  daysSinceLastMock: number | null;
  activeDaysSinceLastMock: number;
  lastModeChosen: {
    mode: SimulationMode | null;
    startedAt: string;
    differedFromPreviousRecommendation: boolean;
  } | null;
}

export interface CategoryAggregate {
  categoryId: string;
  title: string;
  poolSize: number;
  seen: number;
  coverage: number;
  meanKnow: number;
  dueCount: number;
  statusCounts: Record<ItemStatus, number>;
  marginalGain: number | null;
  status: CategoryStatus;
}

export interface AggregateResult {
  overall: {
    coverage: number;
    byStatus: Record<ItemStatus, number>;
    distinctItemsSeen: number;
    lastActivityAt: string | null;
    activeDaysLast14: number;
    answersSinceLastMock: number;
    daysSinceLastMock: number | null;
    lastMockResults: Array<{ examId: string; thresholdReached: boolean }>;
  };
  categories: CategoryAggregate[];
  activity: ActivitySignals;
}

export type ReadinessLabel = 'starting' | 'building' | 'on_track' | 'ready';

export interface ReadinessResult {
  sufficient: boolean;
  probability: number | null;
  low: number | null;
  high: number | null;
  label: ReadinessLabel;
  minimumAnswersToEstimate: number | null;
}

export type EnglishStatus = 'exempt' | 'not_assessed' | 'needs_work' | 'on_track' | 'ready';

export interface EnglishResult {
  required: boolean;
  exemptReason: AgeResidencyException | null;
  reading: EnglishStatus;
  writing: EnglishStatus;
  speaking: EnglishStatus;
}

export type Urgency = 'relaxed' | 'on_pace' | 'behind' | 'final_week' | 'unknown';

/**
 * Plan v4 §9.3: the plain numbers behind the weekly goal. The client only
 * localises these values; it never recomputes them.
 */
export interface PacingExplain {
  unseen: number;
  weak: number;
  due: number;
  workload: number;
  timeframe: InterviewTimeframe | null;
  /** Null when there is no interview window (the default 20-a-week case). */
  studyDays: number | null;
  dailyTarget: number | null;
  weeklyTarget: number;
  /** True when no interview window is set, so the weekly goal is the default. */
  usedDefault: boolean;
}

export interface PacingResult {
  timeframe: InterviewTimeframe | null;
  assumedDaysLeft: number | null;
  urgency: Urgency;
  dailyTarget: number;
  proposedWeeklyTarget: number;
  userWeeklyTarget: number | null;
  projectedReadyInDays: number | null;
  workload: number;
  studyDays: number;
  daysSinceLastActivity: number | null;
  /** Additive optional field: the weekly-goal explainer. */
  explain?: PacingExplain;
}

export type StageOverlay = 'final_week' | 'returning';

export interface StageResult {
  id: StageId;
  enteredAt: string;
  overlays: StageOverlay[];
}

export type ReasonCode =
  | 'PROFILE_NEW_TO_CIVICS'
  | 'PROFILE_KNOWS_SOME'
  | 'PROFILE_KNOWS_MOST'
  | 'PROFILE_KNOWS_NEARLY_ALL'
  | 'PROFILE_INCOMPLETE'
  | 'GOAL_LEARN'
  | 'GOAL_CALM'
  | 'GOAL_ENGLISH'
  | 'GOAL_INTERVIEW'
  | 'TIMEFRAME_URGENT'
  | 'TIMEFRAME_STEADY'
  | 'TIMEFRAME_RELAXED'
  | 'TIMEFRAME_AWAITING_NOTICE'
  | 'TIMEFRAME_PASSED'
  | 'COVERAGE_LOW'
  | 'CATEGORY_NEW'
  | 'CATEGORY_WEAK'
  | 'ITEMS_DUE'
  | 'ITEMS_LAPSED'
  | 'READINESS_BUILDING'
  | 'READINESS_ON_TRACK'
  | 'READINESS_READY'
  | 'MOCK_DUE'
  | 'MOCK_IN_PROGRESS'
  | 'MOCK_PASSED_RECENTLY'
  | 'MOCK_BELOW_THRESHOLD_RECENTLY'
  | 'BREAK_RETURN'
  | 'FINAL_WEEK'
  | 'BEHIND_SCHEDULE'
  | 'PACE_SUGGESTION'
  | 'ENGLISH_EXEMPT'
  | 'ENGLISH_NOT_ASSESSED'
  | 'ENGLISH_NEEDS_WORK'
  | 'ENGLISH_SPEAKING_PRACTICE'
  | 'ENGLISH_SUPPORT'
  | 'SPECIAL_CONSIDERATION_65_20'
  | 'SPECIAL_LIST_UNAVAILABLE'
  | 'STATE_MISSING'
  | 'TEST_VERSION_UNSURE'
  | 'SELF_RATING_HIGHER'
  | 'SELF_RATING_LOWER'
  | 'USER_CHOICE_RESPECTED'
  | 'USER_FOCUS_RESPECTED';

export type ReasonParams = Record<string, string | number | boolean | string[] | null>;

export interface Reason {
  code: ReasonCode;
  params: ReasonParams;
}

export type ActionType =
  | 'start_mode'
  | 'review_due'
  | 'take_mock_interview'
  | 'resume_mock_interview'
  | 'practice_english'
  | 'set_location_state'
  | 'confirm_test_version'
  | 'set_weekly_target'
  | 'update_interview_timeframe'
  | 'complete_learning_profile'
  | 'special_list_unavailable';

export interface ActionParams {
  mode?: SimulationMode;
  focusCategoryIds?: string[];
  allFocusAreas?: boolean;
  questionCount?: number;
  includeEnglish?: boolean;
  examId?: string;
  section?: 'reading' | 'writing' | 'speaking';
  suggestedWeeklyTarget?: number;
}

export interface RecommendedAction {
  id: string;
  type: ActionType;
  params: ActionParams;
  titleKey: string;
  ctaKey: string;
  reasons: Reason[];
  priority: number;
  dismissible: boolean;
}

export interface FocusSelection {
  categoryIds: string[];
  all: boolean;
}

export interface SessionPlan {
  mode: SimulationMode;
  questionCount: number;
  mix: { new: number; weak: number; review: number };
  focus: FocusSelection;
}

export interface ItemQueueEntry {
  itemId: string;
  bucket: 'new' | 'weak' | 'review';
  priority: number;
}

/** Legacy-compatible mastery facts supplied to the Standard scheduler. */
export interface ExamMasterySnapshot {
  itemId: string;
  attempts: number;
  correctCount: number;
  lastSeenAt: number;
  mastered: boolean;
}

export interface ExamSelectionState {
  askedItemIds: string[];
  mastery: ExamMasterySnapshot[];
  previousMissItemIds: string[];
}

export interface SelectNextItemInput {
  plan: RecommendationPlan;
  mode: SimulationMode;
  focus?: FocusSelection;
  askedThisSessionIds: string[];
  currentItemId?: string | null;
  /** Exam id for Standard; session id for Practice. */
  seed?: string;
  examState?: ExamSelectionState;
}

export interface SelectedItem {
  itemId: string;
  bucket: 'new' | 'weak' | 'review';
  reasonCode: ReasonCode;
  cycleRestarted: boolean;
}

export interface PlanReporting {
  v: 1;
  review: {
    dueNow: number;
    reviewAgain: number;
    next7: { date: string; count: number }[];
  };
  firstTry30d: {
    eligible: number;
    clean: number;
    weekly: { weekStart: string; eligible: number; clean: number }[];
  };
  activity: { activeDaysLast14: number; daysSinceLastMock: number | null };
  simulations: {
    passMark: number;
    questionsAsked: number;
    recent: { completedAt: string; correct: number; incorrect: number; passed: boolean }[];
    mostMissed: { categoryId: string; title: string; misses: number; asked: number }[];
  } | null;
}

export interface RecommendationPlan {
  engineVersion: string;
  generatedAt: string;
  degraded: boolean;
  degradedReasons: string[];
  profile: LearnerProfile & { profileComplete: boolean };
  examFormat: {
    testVersion: TestVersion;
    poolKind: PoolKind;
    poolSize: number;
    questionsAsked: number;
    passMark: number;
    failAtIncorrect: number;
    englishRequired: boolean;
  };
  stage: StageResult;
  readiness: ReadinessResult;
  english: EnglishResult;
  coverage: {
    seen: number;
    mastered: number;
    poolSize: number;
    byStatus: Record<ItemStatus, number>;
  };
  categories: CategoryAggregate[];
  pacing: PacingResult;
  primary: RecommendedAction;
  secondary: RecommendedAction[];
  sessionPlan: SessionPlan;
  itemQueue: ItemQueueEntry[];
  items: Record<string, { status: ItemStatus; pKnow: number; dueAt: string | null }>;
  reasons: Reason[];
  calibration: {
    selfRatedPrior: number;
    measuredFirstAttemptRate: number | null;
    gap: CalibrationLabel;
  };
  /** F-08 PR-2: optional reporting summary for the left-panel Progress block. */
  reporting?: PlanReporting;
}

export interface PlanContext {
  trigger?: string;
}
