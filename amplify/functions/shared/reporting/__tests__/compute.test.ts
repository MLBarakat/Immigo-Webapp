// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { computePlan } from '../../recommendation';
import type {
  GradedAnswer,
  LearnerSnapshot,
  MockExam,
  RecommendationPlan,
  SettingsOverrides,
} from '../../recommendation/types';
import { answer, snapshot } from '../../recommendation/__tests__/fixtures';
import {
  bankJourneyFromSnapshots,
  buildReviewSummary,
  buildSimulations,
  completedSimulations,
  computeReportFacts,
  daysLeftInWeek,
  firstTryWindow,
  mondayStart,
  mostMissedFromAnswers,
  strongBaselineByCategory,
  type PlanSnapshotHistoryRow,
  type ReportFactsInput,
} from '../compute';

const NOW = '2026-11-28T12:00:00.000Z';
const DAY_MS = 24 * 60 * 60 * 1000;

function makeSnapshot(answers: GradedAnswer[] = [], settings: SettingsOverrides = {}): LearnerSnapshot {
  return snapshot({ n400FilingWindow: 'on_or_after_2025_10_20' }, settings, answers);
}

function makePlan(input: LearnerSnapshot = makeSnapshot()): RecommendationPlan {
  return computePlan(input);
}

function exam(
  id: string,
  correct: number,
  incorrect: number,
  completedAt: string,
  extras: Partial<MockExam> = {},
): MockExam {
  return {
    id,
    status: 'completed',
    correctCount: correct,
    incorrectCount: incorrect,
    questionIds: [],
    currentIndex: null,
    includeEnglishSimulation: null,
    readingPassed: null,
    writingPassed: null,
    reviewDecision: null,
    completedAt,
    createdAt: completedAt,
    ...extras,
  };
}

function emptyDays(count: number): Array<{ date: string; correct: number; partial: number; incorrect: number }> {
  return Array.from({ length: count }, (_, index) => ({
    date: new Date(new Date('2026-11-15T00:00:00.000Z').getTime() + index * DAY_MS)
      .toISOString().slice(0, 10),
    correct: 0,
    partial: 0,
    incorrect: 0,
  }));
}

function factsInput(overrides: Partial<ReportFactsInput> = {}): ReportFactsInput {
  const input: ReportFactsInput = {
    snapshot: makeSnapshot(),
    plan: makePlan(),
    language: 'en-US',
    generatedAt: NOW,
    accountDate: '2026-11-28',
    timezone: 'UTC',
    engineMode: 'on',
    today: {
      answered: 6,
      correct: 4,
      partial: 1,
      incorrect: 1,
      byMode: [{ mode: 'practice', answered: 6, correct: 4 }],
      firstTry: { eligible: 6, clean: 4 },
    },
    last14Days: emptyDays(14),
    weeklyAnswers: [{ weekStart: '2026-11-23', answered: 6 }],
    bankJourney: [],
    baselineStrongByCategory: null,
    mostMissed: [],
  };
  return { ...input, ...overrides };
}

function ladderPlan(plan: RecommendationPlan, counts: {
  unseen: number;
  learning: number;
  shaky: number;
  mastered: number;
  solid: number;
  lapsed: number;
  poolSize: number;
}): RecommendationPlan {
  plan.coverage.poolSize = counts.poolSize;
  plan.coverage.byStatus = {
    unseen: counts.unseen,
    learning: counts.learning,
    shaky: counts.shaky,
    mastered: counts.mastered,
    solid: counts.solid,
    lapsed: counts.lapsed,
  };
  return plan;
}

describe('report facts builder', () => {
  it('maps today, the weekly goal, review health and focus areas from recorded inputs', () => {
    const snap = makeSnapshot([], { weeklyTarget: 30 });
    const plan = makePlan(snap);
    const facts = computeReportFacts(factsInput({ snapshot: snap, plan }));

    expect(facts.v).toBe(1);
    expect(facts.accountDate).toBe('2026-11-28');
    expect(facts.today).toEqual({
      answered: 6,
      correct: 4,
      partial: 1,
      incorrect: 1,
      byMode: [{ mode: 'practice', answered: 6, correct: 4 }],
      firstTry: { eligible: 6, clean: 4 },
    });
    expect(facts.last14Days).toHaveLength(14);
    expect(facts.weeklyGoal).toMatchObject({
      weeks: [{ weekStart: '2026-11-23', answered: 6 }],
      target: 30,
      targetSource: 'learner',
      daysLeftInWeek: 1,
    });
    expect(facts.reviews?.dueNow)
      .toBe(plan.categories.reduce((total, category) => total + category.dueCount, 0));
    expect(facts.reviews?.next7).toHaveLength(7);
    expect(facts.focusAreas).toHaveLength(plan.categories.length);
    for (const area of facts.focusAreas) {
      const source = plan.categories.find((category) => category.categoryId === area.categoryId);
      expect(source).toBeDefined();
      expect(area.notStarted).toBe(source?.statusCounts.unseen);
      expect(area.learning).toBe((source?.statusCounts.learning ?? 0) + (source?.statusCounts.shaky ?? 0));
      expect(area.strong).toBe((source?.statusCounts.mastered ?? 0) + (source?.statusCounts.solid ?? 0));
      expect(area.reviewAgain).toBe(source?.statusCounts.lapsed);
      expect(area.strongDelta7d).toBeNull();
    }
  });

  it('falls back to the recommended weekly target and marks the source', () => {
    const snap = makeSnapshot();
    const plan = makePlan(snap);
    plan.pacing.proposedWeeklyTarget = 40;
    const facts = computeReportFacts(factsInput({ snapshot: snap, plan }));
    expect(facts.weeklyGoal.target).toBe(40);
    expect(facts.weeklyGoal.targetSource).toBe('recommended');
  });

  it('leaves review health null when the engine is off', () => {
    const facts = computeReportFacts(factsInput({ engineMode: 'off' }));
    expect(facts.reviews).toBeNull();
    expect(facts.simulations).toBeNull();
    expect(facts.focusAreas.length).toBeGreaterThan(0);
  });

  it('subtracts the seven-day baseline only for categories it contains', () => {
    const snap = makeSnapshot();
    const plan = makePlan(snap);
    const first = plan.categories[0];
    const second = plan.categories[1];
    const baseline = {
      [first.categoryId]: (first.statusCounts.mastered + first.statusCounts.solid) - 3,
    };
    const facts = computeReportFacts(factsInput({ snapshot: snap, plan, baselineStrongByCategory: baseline }));
    const firstArea = facts.focusAreas.find((area) => area.categoryId === first.categoryId);
    const secondArea = facts.focusAreas.find((area) => area.categoryId === second.categoryId);
    expect(firstArea?.strongDelta7d).toBe(3);
    expect(secondArea?.strongDelta7d).toBeNull();
  });

  it('reports English results from the last completed simulations only', () => {
    const exams = [
      exam('exam-1', 12, 2, '2026-11-01T12:00:00.000Z', { readingPassed: true, writingPassed: false }),
      exam('exam-2', 10, 9, '2026-11-10T12:00:00.000Z', { readingPassed: false, writingPassed: true }),
    ];
    const snap = { ...makeSnapshot(), mockExams: exams };
    const plan = makePlan(snap);
    const facts = computeReportFacts(factsInput({ snapshot: snap, plan }));
    expect(facts.english).toEqual({ required: true, reading: [true, false], writing: [false, true] });
  });

  it('serializes without readiness keys and stays under 24 KB at the maximum shape', () => {
    const exams = Array.from({ length: 5 }, (_, index) =>
      exam(`exam-${index + 1}`, 12, 2, `2026-11-${String(1 + index).padStart(2, '0')}T12:00:00.000Z`, {
        readingPassed: true,
        writingPassed: true,
      }));
    const snap = { ...makeSnapshot(), mockExams: exams };
    const plan = makePlan(snap);
    const journey = Array.from({ length: 8 }, (_, index) => ({
      weekStart: new Date(new Date('2026-10-05T00:00:00.000Z').getTime() + index * 7 * DAY_MS)
        .toISOString().slice(0, 10),
      notStarted: 100,
      learning: 10,
      strong: 18,
      reviewAgain: 4,
      poolSize: 132,
    }));
    const facts = computeReportFacts(factsInput({
      snapshot: snap,
      plan,
      bankJourney: journey,
      mostMissed: plan.categories.slice(0, 2).map((category) => ({
        categoryId: category.categoryId,
        title: category.title,
        misses: 4,
        asked: 9,
      })),
    }));
    const serialized = JSON.stringify(facts);
    expect(serialized).not.toMatch(/readiness|probability|\bband\b|projected/i);
    expect(new TextEncoder().encode(serialized).length).toBeLessThan(24576);
    expect(facts.focusAreas).toHaveLength(plan.categories.length);
    expect(facts.bankJourney).toHaveLength(8);
    expect(facts.simulations?.recent).toHaveLength(5);
    expect(facts.simulations?.mostMissed).toHaveLength(2);
  });
});

describe('recorded-day windows', () => {
  it('counts only captured first attempts inside the 30-day window', () => {
    const now = '2026-11-28T12:00:00.000Z';
    const recent = '2026-11-20T12:00:00.000Z';
    const legacy = answer('q-001', recent, { attemptNumber: null, usedHint: false, reasked: false });
    const clean = answer('q-002', recent);
    const hinted = answer('q-003', recent, { usedHint: true });
    const retried = answer('q-004', recent, { attemptNumber: 2 });
    const reasked = answer('q-005', recent, { reasked: true });
    const expired = answer('q-006', '2026-10-01T12:00:00.000Z');
    const snap = makeSnapshot([legacy, clean, hinted, retried, reasked, expired]);

    const window = firstTryWindow(snap, now);
    expect(window.eligible).toBe(4);
    expect(window.clean).toBe(1);
    expect(window.weekly).toEqual([]);
  });

  it('groups DST-crossing answers by account-local Monday-start weeks', () => {
    const beforeRollback = `2026-11-01T04:30:00.000Z`; // Nov 1, 00:30 EDT
    const afterRollback = `2026-11-02T04:30:00.000Z`; // Nov 1, 23:30 EST
    const nextDay = `2026-11-02T06:00:00.000Z`; // Nov 2, 01:00 EST
    const answers = [
      ...Array.from({ length: 5 }, (_, index) => answer(`q-${String(index + 1).padStart(3, '0')}`, beforeRollback)),
      ...Array.from({ length: 5 }, (_, index) => answer(`q-${String(index + 6).padStart(3, '0')}`, afterRollback)),
      answer('q-011', nextDay),
    ];
    const snap = { ...makeSnapshot(answers), accountTimezone: 'America/New_York' };
    const window = firstTryWindow(snap, '2026-11-10T12:00:00.000Z');

    expect(window.eligible).toBe(11);
    expect(window.clean).toBe(11);
    expect(window.weekly).toEqual([{ weekStart: '2026-10-26', eligible: 10, clean: 10 }]);
  });

  it('returns seven consecutive review dates, including empty days', () => {
    const plan = makePlan();
    const summary = buildReviewSummary(plan, 'UTC', '2026-11-28');
    expect(summary.reviewAgain).toBe(plan.coverage.byStatus.lapsed);
    expect(summary.next7.map((entry) => entry.date)).toEqual([
      '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01',
      '2026-12-02', '2026-12-03', '2026-12-04',
    ]);
    expect(summary.next7.every((entry) => entry.count === 0)).toBe(true);
  });

  it('maps Monday boundaries and remaining days from the calendar date', () => {
    expect(mondayStart('2026-11-23')).toBe('2026-11-23');
    expect(mondayStart('2026-11-29')).toBe('2026-11-23');
    expect(daysLeftInWeek('2026-11-23')).toBe(6);
    expect(daysLeftInWeek('2026-11-29')).toBe(0);
  });
});

describe('simulation evidence', () => {
  it('excludes simulations that ended early and keeps natural threshold endings', () => {
    const snap = {
      ...makeSnapshot(),
      mockExams: [
        exam('early', 3, 2, '2026-11-01T12:00:00.000Z'),
        exam('passed', 12, 4, '2026-11-03T12:00:00.000Z'),
        exam('failed', 5, 9, '2026-11-05T12:00:00.000Z'),
        exam('asked-all', 10, 10, '2026-11-07T12:00:00.000Z'),
      ],
    };
    const plan = makePlan(snap);
    expect(completedSimulations(snap, plan).map((item) => item.id))
      .toEqual(['passed', 'failed', 'asked-all']);
  });

  it('attaches most-missed focus areas only once two simulations are recent', () => {
    const one = { ...makeSnapshot(), mockExams: [exam('one', 12, 2, '2026-11-01T12:00:00.000Z')] };
    const mostMissed = [{ categoryId: 'system-of-government', title: 'System of Government', misses: 3, asked: 8 }];
    expect(buildSimulations(one, makePlan(one), mostMissed)?.mostMissed).toEqual([]);

    const two = {
      ...makeSnapshot(),
      mockExams: [
        exam('one', 12, 2, '2026-11-01T12:00:00.000Z'),
        exam('two', 10, 9, '2026-11-02T12:00:00.000Z'),
      ],
    };
    expect(buildSimulations(two, makePlan(two), mostMissed)?.mostMissed).toEqual(mostMissed);
  });

  it('counts misses through the active bank and drops other-version items', () => {
    const answers = [
      { itemId: 'q-063', verdict: 'incorrect' },
      { itemId: 'q-064', verdict: 'partial' },
      { itemId: 'q-065', verdict: 'incorrect' },
      { itemId: 'q-066', verdict: 'incorrect' },
      { itemId: 'q-001', verdict: 'incorrect' },
      { itemId: 'q-002', verdict: 'incorrect' },
      { itemId: 'q-003', verdict: 'partial' },
      { itemId: 'q-016', verdict: 'incorrect' },
      { itemId: 'q-017', verdict: 'correct' },
      { itemId: '2008-001', verdict: 'incorrect' },
    ];
    const missed = mostMissedFromAnswers(answers, makePlan());
    expect(missed).toHaveLength(2);
    expect(missed[0]).toMatchObject({
      categoryId: 'rights-and-responsibilities',
      misses: 4,
      asked: 4,
    });
    expect(missed[1]).toMatchObject({
      categoryId: 'principles-of-american-government',
      misses: 3,
      asked: 3,
    });
  });
});

describe('bank journey', () => {
  it('keeps the last snapshot of each local week plus the current plan', () => {
    const plan = ladderPlan(makePlan(), {
      unseen: 10,
      learning: 2,
      shaky: 1,
      mastered: 5,
      solid: 3,
      lapsed: 4,
      poolSize: 25,
    });
    const history: PlanSnapshotHistoryRow[] = [
      {
        createdAt: '2026-11-02T10:00:00.000Z',
        plan: { coverage: { byStatus: { unseen: 20, learning: 1, shaky: 0, mastered: 1, solid: 0, lapsed: 0 }, poolSize: 25 } },
      },
      {
        createdAt: '2026-11-04T10:00:00.000Z',
        plan: { coverage: { byStatus: { unseen: 18, learning: 2, shaky: 1, mastered: 2, solid: 1, lapsed: 1 }, poolSize: 25 } },
      },
      { createdAt: '2026-11-10T10:00:00.000Z', plan: { coverage: {} } },
      {
        createdAt: '2026-11-17T10:00:00.000Z',
        plan: { coverage: { byStatus: { unseen: 15, learning: 1, shaky: 1, mastered: 4, solid: 2, lapsed: 2 }, poolSize: 25 } },
      },
    ];

    const journey = bankJourneyFromSnapshots(history, plan, '2026-11-28', 'UTC');
    expect(journey).toEqual([
      { weekStart: '2026-11-02', notStarted: 18, learning: 3, strong: 3, reviewAgain: 1, poolSize: 25 },
      { weekStart: '2026-11-16', notStarted: 15, learning: 2, strong: 6, reviewAgain: 2, poolSize: 25 },
      { weekStart: '2026-11-23', notStarted: 10, learning: 3, strong: 8, reviewAgain: 4, poolSize: 25 },
    ]);
    expect(journey.length).toBeLessThanOrEqual(8);
  });

  it('uses the account timezone for the week of a snapshot near midnight UTC', () => {
    const plan = ladderPlan(makePlan(), {
      unseen: 1,
      learning: 0,
      shaky: 0,
      mastered: 0,
      solid: 0,
      lapsed: 0,
      poolSize: 1,
    });
    const history: PlanSnapshotHistoryRow[] = [{
      createdAt: '2026-11-02T02:00:00.000Z',
      plan: { coverage: { byStatus: { unseen: 5, learning: 0, shaky: 0, mastered: 0, solid: 0, lapsed: 0 }, poolSize: 5 } },
    }];
    const journey = bankJourneyFromSnapshots(history, plan, '2026-11-04', 'America/New_York');
    expect(journey[0]).toMatchObject({ weekStart: '2026-10-26', notStarted: 5 });
  });

  it('reads the Strong baseline from stored category status counts', () => {
    expect(strongBaselineByCategory(null)).toBeNull();
    expect(strongBaselineByCategory({ createdAt: NOW, plan: {} })).toBeNull();
    expect(strongBaselineByCategory({
      createdAt: NOW,
      plan: {
        categories: [
          { categoryId: 'alpha', statusCounts: { mastered: 4, solid: 2 } },
          { categoryId: 'beta', statusCounts: { mastered: 0, solid: 1 } },
          { categoryId: 'broken' },
        ],
      },
    })).toEqual({ alpha: 6, beta: 1 });
  });
});
