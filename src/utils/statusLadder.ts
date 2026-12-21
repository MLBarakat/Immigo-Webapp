/**
 * §4.2 question-status ladder (D-16).
 *
 * Engine statuses are internal; learners only ever see four ladder states.
 * This module owns the mapping so every surface (Coverage, Brief, report)
 * agrees. "Due today" is not a status: it is a count derived from `dueCount`.
 */
import type { RecommendationItemStatus } from '../services/apiClient';

export type LadderStatus = 'notStarted' | 'learning' | 'strong' | 'reviewAgain';

export const LADDER_ORDER: readonly LadderStatus[] = [
  'reviewAgain',
  'learning',
  'notStarted',
  'strong',
];

/** The single engine-status → ladder mapping. */
export function toLadder(status: RecommendationItemStatus): LadderStatus {
  switch (status) {
    case 'unseen':
      return 'notStarted';
    case 'learning':
    case 'shaky':
      return 'learning';
    case 'solid':
    case 'mastered':
      return 'strong';
    case 'lapsed':
      return 'reviewAgain';
    default:
      return 'notStarted';
  }
}

export interface LadderCounts {
  notStarted: number;
  learning: number;
  strong: number;
  reviewAgain: number;
}

/** Sum engine status counts through the ladder. */
export function countLadder(
  statusCounts: Readonly<Record<RecommendationItemStatus, number>>,
): LadderCounts {
  const counts: LadderCounts = {
    notStarted: 0,
    learning: 0,
    strong: 0,
    reviewAgain: 0,
  };
  for (const [status, count] of Object.entries(statusCounts)) {
    counts[toLadder(status as RecommendationItemStatus)] += count;
  }
  return counts;
}

export function addLadderCounts(a: LadderCounts, b: LadderCounts): LadderCounts {
  return {
    notStarted: a.notStarted + b.notStarted,
    learning: a.learning + b.learning,
    strong: a.strong + b.strong,
    reviewAgain: a.reviewAgain + b.reviewAgain,
  };
}

export function emptyLadderCounts(): LadderCounts {
  return { notStarted: 0, learning: 0, strong: 0, reviewAgain: 0 };
}

/**
 * Tailwind text-colour token for one ladder state; the only colour source for
 * status bars. SegmentBar paints with `currentColor`, so these must be `text-*`
 * classes (a `bg-*` class leaves the bar black). Names stay literal so Tailwind
 * can see them.
 */
export const LADDER_CLASS: Record<LadderStatus, string> = {
  notStarted: 'text-status-not-started',
  learning: 'text-status-learning',
  strong: 'text-status-strong',
  reviewAgain: 'text-status-review',
};
