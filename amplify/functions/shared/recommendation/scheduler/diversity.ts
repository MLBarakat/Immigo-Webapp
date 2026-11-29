// F-17 PLAN-REC-01 PR-08a: topic diversity for engine schedulers.
// Ported from transcript/turn/topic-diversity.ts with BankItem in place of the
// legacy CivicsItem. Targets, aliases and relaxation order are unchanged.

import type { BankItem, TestVersion } from '../types';

const CATEGORY_ALIASES: Readonly<Record<string, string>> = {
  'the-1800s': '1800s',
  'recent-american-history': 'recent-history',
};

export interface TopicDiversityTargets {
  minCategories: number;
  maxPerCategory: number;
  maxConsecutive: number;
}

export const TOPIC_DIVERSITY_TARGETS: Record<TestVersion, TopicDiversityTargets> = {
  '2020': { minCategories: 6, maxPerCategory: 3, maxConsecutive: 2 },
  '2008': { minCategories: 5, maxPerCategory: 3, maxConsecutive: 2 },
};

export const PRACTICE_DIVERSITY_WINDOW: Record<TestVersion, number> = {
  '2020': 8,
  '2008': 10,
};

export const CLUSTER_QUIET_WINDOW = 3;

export type DiversityRelaxation =
  | 'cluster-quiet'
  | 'max-consecutive'
  | 'category-cap'
  | 'category-coverage';

export interface ActiveConstraints {
  clusterQuiet: boolean;
  maxConsecutive: boolean;
  categoryCap: boolean;
  categoryCoverage: boolean;
}

export const RELAXATION_LADDER: Array<{ active: ActiveConstraints; relaxed: DiversityRelaxation[] }> = [
  {
    active: { clusterQuiet: true, maxConsecutive: true, categoryCap: true, categoryCoverage: true },
    relaxed: [],
  },
  {
    active: { clusterQuiet: false, maxConsecutive: true, categoryCap: true, categoryCoverage: true },
    relaxed: ['cluster-quiet'],
  },
  {
    active: { clusterQuiet: false, maxConsecutive: false, categoryCap: true, categoryCoverage: true },
    relaxed: ['cluster-quiet', 'max-consecutive'],
  },
  {
    active: { clusterQuiet: false, maxConsecutive: false, categoryCap: false, categoryCoverage: true },
    relaxed: ['cluster-quiet', 'max-consecutive', 'category-cap'],
  },
  {
    active: { clusterQuiet: false, maxConsecutive: false, categoryCap: false, categoryCoverage: false },
    relaxed: ['cluster-quiet', 'max-consecutive', 'category-cap', 'category-coverage'],
  },
];

export const STRICT_DIVERSITY: ActiveConstraints = {
  clusterQuiet: true,
  maxConsecutive: true,
  categoryCap: true,
  categoryCoverage: true,
};

export function topicCategory(item: BankItem): string {
  const raw = item.studyCategoryId?.trim().toLowerCase();
  if (!raw) return 'unknown';
  return CATEGORY_ALIASES[raw] ?? raw;
}

export function topicCluster(item: BankItem): string {
  return item.topicCluster ?? topicCategory(item);
}

export interface DiversityScope {
  version: TestVersion;
  history: readonly BankItem[];
  scopeSize: number;
  activeConstraints?: ActiveConstraints;
}

export interface DiversityChoice {
  item: BankItem;
  relaxations: DiversityRelaxation[];
}

function distinctCategoryCount(items: readonly BankItem[]): number {
  return new Set(items.map(topicCategory)).size;
}

function categoryCount(items: readonly BankItem[], category: string): number {
  let count = 0;
  for (const item of items) {
    if (topicCategory(item) === category) count += 1;
  }
  return count;
}

function violates(
  candidate: BankItem,
  scope: DiversityScope,
  active: ActiveConstraints,
): DiversityRelaxation | null {
  const history = scope.history;
  const targets = TOPIC_DIVERSITY_TARGETS[scope.version];
  const category = topicCategory(candidate);
  const cluster = topicCluster(candidate);

  if (active.clusterQuiet) {
    const quietWindow = history.slice(-CLUSTER_QUIET_WINDOW);
    if (quietWindow.some((item) => topicCluster(item) === cluster)) return 'cluster-quiet';
  }

  if (active.maxConsecutive) {
    const tail = history.slice(-targets.maxConsecutive);
    if (tail.length === targets.maxConsecutive
      && tail.every((item) => topicCategory(item) === category)) {
      return 'max-consecutive';
    }
  }

  if (active.categoryCap && categoryCount(history, category) >= targets.maxPerCategory) {
    return 'category-cap';
  }

  if (active.categoryCoverage) {
    const remainingAfterPick = Math.max(0, scope.scopeSize - history.length - 1);
    const seen = history.some((item) => topicCategory(item) === category);
    if (seen && distinctCategoryCount(history) + remainingAfterPick < targets.minCategories) {
      return 'category-coverage';
    }
  }

  return null;
}

export function chooseDiverseCandidate(
  candidates: readonly BankItem[],
  scope: DiversityScope,
): DiversityChoice | null {
  if (candidates.length === 0) return null;

  const levels = scope.activeConstraints
    ? [{ active: scope.activeConstraints, relaxed: [] as DiversityRelaxation[] }]
    : RELAXATION_LADDER;

  for (const level of levels) {
    for (const candidate of candidates) {
      if (!violates(candidate, scope, level.active)) {
        return { item: candidate, relaxations: level.relaxed };
      }
    }
  }

  return scope.activeConstraints ? null : { item: candidates[0], relaxations: [] };
}
