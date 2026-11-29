import type {
  GradedAnswer,
  LearnerSnapshot,
  ProfileOverrides,
  SettingsOverrides,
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
    previousSnapshot: null,
    recentEvents: [],
    degradedReasons: [],
  };
}

export function verdicty(value: Verdict): Verdict {
  return value;
}
