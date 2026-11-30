// @vitest-environment node
// F-17 PR-H: protects the engine-backed selection helpers used by the
// transcript handler when RECOMMENDATION_ENGINE_MODE=on.
import { describe, expect, it } from 'vitest';

import { computePlan } from '../../../shared/recommendation';
import { createEmptyLearnerSnapshot } from '../../../shared/recommendation/io/snapshotBuilder';
import { allItems } from '../bank';
import {
  engineExamLimits,
  engineExamState,
  engineModeProgressStats,
  fallbackModeSelection,
  selectEngineQuestion,
} from '../engine-selection';

const NOW = '2026-11-29T12:00:00.000Z';

function emptyPlan() {
  return computePlan(createEmptyLearnerSnapshot('user-1', NOW));
}

describe('PR-H engine selection helpers', () => {
  it('uses engine item statuses for Practice/Study counts (D-13)', () => {
    const plan = emptyPlan();
    const [mastered, solid, unseen] = allItems('2020');
    plan.items[mastered.id] = { status: 'mastered', pKnow: 0.95, dueAt: null };
    plan.items[solid.id] = { status: 'solid', pKnow: 0.75, dueAt: null };
    plan.items[unseen.id] = { status: 'unseen', pKnow: 0.5, dueAt: null };

    const stats = engineModeProgressStats(plan, '2020', {
      all: true,
      categoryIds: [],
      labels: [],
    });

    expect(stats.overall).toEqual({
      mastered: 1,
      practicedNotMastered: 1,
      notPracticed: allItems('2020').length - 2,
    });
  });

  it('derives Standard mastery from engine statuses instead of legacy accuracy (D-13)', () => {
    const plan = emptyPlan();
    const item = allItems('2020')[0];
    plan.items[item.id] = { status: 'solid', pKnow: 0.9, dueAt: null };

    const state = engineExamState(
      plan,
      [{ itemId: item.id, attempts: 5, correctCount: 5, lastSeenAt: 0 }],
      [item.id],
    );

    expect(state.mastery[0]?.mastered).toBe(false);
    expect(state.previousMissItemIds).toEqual([item.id]);
  });

  it('walks the strict lifetime Practice pass without a review slot (D-05)', () => {
    const plan = emptyPlan();
    const pool = allItems('2020');
    const asked = pool.slice(0, -1).map(item => item.id);

    const selected = selectEngineQuestion({
      plan,
      mode: 'practice',
      focus: { all: true, categoryIds: [] },
      askedThisSessionIds: asked,
      seed: 'session-1',
    });

    expect(selected).not.toBeNull();
    expect(selected?.item.id).toBe(pool[pool.length - 1].id);
    expect(selected?.cycleRestarted).toBe(false);
  });

  it('announces a neutral fallback pass only on the pick that restarts it (D-05)', () => {
    const pool = allItems('2020');
    const asked = pool.map(item => item.id);

    const first = fallbackModeSelection({
      version: '2020',
      focus: { all: true, categoryIds: [] },
      askedThisSessionIds: asked,
    });
    expect(first.item.id).toBe(pool[0].id);
    expect(first.cycleRestarted).toBe(true);

    const second = fallbackModeSelection({
      version: '2020',
      focus: { all: true, categoryIds: [] },
      askedThisSessionIds: [...asked, pool[0].id],
    });
    expect(second.cycleRestarted).toBe(false);
  });

  it('reads Standard caps and pass marks from the plan (D-12)', () => {
    const plan = emptyPlan();
    expect(engineExamLimits(plan)).toEqual({
      questionsAsked: plan.examFormat.questionsAsked,
      passMark: plan.examFormat.passMark,
      failAtIncorrect: plan.examFormat.failAtIncorrect,
    });
  });

  it('uses the 65/20 format limits when the profile selects the special list (D-12)', () => {
    const snapshot = createEmptyLearnerSnapshot('user-1', NOW);
    snapshot.profile.ageResidencyException = 'special_65_20';
    const plan = computePlan(snapshot);

    expect(engineExamLimits(plan)).toEqual({
      questionsAsked: 10,
      passMark: 6,
      failAtIncorrect: 5,
    });
  });
});
