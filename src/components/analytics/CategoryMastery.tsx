import { useState } from 'react';
import { Target } from 'lucide-react';
import type { RecommendationItemStatus } from '../../services/apiClient';
import { useDirection } from '../../hooks/useDirection';

type CategoryRow = {
  categoryId: string;
  title: string;
  poolSize: number;
  seen: number;
  coverage: number;
  statusCounts: Record<RecommendationItemStatus, number>;
  dueCount: number;
};

export interface CategoryMasteryLabels {
  sectionTitle: string;
  strong: string;
  learning: string;
  needsReview: string;
  newCategory: string;
  seen: string;
  due: string;
  buildingEvidence: string;
  engineOff: string;
  degraded: string;
  weakest: string;
  details: string;
  hideDetails: string;
}

interface CategoryMasteryProps {
  categories: readonly CategoryRow[];
  bankTotal: number;
  testVersion: string;
  labels: CategoryMasteryLabels;
  direction: ReturnType<typeof useDirection>;
  engineOff: boolean;
  degraded: boolean;
}

const segmentOf = (row: CategoryRow, key: 'strong' | 'learning' | 'needsReview' | 'new'): number => {
  switch (key) {
    case 'strong':
      return row.statusCounts.mastered + row.statusCounts.solid;
    case 'learning':
      return row.statusCounts.learning + row.statusCounts.shaky;
    case 'needsReview':
      return row.statusCounts.lapsed;
    case 'new':
      return row.statusCounts.unseen;
  }
};

const SEGMENTS: Array<{
  key: 'strong' | 'learning' | 'needsReview' | 'new';
  color: string;
}> = [
  { key: 'strong', color: 'bg-emerald-600' },
  { key: 'learning', color: 'bg-blue-600' },
  { key: 'needsReview', color: 'bg-amber-500' },
  { key: 'new', color: 'bg-immigo-gray-200 dark:bg-gray-600' },
];

export function CategoryMastery({
  categories,
  bankTotal,
  testVersion,
  labels,
  direction,
  engineOff,
  degraded,
}: CategoryMasteryProps): JSX.Element {
  const totalStrong = categories.reduce(
    (sum, row) => sum + row.statusCounts.mastered + row.statusCounts.solid,
    0,
  );
  const totalSeen = categories.reduce((sum, row) => sum + row.seen, 0);
  const totalDue = categories.reduce((sum, row) => sum + row.dueCount, 0);

  // Weakest = lowest strong share among categories that have been seen at least once.
  let weakestId: string | null = null;
  let weakestShare = 1;
  for (const row of categories) {
    if (row.seen > 0) {
      const share = (row.statusCounts.mastered + row.statusCounts.solid) / row.seen;
      if (share < weakestShare) {
        weakestShare = share;
        weakestId = row.categoryId;
      }
    }
  }

  const [expandedId, setExpandedId] = useState<string | null>(null);

  const header = `${labels.sectionTitle} · ${testVersion} (${bankTotal})`;

  if (engineOff || categories.length === 0) {
    return (
      <section
        dir={direction}
        data-testid="mastery-section"
        className="shrink-0 rounded-lg border border-immigo-gray-200 bg-star-white p-2.5 dark:border-gray-700 dark:bg-gray-800"
      >
        <h3 data-testid="mastery-header" className="text-xs font-semibold text-immigo-gray-600 dark:text-gray-300">
          {header}
        </h3>
        <p data-testid="mastery-empty-message" className="mt-1 text-[11px] text-immigo-gray-500 dark:text-gray-400">
          {engineOff ? labels.engineOff : labels.buildingEvidence}
        </p>
      </section>
    );
  }

  return (
    <section
      dir={direction}
      data-testid="mastery-section"
      className="shrink-0 rounded-lg border border-immigo-gray-200 bg-star-white p-2.5 dark:border-gray-700 dark:bg-gray-800"
    >
      <h3 data-testid="mastery-header" className="text-xs font-semibold text-immigo-gray-600 dark:text-gray-300">
        {header}
      </h3>
      <div data-testid="mastery-summary" className="mt-1 text-[11px] font-bold text-deep-navy dark:text-gray-100">
        <span>{totalStrong}</span>{' '}
        <span>{labels.strong}</span>{' · '}
        <span>{totalSeen}</span>{' '}
        <span>{labels.seen}</span>{' · '}
        <span>{totalDue}</span>{' '}
        <span>{labels.due}</span>
      </div>
      {degraded && (
        <p data-testid="mastery-degraded-note" className="mt-1 text-[10px] text-immigo-gray-500 dark:text-gray-400">
          {labels.degraded}
        </p>
      )}
      <div className="mt-1.5 space-y-1">
        {categories.map((row) => {
          const strong = segmentOf(row, 'strong');
          const learning = segmentOf(row, 'learning');
          const needsReview = segmentOf(row, 'needsReview');
          const newCat = segmentOf(row, 'new');
          const isWeakest = row.categoryId === weakestId;
          const expanded = expandedId === row.categoryId;
          const pool = row.poolSize;
          return (
            <button
              type="button"
              key={row.categoryId}
              data-testid={`mastery-category-${row.categoryId}`}
              aria-expanded={expanded}
              aria-controls={`mastery-details-${row.categoryId}`}
              onClick={() => setExpandedId(expanded ? null : row.categoryId)}
              className="w-full shrink-0 flex items-center justify-between gap-2 p-1.5 rounded-lg border border-transparent hover:bg-immigo-gray-50 dark:hover:bg-gray-700/50 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-600"
            >
              <div className="min-w-0 flex-1 flex items-center gap-2">
                <span className="text-xs font-semibold text-immigo-gray-700 dark:text-gray-200 truncate">
                  {row.title}
                </span>
                {isWeakest && (
                  <span data-testid="mastery-weakest-marker" className="flex items-center gap-1 text-[10px] font-semibold text-art-red-600" title={labels.weakest}>
                    <Target className="w-3 h-3" aria-hidden="true" />
                    {labels.weakest}
                  </span>
                )}
                <span className="text-[10px] font-semibold text-immigo-gray-500 dark:text-gray-400 ms-auto">
                  {row.seen === 0 ? labels.buildingEvidence : `${strong}/${pool} ${labels.strong}`}
                </span>
                {row.dueCount > 0 && (
                  <span data-testid="mastery-due-badge" className="text-[10px] font-semibold text-art-blue-600 dark:text-art-blue-400 whitespace-nowrap">
                    {row.dueCount} {labels.due}
                  </span>
                )}
              </div>
              <div
                role="img"
                aria-label={`${strong} ${labels.strong} · ${learning} ${labels.learning} · ${needsReview} ${labels.needsReview} · ${newCat} ${labels.newCategory} of ${pool}`}
                className="mt-0.5 h-2 w-full overflow-hidden rounded-full bg-immigo-gray-200 dark:bg-gray-700"
              >
                {SEGMENTS.map((segment) => {
                  const count = segmentOf(row, segment.key);
                  return count > 0 ? (
                    <span
                      key={segment.key}
                      className={`h-full ${segment.color}`}
                      style={{ width: `${(count / pool) * 100}%`, minWidth: 2 }}
                    />
                  ) : null;
                })}
              </div>
              {expanded && (
                <div data-testid="mastery-details" id={`mastery-details-${row.categoryId}`} className="mt-1 text-[10px] text-immigo-gray-500 dark:text-gray-400">
                  {strong} {labels.strong} · {learning} {labels.learning} · {needsReview} {labels.needsReview} · {newCat} {labels.newCategory}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
