// F-17 PLAN-REC-01 PR-08a: Standard Interview scheduler.
// Ported from transcript/turn/mock-exam-selector.ts with BankItem in place of
// CivicsItem. The 40/40/20 running quota, candidate ordering, diversity ladder
// and exam-id seeding are unchanged so parity with the live selector is exact.

import type {
  BankItem,
  ExamMasterySnapshot,
  ReasonCode,
  RecommendationPlan,
  SelectedItem,
  SelectNextItemInput,
} from '../types';
import {
  chooseDiverseCandidate,
  RELAXATION_LADDER,
  type DiversityScope,
} from './diversity';
import { planPoolItems } from './pool';
import { shuffleWithSeed } from './seededRandom';

type Bucket = 'new' | 'weak' | 'review';

const TARGET_SHARES: Record<Bucket, number> = { new: 0.4, weak: 0.4, review: 0.2 };
const TIE_ORDER: Bucket[] = ['new', 'weak', 'review'];

function itemOrder(item: BankItem): number {
  return item.number ?? Number.MAX_SAFE_INTEGER;
}

function byItemOrder(a: BankItem, b: BankItem): number {
  const numberDelta = itemOrder(a) - itemOrder(b);
  return numberDelta !== 0 ? numberDelta : a.id.localeCompare(b.id);
}

function masteryPct(snapshot: ExamMasterySnapshot): number {
  if (snapshot.attempts <= 0) return 0;
  return snapshot.correctCount / snapshot.attempts;
}

function questionBucket(
  itemId: string,
  mastery: ReadonlyMap<string, ExamMasterySnapshot>,
): Bucket {
  const snapshot = mastery.get(itemId);
  if (!snapshot || snapshot.attempts <= 0) return 'new';
  return snapshot.mastered ? 'review' : 'weak';
}

function candidatePool(
  bucket: Bucket,
  items: readonly BankItem[],
  mastery: ReadonlyMap<string, ExamMasterySnapshot>,
  asked: ReadonlySet<string>,
  previousMisses: ReadonlySet<string>,
): BankItem[] {
  return items
    .filter((item) => !asked.has(item.id))
    .filter((item) => questionBucket(item.id, mastery) === bucket)
    .sort((a, b) => {
      const aSnapshot = mastery.get(a.id);
      const bSnapshot = mastery.get(b.id);
      if (bucket === 'review') {
        const aSeen = aSnapshot?.lastSeenAt ?? 0;
        const bSeen = bSnapshot?.lastSeenAt ?? 0;
        if (aSeen !== bSeen) return aSeen - bSeen;
        return byItemOrder(a, b);
      }
      if (bucket === 'weak') {
        const aMiss = previousMisses.has(a.id) ? 1 : 0;
        const bMiss = previousMisses.has(b.id) ? 1 : 0;
        if (aMiss !== bMiss) return bMiss - aMiss;
        const aPct = aSnapshot ? masteryPct(aSnapshot) : 0;
        const bPct = bSnapshot ? masteryPct(bSnapshot) : 0;
        if (aPct !== bPct) return aPct - bPct;
        const aSeen = aSnapshot?.lastSeenAt ?? 0;
        const bSeen = bSnapshot?.lastSeenAt ?? 0;
        if (aSeen !== bSeen) return aSeen - bSeen;
        return byItemOrder(a, b);
      }
      return byItemOrder(a, b);
    });
}

function askedCounts(
  askedIds: readonly string[],
  mastery: ReadonlyMap<string, ExamMasterySnapshot>,
): Record<Bucket, number> {
  const counts: Record<Bucket, number> = { new: 0, weak: 0, review: 0 };
  for (const itemId of askedIds) counts[questionBucket(itemId, mastery)] += 1;
  return counts;
}

/** The bucket furthest below its running target. Ties: new, weak, review. */
function selectQuestionBucket(
  askedIds: readonly string[],
  mastery: ReadonlyMap<string, ExamMasterySnapshot>,
): Bucket {
  const nextTotal = askedIds.length + 1;
  const counts = askedCounts(askedIds, mastery);
  let selected: Bucket = TIE_ORDER[0];
  let selectedDeficit = Number.NEGATIVE_INFINITY;
  for (const bucket of TIE_ORDER) {
    const deficit = TARGET_SHARES[bucket] * nextTotal - counts[bucket];
    if (deficit > selectedDeficit + Number.EPSILON) {
      selected = bucket;
      selectedDeficit = deficit;
    }
  }
  return selected;
}

function reasonForBucket(bucket: Bucket): ReasonCode {
  if (bucket === 'review') return 'ITEMS_DUE';
  if (bucket === 'weak') return 'CATEGORY_WEAK';
  return 'CATEGORY_NEW';
}

function selected(item: BankItem, bucket: Bucket): SelectedItem {
  return {
    itemId: item.id,
    bucket,
    reasonCode: reasonForBucket(bucket),
    cycleRestarted: false,
  };
}

export function selectStandardItem(input: SelectNextItemInput): SelectedItem | null {
  const plan: RecommendationPlan = input.plan;
  const questionCount = plan.examFormat.questionsAsked;
  const askedIds = input.askedThisSessionIds;
  if (questionCount <= 0 || askedIds.length >= questionCount) return null;

  const version = plan.examFormat.testVersion;
  const items = planPoolItems(plan);
  const examState = input.examState ?? {
    askedItemIds: askedIds,
    mastery: [],
    previousMissItemIds: [],
  };
  const mastery = new Map(examState.mastery.map((snapshot) => [snapshot.itemId, snapshot]));
  const asked = new Set(askedIds);
  const previousMisses = new Set(examState.previousMissItemIds);
  const pools: Record<Bucket, BankItem[]> = {
    new: candidatePool('new', items, mastery, asked, previousMisses),
    weak: candidatePool('weak', items, mastery, asked, previousMisses),
    review: candidatePool('review', items, mastery, asked, previousMisses),
  };

  const preferred = selectQuestionBucket(askedIds, mastery);
  const scope: DiversityScope = {
    version,
    history: askedIds
      .map((id) => items.find((item) => item.id === id))
      .filter((item): item is BankItem => Boolean(item)),
    scopeSize: questionCount,
  };
  const bucketOrder: Bucket[] = [preferred, ...TIE_ORDER.filter((bucket) => bucket !== preferred)];
  const orderedPool = (bucket: Bucket): BankItem[] =>
    input.seed ? shuffleWithSeed(pools[bucket], input.seed) : pools[bucket];

  for (const level of RELAXATION_LADDER) {
    for (const bucket of bucketOrder) {
      const ordered = orderedPool(bucket);
      if (ordered.length === 0) continue;
      const choice = chooseDiverseCandidate(ordered, { ...scope, activeConstraints: level.active });
      if (choice) return selected(choice.item, bucket);
    }
  }

  // Final safety net: a pool that passed every constraint check should already
  // have returned. Keep the legacy guarantee of never asking an used item.
  for (const bucket of TIE_ORDER) {
    const item = orderedPool(bucket).find((candidate) => !asked.has(candidate.id));
    if (item) return selected(item, bucket);
  }
  return null;
}
