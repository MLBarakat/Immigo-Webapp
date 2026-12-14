// PR-3 fixtures: the three owner-approved Progress states (active, week 1,
// new learner) expressed as report facts and plan reporting blocks. Numbers
// come from docs/plans/assets/Progress_Section_Mockup.html.
import type { RecommendationPanelState } from '../../src/utils/recommendationActions';
import type { ReportFactsV1 } from '../../src/types/reportFacts';
import type { LiveSessionStats } from '../../src/services/liveProgressService';

const dates = [
  '2026-11-25',
  '2026-11-26',
  '2026-11-27',
  '2026-11-28',
  '2026-11-29',
  '2026-11-30',
  '2026-12-01',
  '2026-12-02',
  '2026-12-03',
  '2026-12-04',
  '2026-12-05',
  '2026-12-06',
  '2026-12-07',
  '2026-12-08',
] as const;

const next7 = [
  { date: '2026-12-08', count: 9 },
  { date: '2026-12-09', count: 4 },
  { date: '2026-12-10', count: 2 },
  { date: '2026-12-11', count: 0 },
  { date: '2026-12-12', count: 3 },
  { date: '2026-12-13', count: 1 },
  { date: '2026-12-14', count: 2 },
];

const activeRecent = [
  { completedAt: '2026-11-14T12:00:00.000Z', correct: 5, incorrect: 5, passed: false },
  { completedAt: '2026-11-21T12:00:00.000Z', correct: 7, incorrect: 3, passed: true },
  { completedAt: '2026-11-28T12:00:00.000Z', correct: 6, incorrect: 4, passed: true },
  { completedAt: '2026-12-03T12:00:00.000Z', correct: 8, incorrect: 2, passed: true },
  { completedAt: '2026-12-08T12:00:00.000Z', correct: 9, incorrect: 1, passed: true },
];

const activeJourney = [
  { weekStart: '2026-11-10', notStarted: 118, learning: 8, strong: 2, reviewAgain: 0, poolSize: 128 },
  { weekStart: '2026-11-17', notStarted: 96, learning: 22, strong: 9, reviewAgain: 1, poolSize: 128 },
  { weekStart: '2026-11-24', notStarted: 80, learning: 27, strong: 19, reviewAgain: 2, poolSize: 128 },
  { weekStart: '2026-12-01', notStarted: 70, learning: 28, strong: 26, reviewAgain: 4, poolSize: 128 },
  { weekStart: '2026-12-08', notStarted: 67, learning: 25, strong: 34, reviewAgain: 2, poolSize: 128 },
];

export const activeFacts: ReportFactsV1 = {
  v: 1,
  generatedAt: '2026-12-08T18:00:00.000Z',
  accountDate: '2026-12-08',
  timezone: 'UTC',
  language: 'en-US',
  testVersion: '2020',
  engineMode: 'on',
  today: {
    answered: 14,
    correct: 10,
    partial: 2,
    incorrect: 2,
    byMode: [{ mode: 'standard', answered: 14, correct: 10 }],
    firstTry: { eligible: 14, clean: 10 },
  },
  last14Days: dates.map((date, index) => ({
    date,
    correct: index % 3 === 0 ? 4 : 2,
    partial: index % 4 === 0 ? 1 : 0,
    incorrect: index % 5 === 0 ? 1 : 0,
  })),
  weeklyGoal: {
    weeks: [
      { weekStart: '2026-11-17', answered: 45 },
      { weekStart: '2026-11-24', answered: 60 },
      { weekStart: '2026-12-01', answered: 33 },
      { weekStart: '2026-12-08', answered: 42 },
    ],
    target: 60,
    targetSource: 'learner',
    daysLeftInWeek: 4,
  },
  bankJourney: activeJourney,
  focusAreas: [
    {
      categoryId: 'geography',
      title: 'Geography',
      poolSize: 20,
      seen: 12,
      notStarted: 8,
      learning: 4,
      strong: 6,
      reviewAgain: 2,
      due: 4,
      strongDelta7d: 3,
    },
    {
      categoryId: 'rights',
      title: 'Rights & Responsibilities',
      poolSize: 30,
      seen: 18,
      notStarted: 12,
      learning: 8,
      strong: 8,
      reviewAgain: 2,
      due: 5,
      strongDelta7d: 5,
    },
  ],
  reviews: { dueNow: 9, reviewAgain: 3, next7 },
  simulations: {
    passMark: 6,
    questionsAsked: 10,
    recent: activeRecent,
    mostMissed: [
      { categoryId: 'geography', title: 'Geography', misses: 4, asked: 9 },
      { categoryId: 'rights', title: 'Rights & Responsibilities', misses: 3, asked: 8 },
    ],
  },
  firstTry30d: {
    eligible: 34,
    clean: 21,
    weekly: [
      { weekStart: '2026-11-24', eligible: 22, clean: 13 },
      { weekStart: '2026-12-01', eligible: 31, clean: 19 },
      { weekStart: '2026-12-08', eligible: 34, clean: 21 },
    ],
  },
  english: { required: true, reading: [true, true, false], writing: [true, false] },
};

export const activePlan: RecommendationPanelState = {
  coverage: { seen: 92, mastered: 34, poolSize: 128 },
  categories: [
    {
      categoryId: 'geography',
      title: 'Geography',
      poolSize: 20,
      seen: 12,
      coverage: 0.6,
      statusCounts: { unseen: 8, lapsed: 2, mastered: 2, solid: 4, shaky: 2, learning: 2 },
      dueCount: 4,
    },
    {
      categoryId: 'rights',
      title: 'Rights & Responsibilities',
      poolSize: 30,
      seen: 18,
      coverage: 0.6,
      statusCounts: { unseen: 12, lapsed: 2, mastered: 3, solid: 5, shaky: 3, learning: 5 },
      dueCount: 5,
    },
  ],
  pacing: { proposedWeeklyTarget: 60 },
  items: {},
  secondaryActions: [],
  reporting: {
    v: 1,
    review: { dueNow: 9, reviewAgain: 3, next7 },
    firstTry30d: activeFacts.firstTry30d!,
    activity: { activeDaysLast14: 11, daysSinceLastMock: 0 },
    simulations: activeFacts.simulations,
  },
  engineVersion: 'test',
  generatedAt: '2026-12-08T18:00:00.000Z',
  degraded: false,
  snapshotId: 'snapshot-1',
  primaryAction: {
    kind: 'recommendation',
    actionId: 'action-review',
    actionType: 'review_due',
    params: { mode: 'practice' },
    titleKey: 'recommendation.action.review_due.title',
    ctaKey: 'recommendation.action.review_due.cta',
    reasons: [],
    snapshotId: 'snapshot-1',
    label: 'Review now',
    variant: 'primary',
  },
};

export const activeWeeklyStats: LiveSessionStats = {
  answered: 42,
  correct: 30,
  incorrect: 8,
  partial: 4,
  accuracyPct: 71,
  missedItemIds: [],
};

export const earlyFacts: ReportFactsV1 = {
  ...activeFacts,
  today: {
    answered: 4,
    correct: 3,
    partial: 1,
    incorrect: 0,
    byMode: [{ mode: 'practice', answered: 4, correct: 3 }],
    firstTry: { eligible: 4, clean: 3 },
  },
  last14Days: dates.map((date, index) => ({
    date,
    correct: index >= 10 ? 1 : 0,
    partial: 0,
    incorrect: 0,
  })),
  weeklyGoal: {
    weeks: [{ weekStart: '2026-12-08', answered: 18 }],
    target: 40,
    targetSource: 'learner',
    daysLeftInWeek: 4,
  },
  bankJourney: [
    { weekStart: '2026-12-01', notStarted: 128, learning: 0, strong: 0, reviewAgain: 0, poolSize: 128 },
    { weekStart: '2026-12-08', notStarted: 106, learning: 17, strong: 5, reviewAgain: 0, poolSize: 128 },
  ],
  focusAreas: [
    {
      categoryId: 'geography',
      title: 'Geography',
      poolSize: 20,
      seen: 5,
      notStarted: 15,
      learning: 3,
      strong: 2,
      reviewAgain: 0,
      due: 2,
      strongDelta7d: null,
    },
  ],
  reviews: {
    dueNow: 2,
    reviewAgain: 0,
    next7: [
      { date: '2026-12-08', count: 2 },
      { date: '2026-12-09', count: 3 },
      { date: '2026-12-10', count: 1 },
      { date: '2026-12-11', count: 0 },
      { date: '2026-12-12', count: 4 },
      { date: '2026-12-13', count: 0 },
      { date: '2026-12-14', count: 2 },
    ],
  },
  simulations: {
    passMark: 6,
    questionsAsked: 10,
    recent: [
      { completedAt: '2026-12-07T12:00:00.000Z', correct: 5, incorrect: 5, passed: false },
    ],
    mostMissed: [],
  },
  firstTry30d: {
    eligible: 14,
    clean: 8,
    weekly: [{ weekStart: '2026-12-08', eligible: 14, clean: 8 }],
  },
  english: { required: true, reading: [true], writing: [false] },
};

export const earlyPlan: RecommendationPanelState = {
  ...activePlan,
  coverage: { seen: 22, mastered: 5, poolSize: 128 },
  categories: [
    {
      categoryId: 'geography',
      title: 'Geography',
      poolSize: 20,
      seen: 5,
      coverage: 0.25,
      statusCounts: { unseen: 15, lapsed: 0, mastered: 0, solid: 2, shaky: 0, learning: 3 },
      dueCount: 2,
    },
  ],
  reporting: {
    v: 1,
    review: earlyFacts.reviews!,
    firstTry30d: earlyFacts.firstTry30d!,
    activity: { activeDaysLast14: 4, daysSinceLastMock: 1 },
    simulations: earlyFacts.simulations,
  },
  primaryAction: {
    ...activePlan.primaryAction!,
    actionType: 'start_mode',
    params: { mode: 'practice' },
    titleKey: 'recommendation.action.start_mode.practice.title',
    ctaKey: 'recommendation.action.start_mode.practice.cta',
  },
};

export const earlyWeeklyStats: LiveSessionStats = {
  answered: 18,
  correct: 12,
  incorrect: 4,
  partial: 2,
  accuracyPct: 67,
  missedItemIds: [],
};

export const newFacts: ReportFactsV1 = {
  ...activeFacts,
  today: {
    answered: 0,
    correct: 0,
    partial: 0,
    incorrect: 0,
    byMode: [],
    firstTry: null,
  },
  last14Days: dates.map((date) => ({ date, correct: 0, partial: 0, incorrect: 0 })),
  weeklyGoal: {
    weeks: [{ weekStart: '2026-12-08', answered: 0 }],
    target: 40,
    targetSource: 'recommended',
    daysLeftInWeek: 6,
  },
  bankJourney: [],
  focusAreas: [],
  reviews: {
    dueNow: 0,
    reviewAgain: 0,
    next7: next7.map((entry) => ({ ...entry, count: 0 })),
  },
  simulations: {
    passMark: 6,
    questionsAsked: 10,
    recent: [],
    mostMissed: [],
  },
  firstTry30d: { eligible: 0, clean: 0, weekly: [] },
  english: null,
};

export const newPlan: RecommendationPanelState = {
  coverage: { seen: 0, mastered: 0, poolSize: 128 },
  categories: [],
  pacing: { proposedWeeklyTarget: 40 },
  items: {},
  secondaryActions: [],
  reporting: {
    v: 1,
    review: newFacts.reviews!,
    firstTry30d: newFacts.firstTry30d!,
    activity: { activeDaysLast14: 0, daysSinceLastMock: null },
    simulations: newFacts.simulations,
  },
  engineVersion: 'test',
  generatedAt: '2026-12-08T18:00:00.000Z',
  degraded: false,
  snapshotId: 'snapshot-new',
  primaryAction: {
    ...activePlan.primaryAction!,
    actionId: 'action-start',
    actionType: 'start_mode',
    params: { mode: 'standard' },
    titleKey: 'recommendation.action.start_mode.standard.title',
    ctaKey: 'recommendation.action.start_mode.standard.cta',
  },
};

export const newWeeklyStats: LiveSessionStats = {
  answered: 0,
  correct: 0,
  incorrect: 0,
  partial: 0,
  accuracyPct: 0,
  missedItemIds: [],
};
