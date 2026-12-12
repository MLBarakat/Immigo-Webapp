import type {
  AggregateResult,
  EnglishResult,
  GradedAnswer,
  LearnerSnapshot,
  PacingResult,
  ProfileOverrides,
  ReadinessResult,
  SettingsOverrides,
  StageId,
  Verdict,
} from '../types';

export function answer(
  itemId: string,
  createdAt: string,
  options: Partial<GradedAnswer> = {},
): GradedAnswer {
  return {
    itemId,
    createdAt,
    verdict: 'correct',
    simulationMode: 'standard',
    testVersion: '2020',
    usedHint: false,
    attemptNumber: 1,
    inputMethod: 'typed',
    reasked: false,
    sessionId: 'session-1',
    activityId: null,
    ...options,
  };
}

export function snapshot(
  profile: ProfileOverrides = {},
  settings: SettingsOverrides = {},
  gradedAnswers: GradedAnswer[] = [],
): LearnerSnapshot {
  return {
    userId: 'user-1',
    now: '2026-11-28T12:00:00.000Z',
    accountTimezone: 'UTC',
    profile: {
      learningMotivation: null,
      interviewTimeframe: null,
      selfRatedCivics: 'some',
      spokenEnglishLevel: null,
      n400FilingWindow: null,
      ageResidencyException: null,
      learningProfileUpdatedAt: '2026-11-01T00:00:00.000Z',
      onboardingStatus: null,
      preferredMode: null,
      ...profile,
    },
    settings: {
      questionBankTestVersion: null,
      settingsUpdatedAt: null,
      includeEnglishSimulation: true,
      locationState: null,
      learningGoal: null,
      weeklyTarget: null,
      ...settings,
    },
    gradedAnswers,
    mockExams: [],
    englishAnswers: [],
    sessions: [],
    activities: [],
    previousSnapshot: null,
    recentEvents: [],
    degradedReasons: [],
  };
}

export function readinessFixture(overrides: Partial<ReadinessResult> = {}): ReadinessResult {
  return {
    sufficient: true,
    probability: 0.5,
    low: 0.4,
    high: 0.6,
    label: 'building',
    minimumAnswersToEstimate: null,
    ...overrides,
  };
}

export function pacingFixture(overrides: Partial<PacingResult> = {}): PacingResult {
  return {
    timeframe: 'one_to_three_months',
    assumedDaysLeft: 60,
    urgency: 'on_pace',
    dailyTarget: 10,
    proposedWeeklyTarget: 50,
    userWeeklyTarget: null,
    projectedReadyInDays: 30,
    workload: 100,
    studyDays: 42,
    daysSinceLastActivity: 1,
    ...overrides,
  };
}

export function englishFixture(overrides: Partial<EnglishResult> = {}): EnglishResult {
  return {
    required: true,
    exemptReason: null,
    reading: 'not_assessed',
    writing: 'not_assessed',
    speaking: 'on_track',
    ...overrides,
  };
}

export function stageAggregateFixture(
  overrides: { distinctItemsSeen?: number; coverage?: number } = {},
): AggregateResult {
  return {
    overall: {
      coverage: overrides.coverage ?? 0.5,
      byStatus: {
        unseen: 64,
        learning: 16,
        shaky: 16,
        solid: 16,
        mastered: 16,
        lapsed: 0,
      },
      distinctItemsSeen: overrides.distinctItemsSeen ?? 64,
      lastActivityAt: '2026-11-27T12:00:00.000Z',
      activeDaysLast14: 5,
      answersSinceLastMock: 20,
      daysSinceLastMock: 4,
      lastMockResults: [],
    },
    categories: [],
    activity: {
      lastActivityAt: '2026-11-27T12:00:00.000Z',
      daysSinceLastActivity: 1,
      activeDaysLast14: 5,
      trailingPace: 2,
      answersSinceLastMock: 20,
      daysSinceLastMock: 4,
      activeDaysSinceLastMock: 3,
      lastModeChosen: null,
    },
  };
}

export function previousSnapshot(stage: StageId, primaryMode: 'standard' | 'practice' | 'study' = 'practice') {
  return {
    stage,
    createdAt: '2026-11-20T12:00:00.000Z',
    primaryMode,
    readiness: 0.5,
  };
}

export function verdicty(value: Verdict): Verdict {
  return value;
}
