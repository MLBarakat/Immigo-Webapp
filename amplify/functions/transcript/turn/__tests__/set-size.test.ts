import { describe, expect, it } from 'vitest';
import { computePlan } from '../../../shared/recommendation';
import { snapshot as snapshotFixture } from '../../../shared/recommendation/__tests__/fixtures';
import type { RecommendationDb, RecommendationQuery, RecommendationSingleResponse } from '../../../shared/recommendation/io/supabase';
import type { LearnerSnapshot } from '../../../shared/recommendation/types';
import {
  buildSetPlanInput,
  endedSetKind,
  evaluateActivityProgress,
  freezeSetSize,
  setPlanView,
  studyNewIntroduced,
  type SetSizeWriter,
} from '../set-size';
import { computeSetPlan } from '../../../shared/recommendation/setSize';

const NOW = '2026-12-13T15:00:00.000Z';

const BASE_PROFILE = {
  learningMotivation: 'pass_interview' as const,
  interviewTimeframe: 'one_to_three_months' as const,
  selfRatedCivics: 'some' as const,
  spokenEnglishLevel: 'conversational' as const,
  n400FilingWindow: 'not_filed' as const,
  ageResidencyException: 'none' as const,
  learningProfileUpdatedAt: '2026-12-01T00:00:00.000Z',
  onboardingStatus: 'completed' as const,
  preferredMode: 'practice' as const,
};

const BASE_SETTINGS = {
  questionBankTestVersion: '2020' as const,
  settingsUpdatedAt: NOW,
  includeEnglishSimulation: false,
  locationState: 'CA',
  learningGoal: 'pass_interview',
  weeklyTarget: 30,
};

const BASE_ACTIVITIES = [
  {
    id: 'activity-2',
    mode: 'practice' as const,
    startedAt: '2026-12-13T13:00:00.000Z',
    lastActivityAt: NOW,
    endedAt: null,
    outcome: null,
    setSize: 8,
    setReason: 'weekly_share' as const,
    answeredCount: 4,
  },
  {
    id: 'activity-1',
    mode: 'practice' as const,
    startedAt: '2026-12-12T13:00:00.000Z',
    lastActivityAt: '2026-12-12T13:20:00.000Z',
    endedAt: '2026-12-12T13:20:00.000Z',
    outcome: 'completed' as const,
    setSize: 8,
    setReason: 'weekly_share' as const,
    answeredCount: 8,
  },
];

function learner(overrides: Partial<LearnerSnapshot> = {}): LearnerSnapshot {
  const base = snapshotFixture(
    { ...BASE_PROFILE, ...(overrides.profile ?? {}) },
    { ...BASE_SETTINGS, ...(overrides.settings ?? {}) },
    overrides.gradedAnswers ?? BASE_ANSWERS,
  );
  return {
    ...base,
    now: NOW,
    localDate: '2026-12-13',
    activities: overrides.activities ?? BASE_ACTIVITIES,
    gradedAnswers: overrides.gradedAnswers ?? BASE_ANSWERS,
    ...overrides,
  };
}

const BASE_ANSWERS: LearnerSnapshot['gradedAnswers'] = [
      // Today, activity-2: four answers, 60 s apart.
      { itemId: 'q-001', createdAt: '2026-12-13T13:01:00.000Z', verdict: 'correct', simulationMode: 'practice', testVersion: '2020', usedHint: false, attemptNumber: 1, inputMethod: 'voice', reasked: false, sessionId: 'session-1', activityId: 'activity-2' },
      { itemId: 'q-002', createdAt: '2026-12-13T13:02:00.000Z', verdict: 'incorrect', simulationMode: 'practice', testVersion: '2020', usedHint: false, attemptNumber: 1, inputMethod: 'voice', reasked: false, sessionId: 'session-1', activityId: 'activity-2' },
      { itemId: 'q-003', createdAt: '2026-12-13T13:03:00.000Z', verdict: 'partial', simulationMode: 'practice', testVersion: '2020', usedHint: true, attemptNumber: 1, inputMethod: 'voice', reasked: false, sessionId: 'session-1', activityId: 'activity-2' },
      { itemId: 'q-004', createdAt: '2026-12-13T13:04:00.000Z', verdict: 'correct', simulationMode: 'practice', testVersion: '2020', usedHint: false, attemptNumber: 1, inputMethod: 'voice', reasked: false, sessionId: 'session-1', activityId: 'activity-2' },
      // Earlier this week (Monday), activity-1: two answers.
      { itemId: 'q-010', createdAt: '2026-12-12T13:01:00.000Z', verdict: 'correct', simulationMode: 'practice', testVersion: '2020', usedHint: false, attemptNumber: 1, inputMethod: 'voice', reasked: false, sessionId: 'session-1', activityId: 'activity-1' },
      { itemId: 'q-011', createdAt: '2026-12-12T13:02:00.000Z', verdict: 'incorrect', simulationMode: 'practice', testVersion: '2020', usedHint: false, attemptNumber: 1, inputMethod: 'voice', reasked: false, sessionId: 'session-1', activityId: 'activity-1' },
];

describe('set sizing server inputs (§5.3)', () => {
  it('counts today and the week before today by distinct question', () => {
    const snap = learner();
    const plan = computePlan(snap);
    const input = buildSetPlanInput(snap, plan, 'practice');
    expect(input.mode).toBe('practice');
    expect(input.answeredToday).toBe(4);
    expect(input.weekBeforeToday).toBe(2);
    expect(input.weeklyTarget).toBe(30);
    expect(input.activeDays14).toBe(2);
    expect(input.samples).toBe(6);
    expect(input.medianSec).toBeCloseTo(60);
  });

  it('maps the stage, overlays, special list and calibration from the plan', () => {
    const snap = learner({
      profile: {
        learningMotivation: 'pass_interview',
        interviewTimeframe: 'one_to_three_months',
        selfRatedCivics: 'some',
        spokenEnglishLevel: 'conversational',
        n400FilingWindow: 'not_filed',
        ageResidencyException: 'special_65_20',
        learningProfileUpdatedAt: '2026-12-01T00:00:00.000Z',
        onboardingStatus: 'completed',
        preferredMode: 'practice',
      },
    });
    const plan = computePlan(snap);
    const input = buildSetPlanInput(snap, plan, 'practice');
    expect(input.stage).toBe(plan.stage.id);
    expect(input.overlays).toEqual(plan.stage.overlays);
    expect(input.special).toBe(true);
    expect(input.calibration).toBe(plan.calibration.gap);
  });

  it('falls back to the weekly target the engine proposes', () => {
    const snap = learner({
      settings: {
        questionBankTestVersion: '2020',
        settingsUpdatedAt: NOW,
        includeEnglishSimulation: false,
        locationState: 'CA',
        learningGoal: 'pass_interview',
        weeklyTarget: null,
      },
    });
    const plan = computePlan(snap);
    expect(buildSetPlanInput(snap, plan, 'practice').weeklyTarget)
      .toBe(plan.pacing.proposedWeeklyTarget);
  });

  it('produces a core plan whose view carries size, minutes and reasons', () => {
    const snap = learner();
    const plan = computeSetPlan(buildSetPlanInput(snap, computePlan(snap), 'practice'));
    const view = setPlanView(plan);
    if (plan.kind === 'none') {
      expect(view).toBeNull();
      return;
    }
    expect(view?.size).toBe(plan.size);
    expect(view?.estMinutes).toBeGreaterThanOrEqual(1);
    expect(view?.reasons).toEqual(plan.reasons);
  });
});

describe('natural and fatigue end (§5.7)', () => {
  const answers = (verdicts: string[]) => verdicts.map((verdict, index) => ({
    itemId: `q-${index}`,
    verdict,
    createdAt: `2026-12-13T13:0${index + 1}:00.000Z`,
  }));

  it('ends naturally when the distinct count reaches the frozen size', () => {
    const progress = evaluateActivityProgress({
      activityId: 'activity-2',
      setSize: 3,
      startedAt: '2026-12-13T13:00:00.000Z',
      answers: answers(['correct', 'incorrect', 'correct']),
      aHat: null,
      medianSec: null,
    });
    expect(progress).toEqual({ answered: 3, setSize: 3, complete: true, endReason: 'set_complete' });
  });

  it('does not count a repeated question twice', () => {
    const progress = evaluateActivityProgress({
      activityId: 'activity-2',
      setSize: 8,
      startedAt: '2026-12-13T13:00:00.000Z',
      answers: [
        { itemId: 'q-1', verdict: 'correct', createdAt: '2026-12-13T13:01:00.000Z' },
        { itemId: 'q-1', verdict: 'incorrect', createdAt: '2026-12-13T13:02:00.000Z' },
      ],
      aHat: null,
      medianSec: null,
    });
    expect(progress.answered).toBe(1);
    expect(progress.complete).toBe(false);
  });

  it('ends early after a fatigue signal, before the frozen size', () => {
    const progress = evaluateActivityProgress({
      activityId: 'activity-2',
      setSize: 12,
      startedAt: '2026-12-13T13:00:00.000Z',
      answers: answers(['incorrect', 'incorrect', 'incorrect', 'incorrect', 'correct']),
      aHat: null,
      medianSec: null,
    });
    expect(progress.complete).toBe(true);
    expect(progress.endReason).toBe('fatigue_end');
    expect(progress.answered).toBe(5);
  });

  it('serves one recovery question after three misses, then ends on it', () => {
    const beforeRecovery = evaluateActivityProgress({
      activityId: 'activity-2',
      setSize: 12,
      startedAt: '2026-12-13T13:00:00.000Z',
      answers: answers(['correct', 'incorrect', 'incorrect', 'incorrect']),
      aHat: null,
      medianSec: null,
    });
    expect(beforeRecovery).toEqual({
      answered: 4,
      setSize: 12,
      complete: false,
      serveRecovery: true,
    });

    // The marker is stored; the next committed answer is the recovery
    // question and ends the set whether it was right or wrong.
    const afterRecovery = evaluateActivityProgress({
      activityId: 'activity-2',
      setSize: 12,
      startedAt: '2026-12-13T13:00:00.000Z',
      answers: answers(['correct', 'incorrect', 'incorrect', 'incorrect', 'correct']),
      aHat: null,
      medianSec: null,
      recoveryPending: true,
    });
    expect(afterRecovery).toEqual({
      answered: 5,
      setSize: 12,
      complete: true,
      endReason: 'fatigue_end',
    });
  });

  it('labels the ended set from the frozen row, not the next plan (§5.8)', () => {
    expect(endedSetKind({ setSize: null, setReason: null })).toBe('none');
    expect(endedSetKind({ setSize: 8, setReason: 'weekly_share' })).toBe('core');
    expect(endedSetKind({ setSize: 6, setReason: 'bonus' })).toBe('bonus');
    expect(endedSetKind({ setSize: 4, setReason: 'fatigue_end' })).toBe('core');
  });

  it('counts only Study questions with no earlier answer as new', () => {
    expect(studyNewIntroduced(
      [{ itemId: 'q-1' }, { itemId: 'q-2' }, { itemId: 'q-2' }, { itemId: 'q-3' }],
      ['q-2', 'q-9'],
    )).toBe(2);
    expect(studyNewIntroduced([], ['q-1'])).toBe(0);
  });
});

function frozenDb(): { db: RecommendationDb; reads: string[] } {
  const reads: string[] = [];
  const query = (table: string): RecommendationQuery => {
    reads.push(table);
    const result: RecommendationSingleResponse = {
      data: table === 'learning_activities' ? { id: 'activity-2', set_size: 8 } : null,
      error: null,
    };
    const q: RecommendationQuery = {
      select: () => q,
      eq: () => q,
      in: () => q,
      gte: () => q,
      order: () => q,
      limit: () => q,
      insert: () => q,
      maybeSingle: () => Promise.resolve(result),
      then: (resolve, reject) => Promise.resolve({ data: [], error: null }).then(resolve, reject),
    };
    return q;
  };
  return { db: { from: query }, reads };
}

describe('set freezing (§5.2)', () => {
  it('leaves an already frozen activity alone and reads nothing else', async () => {
    const { db, reads } = frozenDb();
    const writer: SetSizeWriter = { write: () => Promise.reject(new Error('must not write')) };
    const plan = await freezeSetSize({
      db,
      writer,
      userId: 'user-1',
      activityId: 'activity-2',
      mode: 'practice',
      testVersion: '2020',
      now: NOW,
    });
    expect(plan).toBeNull();
    expect(reads).toEqual(['learning_activities']);
  });

  it('does not freeze when the activity cannot be read', async () => {
    const query: RecommendationQuery = {
      select: () => query,
      eq: () => query,
      in: () => query,
      gte: () => query,
      order: () => query,
      limit: () => query,
      insert: () => query,
      maybeSingle: () => Promise.resolve({ data: null, error: { message: 'missing' } }),
      then: (resolve) => Promise.resolve({ data: [], error: null }).then(resolve),
    };
    const writer: SetSizeWriter = { write: () => Promise.reject(new Error('must not write')) };
    const plan = await freezeSetSize({
      db: { from: () => query },
      writer,
      userId: 'user-1',
      activityId: 'activity-2',
      mode: 'study',
      testVersion: '2020',
      now: NOW,
    });
    expect(plan).toBeNull();
  });
});
