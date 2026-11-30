// @vitest-environment node
// F-17 PLAN-REC-01 PR-16a/16b: scheduler parity against the frozen legacy
// sequences captured before the transcript selectors were retired. The
// generator inputs live here; the expected choices live in the fixture.
import { describe, expect, it } from 'vitest';

import { getBank } from '../bankAdapter';
import { computePlan } from '../index';
import { selectNextItem } from '../scheduler';
import { snapshot } from './fixtures';
import type { RecommendationPlan, TestVersion } from '../types';
import { FOCUS_CATEGORY_IDS, normalizeFocusCategoryId } from '../../../transcript/turn/focus';
import { allItems } from '../../../transcript/turn/bank';
import { createSeededRandom, shuffleWithSeed } from '../../../transcript/turn/seeded-random';
import legacySequences from './fixtures/legacy-sequences.json';

interface StandardFixture {
  version: TestVersion;
  history: number;
  expected: Array<{ itemId: string; bucket: string }>;
}

interface ModeFixture {
  mode: 'study' | 'practice';
  version: TestVersion;
  history: number;
  expected: { itemId: string; cycleRestarted: boolean };
}

const standard = legacySequences.standard as StandardFixture[];
const modes = legacySequences.modes as ModeFixture[];

function planForVersion(version: TestVersion): RecommendationPlan {
  return computePlan(snapshot({
    n400FilingWindow: version === '2008' ? 'before_2025_10_20' : 'on_or_after_2025_10_20',
  }));
}

function masteryFor(history: number, version: TestVersion) {
  const random = createSeededRandom(`mastery-${history}`);
  return getBank(version).items.map((item) => {
    const attempts = Math.floor(random() * 5);
    return {
      itemId: item.id,
      attempts,
      correctCount: Math.floor(random() * (attempts + 1)),
      lastSeenAt: 1_700_000_000_000 + Math.floor(random() * 1_000_000),
      mastered: random() < 0.2,
    };
  });
}

function categoryForHistory(index: number, version: TestVersion): string {
  return FOCUS_CATEGORY_IDS[version][index % FOCUS_CATEGORY_IDS[version].length];
}

describe('recommendation scheduler parity (PR-16a/16b)', () => {
  it('replays frozen Standard sequences for 200 seeded histories', () => {
    const plans: Record<TestVersion, RecommendationPlan> = {
      '2008': planForVersion('2008'),
      '2020': planForVersion('2020'),
    };

    for (const fixture of standard) {
      const plan = plans[fixture.version];
      const mastery = masteryFor(fixture.history, fixture.version);
      const previousMissItemIds = shuffleWithSeed(getBank(fixture.version).items, `misses-${fixture.history}`)
        .slice(0, 5)
        .map((item) => item.id);
      const seed = `exam-${fixture.history}`;
      const askedItemIds: string[] = [];

      for (const expected of fixture.expected) {
        const engine = selectNextItem({
          plan,
          mode: 'standard',
          askedThisSessionIds: askedItemIds,
          seed,
          examState: { askedItemIds, mastery, previousMissItemIds },
        });

        expect(engine, `history ${fixture.history}`).not.toBeNull();
        expect(engine?.itemId, `history ${fixture.history}`).toBe(expected.itemId);
        expect(engine?.bucket, `history ${fixture.history}`).toBe(expected.bucket);
        askedItemIds.push(expected.itemId);
      }
    }
  }, 60000);

  it('replays frozen Study and Practice passes for 200 seeded histories', () => {
    const plans: Record<TestVersion, RecommendationPlan> = {
      '2008': planForVersion('2008'),
      '2020': planForVersion('2020'),
    };

    for (const fixture of modes) {
      const plan = plans[fixture.version];
      const categoryId = categoryForHistory(fixture.history, fixture.version);
      const pool = allItems(fixture.version).filter((item) =>
        normalizeFocusCategoryId(item.studyCategoryId, fixture.version) === categoryId);
      const orderedAskedIds = shuffleWithSeed(pool, `study-${fixture.history}`)
        .slice(0, Math.max(0, pool.length - 2))
        .map((item) => item.id);
      const currentItemId = fixture.history % 3 === 0 ? orderedAskedIds.at(-1) ?? null : null;
      const focus = { categoryIds: [categoryId], all: false };
      const seed = fixture.mode === 'practice' ? `session-${fixture.history}` : undefined;
      const engine = selectNextItem({
        plan,
        mode: fixture.mode,
        focus,
        askedThisSessionIds: orderedAskedIds,
        currentItemId,
        seed,
      });

      expect(engine?.itemId, `${fixture.mode} history ${fixture.history}`).toBe(fixture.expected.itemId);
      expect(engine?.cycleRestarted, `${fixture.mode} history ${fixture.history}`)
        .toBe(fixture.expected.cycleRestarted);
    }
  }, 60000);
});
