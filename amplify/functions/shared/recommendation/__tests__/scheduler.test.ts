// @vitest-environment node
// F-17 PLAN-REC-01 PR-08a: scheduler parity against the still-live legacy
// selectors. These tests call production code on both sides; they do not
// reimplement either selector.
import { describe, expect, it } from 'vitest';
import { getBank } from '../bankAdapter';
import { computePlan } from '../index';
import { selectNextItem } from '../scheduler';
import { snapshot } from './fixtures';
import { allItems } from '../../../transcript/turn/bank';
import { FOCUS_CATEGORY_IDS, normalizeFocusCategoryId } from '../../../transcript/turn/focus';
import {
  selectFocusedPracticeQuestion,
  selectFocusedStudyQuestion,
} from '../../../transcript/turn/focus';
import { selectNextMockExamSelection } from '../../../transcript/turn/mock-exam-selector';
import { createSeededRandom, shuffleWithSeed } from '../../../transcript/turn/seeded-random';
import type { RecommendationPlan, TestVersion } from '../types';

function planForVersion(version: TestVersion): RecommendationPlan {
  return computePlan(snapshot({
    n400FilingWindow: version === '2008' ? 'before_2025_10_20' : 'on_or_after_2025_10_20',
  }));
}

function versionForHistory(index: number): TestVersion {
  return index % 2 === 0 ? '2020' : '2008';
}

function categoryForHistory(index: number, version: TestVersion): string {
  return FOCUS_CATEGORY_IDS[version][index % FOCUS_CATEGORY_IDS[version].length];
}

describe('recommendation scheduler parity (PR-08a)', () => {
  it('matches the legacy Standard selector for 200 seeded histories', () => {
    const plans: Record<TestVersion, RecommendationPlan> = {
      '2008': planForVersion('2008'),
      '2020': planForVersion('2020'),
    };

    for (let history = 0; history < 200; history += 1) {
      const version = versionForHistory(history);
      const plan = plans[version];
      const items = getBank(version).items;
      const random = createSeededRandom(`mastery-${history}`);
      const mastery = items.map((item) => {
        const attempts = Math.floor(random() * 5);
        return {
          itemId: item.id,
          attempts,
          correctCount: Math.floor(random() * (attempts + 1)),
          lastSeenAt: 1_700_000_000_000 + Math.floor(random() * 1_000_000),
          mastered: random() < 0.2,
        };
      });
      const previousMissItemIds = shuffleWithSeed(items, `misses-${history}`)
        .slice(0, 5)
        .map((item) => item.id);
      const seed = `exam-${history}`;
      const askedItemIds: string[] = [];
      const questionCount = version === '2020' ? 20 : 10;

      for (let question = 0; question < questionCount; question += 1) {
        const legacy = selectNextMockExamSelection({
          version,
          askedItemIds,
          mastery,
          previousMissItemIds,
          seed,
        });
        const engine = selectNextItem({
          plan,
          mode: 'standard',
          askedThisSessionIds: askedItemIds,
          seed,
          examState: { askedItemIds, mastery, previousMissItemIds },
        });

        expect(legacy, `history ${history} question ${question}`).not.toBeNull();
        expect(engine, `history ${history} question ${question}`).not.toBeNull();
        expect(engine?.itemId).toBe(legacy?.item.id);
        expect(engine?.bucket).toBe(legacy?.bucket);
        askedItemIds.push(legacy?.item.id ?? engine?.itemId ?? '');
      }
    }
  }, 60000);

  it('matches legacy Study bank-order passes for 200 seeded histories', () => {
    const plans: Record<TestVersion, RecommendationPlan> = {
      '2008': planForVersion('2008'),
      '2020': planForVersion('2020'),
    };

    for (let history = 0; history < 200; history += 1) {
      const version = versionForHistory(history);
      const plan = plans[version];
      const categoryId = categoryForHistory(history, version);
      const pool = allItems(version).filter((item) =>
        normalizeFocusCategoryId(item.studyCategoryId, version) === categoryId);
      const orderedAskedIds = shuffleWithSeed(pool, `study-${history}`)
        .slice(0, Math.max(0, pool.length - 2))
        .map((item) => item.id);
      const currentItemId = history % 3 === 0 ? orderedAskedIds.at(-1) ?? null : null;
      const legacy = selectFocusedStudyQuestion(version, [categoryId], orderedAskedIds, currentItemId);
      const engine = selectNextItem({
        plan,
        mode: 'study',
        focus: { categoryIds: [categoryId], all: false },
        askedThisSessionIds: orderedAskedIds,
        currentItemId,
      });

      expect(engine?.itemId, `history ${history}`).toBe(legacy.item.id);
      expect(engine?.cycleRestarted, `history ${history}`).toBe(legacy.cycleRestarted);
    }
  }, 60000);

  it('matches legacy Practice passes outside deferred review slots for 200 seeded histories', () => {
    const plans: Record<TestVersion, RecommendationPlan> = {
      '2008': planForVersion('2008'),
      '2020': planForVersion('2020'),
    };

    for (let history = 0; history < 200; history += 1) {
      const version = versionForHistory(history);
      const plan = plans[version];
      const categoryId = categoryForHistory(history, version);
      const pool = allItems(version).filter((item) =>
        normalizeFocusCategoryId(item.studyCategoryId, version) === categoryId);
      const orderedAskedIds = shuffleWithSeed(pool, `practice-${history}`)
        .slice(0, Math.max(0, pool.length - 2))
        .map((item) => item.id);
      const currentItemId = history % 3 === 0 ? orderedAskedIds.at(-1) ?? null : null;
      const seed = `session-${history}`;
      const legacy = selectFocusedPracticeQuestion(version, [categoryId], orderedAskedIds, currentItemId, { seed });
      const engine = selectNextItem({
        plan,
        mode: 'practice',
        focus: { categoryIds: [categoryId], all: false },
        askedThisSessionIds: orderedAskedIds,
        currentItemId,
        seed,
      });

      expect(engine?.itemId, `history ${history}`).toBe(legacy.item.id);
      expect(engine?.cycleRestarted, `history ${history}`).toBe(legacy.cycleRestarted);
    }
  }, 60000);
});
