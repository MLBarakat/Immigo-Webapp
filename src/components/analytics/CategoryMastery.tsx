import { Flag, Layers } from 'lucide-react';
import type { RecommendationItemStatus } from '../../services/apiClient';
import { useDirection } from '../../hooks/useDirection';
import { useState } from 'react';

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
  masteryDetailsOpen: boolean;
  onToggleMasteryDetails: () => void;
}

const segmentOf = (
  row: CategoryRow,
  key: 'strong' | 'learning' | 'needsReview' | 'new',
): number => {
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
  masteryDetailsOpen,
  onToggleMasteryDetails,
}: CategoryMasteryProps): JSX.Element {
  const [isExpanded, setIsExpanded] = useState(masteryDetailsOpen);

  const totalStrong = categories.reduce(
    (sum, row) => sum + row.statusCounts.mastered + row.statusCounts.solid,
    0,
  );
  const totalSeen = categories.reduce((sum, row) => sum + row.seen, 0);
  const totalDue = categories.reduce((sum, row) => sum + row.dueCount, 0);
  const _learningCount = categories.reduce(
    (sum, row) => sum + row.statusCounts.learning + row.statusCounts.shaky,
    0,
  );
  const _needsReviewCount = categories.reduce(
    (sum, row) => sum + row.statusCounts.lapsed,
    0,
  );
  const _newCount = categories.reduce(
    (sum, row) => sum + row.statusCounts.unseen,
    0,
  );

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

  const coveragePct = bankTotal > 0 ? Math.round((totalSeen / bankTotal) * 100) : null;

  if (engineOff || categories.length === 0) {
    return (
      <section
        dir={direction}
        data-testid="mastery-section"
        className="shrink-0 rounded-lg border border-immigo-gray-200 bg-star-white p-2.5 dark:border-gray-700 dark:bg-gray-800"
      >
        <h3 data-testid="mastery-header" className="text-xs font-semibold text-immigo-gray-600 dark:text-gray-300">
          {labels.sectionTitle} · {testVersion} ({bankTotal})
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
      {/* Header */}
      <div className={`mb-2 flex items-center gap-2 ${direction === 'rtl' ? 'flex-row-reverse' : 'flex-row'}`}>
        <Layers className="w-4 h-4 shrink-0 text-art-blue-600 dark:text-art-blue-200" aria-hidden="true" />
        <h3 data-testid="mastery-header" className="text-xs font-semibold uppercase tracking-widest text-immigo-gray-600">
          {labels.sectionTitle} · {testVersion} ({bankTotal})
        </h3>
        <button
          type="button"
          onClick={() => { setIsExpanded(!isExpanded); onToggleMasteryDetails(); }}
          aria-expanded={isExpanded}
          aria-controls="mastery-details-body"
          className="ml-auto text-[10px] font-semibold text-art-blue-600 dark:text-art-blue-400 underline underline-offset-2 hover:text-art-blue-700 dark:hover:text-art-blue-300"
        >
          {isExpanded ? labels.hideDetails : labels.details}
        </button>
      </div>
      {degraded && (
        <p data-testid="mastery-degraded-note" className="mt-1 text-[10px] text-immigo-gray-500 dark:text-gray-400">
          {labels.degraded}
        </p>
      )}

      {/* Collapsed summary */}
      {!isExpanded && (
        <div className="mt-2 pt-2 border-t border-immigo-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between gap-4 text-xs text-deep-navy dark:text-gray-200 mb-1">
            <span>{totalStrong} {labels.strong}</span>
            <span>{totalSeen} {labels.seen}</span>
            <span>{totalDue} {labels.due}</span>
            <span data-testid="mastery-summary">
              {totalStrong} {labels.strong} · {totalSeen} {labels.seen} · {totalDue} {labels.due}
            </span>
          </div>
          <div className="w-full overflow-hidden rounded-full bg-immigo-gray-200 dark:bg-gray-700 h-2">
            {coveragePct !== null && (
              <span
                className="h-full bg-emerald-600"
                style={{ width: `${coveragePct}%` }}
                aria-label={`${totalSeen} / ${bankTotal} seen`}
              />
            )}
          </div>
          <p className="mt-1 text-[10px] text-immigo-gray-500 dark:text-gray-400 text-center">
            {bankTotal > 0 ? `${totalSeen} / ${bankTotal} ${labels.seen}` : labels.buildingEvidence}
          </p>
        </div>
      )}

      {/* Category rows - always visible */}
      <div className="mt-2 pt-2 border-t border-immigo-gray-200 dark:border-gray-700 space-y-2">
        {categories.map(row => {
          const strong = segmentOf(row, 'strong');
          const pool = row.poolSize;
          const isWeakest = row.categoryId === weakestId;
          return (
            <button
              type="button"
              key={row.categoryId}
              data-testid={`mastery-category-${row.categoryId}`}
              onClick={() => setIsExpanded(!isExpanded)}
              className="w-full shrink-0 flex flex-col gap-1.5 p-1.5 rounded-lg border border-transparent hover:bg-immigo-gray-50 dark:hover:bg-gray-700/50 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-600"
            >
              {/* Line 1: title + weakest marker + strong/seen + due badge */}
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-xs font-semibold text-immigo-gray-700 dark:text-gray-200 truncate">
                  {row.title}{row.seen === 0 && ` ${labels.buildingEvidence}`}
                </span>
                {isWeakest && (
                  <span data-testid="mastery-weakest-marker" className="flex items-center gap-1 text-[10px] font-semibold text-art-red-600" title={labels.weakest}>
                    <Flag className="w-3 h-3" aria-hidden="true" />
                    {labels.weakest}
                  </span>
                )}
                <span className="text-[10px] font-semibold text-immigo-gray-500 dark:text-gray-400 whitespace-nowrap">
                  {strong} {labels.strong} · {row.seen} {labels.seen}
                </span>
                {row.dueCount > 0 && (
                  <span data-testid="mastery-due-badge" className="text-[10px] font-semibold text-art-blue-600 dark:text-art-blue-400 whitespace-nowrap">
                    {row.dueCount} {labels.due}
                  </span>
                )}
              </div>
              {/* Line 2: seen/pool */}
              <p className="text-[10px] text-immigo-gray-500 dark:text-gray-400 min-w-0">
                {row.seen} / {pool} {labels.seen}
              </p>
              {/* Line 3: separate segmented bar below text */}
              <div
                role="img"
                aria-label={`${strong} ${labels.strong} · ${segmentOf(row, 'learning')} ${labels.learning} · ${segmentOf(row, 'needsReview')} ${labels.needsReview} · ${segmentOf(row, 'new')} ${labels.newCategory} of ${pool}`}
                className="mt-0.5 h-2 w-full overflow-hidden rounded-full bg-immigo-gray-200 dark:bg-gray-700"
              >
                {SEGMENTS.map((segment) => {
                  const count = segmentOf(row, segment.key);
                  return count > 0 && pool > 0 ? (
                    <span
                      key={segment.key}
                      className="h-full ${segment.color}"
                      style={{ width: `${(count / pool) * 100}%`, minWidth: 2 }}
                    />
                  ) : null;
                })}
              </div>
            </button>
          );
        })}
      </div>

      {/* Expanded details section */}
      {isExpanded && (
        <div data-testid="mastery-details" className="mt-2 pt-2 border-t border-immigo-gray-200 dark:border-gray-700 space-y-2">
          <p className="text-[10px] text-immigo-gray-500 dark:text-gray-400">
            {totalStrong} {labels.strong} · {_learningCount} {labels.learning} · {_needsReviewCount} {labels.needsReview} · {_newCount} {labels.newCategory}
          </p>
        </div>
      )}
    </section>
  );
}