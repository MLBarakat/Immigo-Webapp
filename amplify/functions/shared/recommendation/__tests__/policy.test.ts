// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { computeAggregate } from '../aggregate';
import { computeEnglish } from '../english';
import { getExamFormat } from '../examFormats';
import { computeItemModel } from '../itemModel';
import { computePacing } from '../pacing';
import { resolvePool } from '../pool';
import {
  computePolicy,
  evaluatePolicyCandidates,
  type PolicyInput,
} from '../policy';
import {
  englishFixture,
  pacingFixture,
  readinessFixture,
  snapshot,
  stageAggregateFixture,
} from './fixtures';
import type { StageResult } from '../types';

function baseInput(overrides: Partial<PolicyInput> = {}): PolicyInput {
  const input = snapshot();
  const pool = resolvePool(input, 'standard');
  const format = getExamFormat(pool.formatId);
  const model = computeItemModel(input, [], pool.items);
  const aggregate = computeAggregate(input, model, pool.items);
  const readiness = readinessFixture();
  const english = computeEnglish(input, format);
  const pacing = computePacing(input, { aggregate, model });
  const stage: StageResult = { id: 'building', enteredAt: input.now, overlays: [] };
  return { snapshot: input, pool, format, aggregate, model, readiness, english, pacing, stage, ...overrides };
}

function candidates(input: PolicyInput) {
  return evaluatePolicyCandidates(input);
}

describe('recommendation policy', () => {
  it('fires every P-rule on its condition', () => {
    const inProgress = baseInput();
    inProgress.snapshot.mockExams = [{
      id: 'exam-live',
      status: 'in_progress',
      correctCount: 2,
      incorrectCount: 1,
      questionIds: ['q-001', 'q-002'],
      currentIndex: 3,
      includeEnglishSimulation: true,
      readingPassed: null,
      writingPassed: null,
      reviewDecision: null,
      completedAt: null,
      createdAt: '2026-11-27T12:00:00.000Z',
    }];
    expect(candidates(inProgress).some((action) => action.type === 'resume_mock_interview')).toBe(true);

    const finalWeek = baseInput({ pacing: pacingFixture({ urgency: 'final_week' }) });
    expect(candidates(finalWeek).some((action) => action.type === 'take_mock_interview')).toBe(true);

    const returning = baseInput({
      pacing: pacingFixture({ daysSinceLastActivity: 8 }),
      stage: { id: 'building', enteredAt: '2026-11-28T12:00:00.000Z', overlays: ['returning'] },
    });
    expect(candidates(returning).some((action) => action.type === 'review_due')).toBe(true);

    const foundation = baseInput({
      aggregate: stageAggregateFixture({ distinctItemsSeen: 10, coverage: 0.2 }),
      readiness: readinessFixture({ sufficient: false, probability: null, label: 'starting' }),
      stage: { id: 'foundation', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] },
    });
    expect(candidates(foundation).some((action) => action.type === 'start_mode')).toBe(true);

    const building = baseInput({
      stage: { id: 'building', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] },
    });
    expect(candidates(building).some((action) => action.type === 'start_mode')).toBe(true);

    const rehearsing = baseInput({
      stage: { id: 'rehearsing', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] },
    });
    expect(candidates(rehearsing).some((action) => action.type === 'take_mock_interview')).toBe(true);

    const ready = baseInput({
      stage: { id: 'ready', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] },
    });
    ready.snapshot.mockExams = [{
      id: 'exam-recent',
      status: 'completed',
      correctCount: 18,
      incorrectCount: 2,
      questionIds: Array.from({ length: 20 }, (_, index) => `q-${String(index + 1).padStart(3, '0')}`),
      currentIndex: 20,
      includeEnglishSimulation: true,
      readingPassed: true,
      writingPassed: true,
      reviewDecision: 'accepted',
      completedAt: '2026-11-27T12:00:00.000Z',
      createdAt: '2026-11-27T10:00:00.000Z',
    }];
    expect(candidates(ready).some((action) => action.type === 'review_due')).toBe(true);

    const english = baseInput({
      english: englishFixture({ reading: 'needs_work' }),
      stage: { id: 'building', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] },
    });
    expect(candidates(english).some((action) => action.type === 'practice_english')).toBe(true);

    const speaking = baseInput({
      english: englishFixture({ speaking: 'needs_work' }),
      snapshot: snapshot({ learningMotivation: 'practice_english' }),
    });
    expect(candidates(speaking).some((action) =>
      action.type === 'start_mode' && action.reasons.some((reason) => reason.code === 'ENGLISH_SPEAKING_PRACTICE'))).toBe(true);

    const state = baseInput();
    expect(candidates(state).some((action) => action.type === 'set_location_state')).toBe(true);

    const unsure = baseInput({ snapshot: snapshot({ n400FilingWindow: 'unsure' }) });
    expect(candidates(unsure).some((action) => action.type === 'confirm_test_version')).toBe(true);

    const passed = baseInput({ pacing: pacingFixture({ assumedDaysLeft: 0, urgency: 'unknown' }) });
    expect(candidates(passed).some((action) => action.type === 'update_interview_timeframe')).toBe(true);

    const weekly = baseInput({ stage: { id: 'building', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] } });
    expect(candidates(weekly).some((action) => action.type === 'set_weekly_target')).toBe(true);

    const incomplete = baseInput({ snapshot: snapshot({ onboardingStatus: 'skipped' }) });
    expect(candidates(incomplete).some((action) => action.type === 'complete_learning_profile')).toBe(true);

    const special = baseInput({
      snapshot: snapshot({ ageResidencyException: 'special_65_20' }),
      pool: { ...resolvePool(snapshot({ ageResidencyException: 'special_65_20' }), 'standard'), specialListUnavailable: true },
    });
    expect(candidates(special).some((action) => action.type === 'special_list_unavailable')).toBe(true);
  });

  it('orders priorities and applies urgency multipliers', () => {
    const behind = baseInput({
      pacing: pacingFixture({ urgency: 'behind' }),
      stage: { id: 'building', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] },
    });
    const start = candidates(behind).find((action) => action.type === 'start_mode');
    expect(start?.priority).toBeCloseTo(600 * 1.15, 6);

    const finalWeek = baseInput({ pacing: pacingFixture({ urgency: 'final_week' }) });
    const mock = candidates(finalWeek).find((action) => action.type === 'take_mock_interview');
    expect(mock?.priority).toBeCloseTo(850 * 1.25, 6);

    const relaxed = baseInput({
      pacing: pacingFixture({ urgency: 'relaxed' }),
      stage: { id: 'building', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] },
    });
    const relaxedStart = candidates(relaxed).find((action) => action.type === 'start_mode');
    expect(relaxedStart?.priority).toBeCloseTo(600 * 0.95, 6);
  });

  it('converts a Study candidate to Practice when behind schedule', () => {
    const input = baseInput({
      snapshot: snapshot({ learningMotivation: 'learn_civics' }),
      pacing: pacingFixture({ urgency: 'behind' }),
      stage: { id: 'foundation', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] },
    });
    const study = candidates(input).find((action) =>
      action.type === 'start_mode' && action.reasons.some((reason) => reason.code === 'GOAL_LEARN'));
    expect(study?.params.mode).toBe('practice');
    expect(study?.reasons.map((reason) => reason.code)).toContain('BEHIND_SCHEDULE');
  });

  it('suppresses a dismissed action type during cooldown', () => {
    const input = baseInput({ stage: { id: 'building', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] } });
    input.snapshot.recentEvents = [{
      actionId: 'start_mode:practice:all',
      actionType: 'start_mode',
      event: 'dismissed',
      surface: 'next_step_card',
      createdAt: '2026-11-28T11:00:00.000Z',
      snapshotId: 'snap-1',
    }];
    expect(candidates(input).some((action) => action.type === 'start_mode')).toBe(false);
  });

  it('does not bypass cooldown through choice respect', () => {
    const input = baseInput({ stage: { id: 'building', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] } });
    input.snapshot.previousSnapshot = {
      stage: 'building',
      createdAt: '2026-11-20T12:00:00.000Z',
      primaryMode: 'standard',
      readiness: 0.5,
    };
    input.snapshot.sessions = [{
      id: 'session-choice',
      localDate: '2026-11-27',
      currentMode: 'practice',
      startedAt: '2026-11-27T12:00:00.000Z',
      endedAt: '2026-11-27T12:30:00.000Z',
    }];
    input.snapshot.recentEvents = [{
      actionId: 'start_mode:practice:all',
      actionType: 'start_mode',
      event: 'dismissed',
      surface: 'next_step_card',
      createdAt: '2026-11-28T11:00:00.000Z',
      snapshotId: 'snap-1',
    }];

    expect(evaluatePolicyCandidates(input).some((action) => action.type === 'start_mode')).toBe(false);
    expect(computePolicy(input).primary.type).not.toBe('start_mode');
  });

  it('does not bypass cooldown through flip-flop protection', () => {
    const input = baseInput({
      stage: { id: 'building', enteredAt: '2026-11-28T12:00:00.000Z', overlays: ['returning'] },
    });
    input.snapshot.previousSnapshot = {
      stage: 'building',
      createdAt: '2026-11-20T12:00:00.000Z',
      primaryMode: 'study',
      readiness: 0.5,
    };
    input.snapshot.recentEvents = [{
      actionId: 'start_mode:study:all',
      actionType: 'start_mode',
      event: 'dismissed',
      surface: 'next_step_card',
      createdAt: '2026-11-28T11:00:00.000Z',
      snapshotId: 'snap-1',
    }];

    expect(evaluatePolicyCandidates(input).some((action) => action.type === 'start_mode')).toBe(false);
    expect(computePolicy(input).primary.type).not.toBe('start_mode');
  });

  it('keeps the learner choice and prevents flip-flop', () => {
    const choice = baseInput({ stage: { id: 'building', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] } });
    choice.snapshot.previousSnapshot = {
      stage: 'building',
      createdAt: '2026-11-20T12:00:00.000Z',
      primaryMode: 'standard',
      readiness: 0.5,
    };
    choice.snapshot.sessions = [{
      id: 'session-choice',
      localDate: '2026-11-27',
      currentMode: 'practice',
      startedAt: '2026-11-27T12:00:00.000Z',
      endedAt: '2026-11-27T12:30:00.000Z',
    }];
    const chosen = computePolicy(choice);
    expect(chosen.primary.params.mode).toBe('practice');
    expect(chosen.primary.reasons.map((reason) => reason.code)).toContain('USER_CHOICE_RESPECTED');

    const flip = baseInput({ stage: { id: 'building', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] } });
    flip.snapshot.previousSnapshot = {
      stage: 'building',
      createdAt: '2026-11-20T12:00:00.000Z',
      primaryMode: 'study',
      readiness: 0.5,
    };
    expect(computePolicy(flip).primary.params.mode).toBe('study');
  });

  it('selects one primary and up to two secondary actions of different types', () => {
    const result = computePolicy(baseInput({
      stage: { id: 'building', enteredAt: '2026-11-28T12:00:00.000Z', overlays: [] },
    }));
    expect(result.secondary.length).toBeLessThanOrEqual(2);
    const types = [result.primary.type, ...result.secondary.map((action) => action.type)];
    expect(new Set(types).size).toBe(types.length);
    expect(result.sessionPlan.mode).toBe('practice');
  });
});
