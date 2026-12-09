import type { RecommendationItemStatus } from '../../services/apiClient';
import { useDirection } from '../../hooks/useDirection';
import { SegmentBar, type SegmentDatum } from '../charts/SegmentBar';
import { IDENTITY_ICONS } from '../../constants/iconRegistry';
import {
  countLadder,
  addLadderCounts,
  emptyLadderCounts,
  LADDER_CLASS,
  type LadderCounts,
} from '../../utils/statusLadder';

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
  showDetails: string;
  hideDetails: string;
  dueToday: string;
}

interface CategoryMasteryProps {
  categories: readonly CategoryRow[];
  bankTotal: number;
  testVersion: string;
  labels: CategoryMasteryLabels;
  engineOff: boolean;
  degraded: boolean;
  /** 'preview' is mounted by the collapsed disclosure; 'full' is the body. */
  variant: 'preview' | 'full';
  /** Called by the preview link; the panel owns the layout key. */
  onExpand?: () => void;
  /** Called by the expanded "Hide focus area details" link. */
  onCollapse?: () => void;
}

const WeakestIcon = IDENTITY_ICONS['mastery.weakest'];

function ladderSegments(counts: LadderCounts, labels: CategoryMasteryLabels): SegmentDatum[] {
  return [
    { key: 'strong', label: labels.strong, count: counts.strong, colorClass: LADDER_CLASS.strong },
    { key: 'learning', label: labels.learning, count: counts.learning, colorClass: LADDER_CLASS.learning },
    { key: 'reviewAgain', label: labels.needsReview, count: counts.reviewAgain, colorClass: LADDER_CLASS.reviewAgain },
    { key: 'notStarted', label: labels.newCategory, count: counts.notStarted, colorClass: LADDER_CLASS.notStarted },
  ];
}

function ladderLine(counts: LadderCounts, labels: CategoryMasteryLabels): string {
  return [
    `${counts.strong} ${labels.strong}`,
    `${counts.learning} ${labels.learning}`,
    `${counts.reviewAgain} ${labels.needsReview}`,
    `${counts.notStarted} ${labels.newCategory}`,
  ].join(' · ');
}

/**
 * Question Bank Coverage (D-7). Read-only view of the server plan's focus-area
 * status counts. Coverage is never called mastery, and 2008/2020 never mix.
 */
export function CategoryMastery({
  categories,
  bankTotal,
  testVersion,
  labels,
  engineOff,
  degraded,
  variant,
  onExpand,
  onCollapse,
}: CategoryMasteryProps): JSX.Element {
  const direction = useDirection();
  const header = `${labels.sectionTitle} · ${testVersion} (${bankTotal})`;

  if (engineOff || categories.length === 0) {
    return (
      <div dir={direction} data-testid="mastery-section">
        <h3 data-testid="mastery-header" className="text-xs font-semibold text-immigo-gray-600 dark:text-gray-300">
          {header}
        </h3>
        <p data-testid="mastery-empty-message" className="mt-1 text-[11px] text-immigo-gray-500 dark:text-gray-400">
          {engineOff ? labels.engineOff : labels.buildingEvidence}
        </p>
      </div>
    );
  }

  const totals = categories.reduce<LadderCounts>(
    (sum, row) => addLadderCounts(sum, countLadder(row.statusCounts)),
    emptyLadderCounts(),
  );
  const totalSeen = categories.reduce((sum, row) => sum + row.seen, 0);
  const totalDue = categories.reduce((sum, row) => sum + row.dueCount, 0);
  const totalPool = categories.reduce((sum, row) => sum + row.poolSize, 0) || bankTotal;
  const segments = ladderSegments(totals, labels);

  // Weakest = lowest Strong share among focus areas that have evidence.
  let weakestId: string | null = null;
  let weakestShare = Number.POSITIVE_INFINITY;
  for (const row of categories) {
    if (row.seen === 0) continue;
    const share = countLadder(row.statusCounts).strong / row.seen;
    if (share < weakestShare) {
      weakestShare = share;
      weakestId = row.categoryId;
    }
  }

  const totalsBlock = (
    <div data-testid="mastery-totals">
      <p className="text-[11px] font-semibold text-deep-navy dark:text-gray-100">
        {ladderLine(totals, labels)}
      </p>
      <SegmentBar
        testId="coverage-bar"
        className="mt-1"
        ariaLabel={labels.sectionTitle}
        summary={`${ladderLine(totals, labels)} · ${totalSeen} ${labels.seen} / ${totalPool}`}
        segments={segments}
      />
      <p className="mt-1 text-[10.5px] text-immigo-gray-600 dark:text-gray-300">
        {totalSeen} / {totalPool} {labels.seen}
        {totalDue > 0 && ` · ${totalDue} ${labels.dueToday}`}
      </p>
    </div>
  );

  if (variant === 'preview') {
    return (
      <div dir={direction} data-testid="mastery-section" data-variant="preview">
        {totalsBlock}
        <button
          type="button"
          data-testid="coverage-expand"
          onClick={onExpand}
          aria-expanded={false}
          aria-controls="panel-body-left.questionMastery"
          className="mt-1 min-h-8 text-[11px] font-semibold text-art-blue-700 underline underline-offset-2 dark:text-art-blue-200"
        >
          {labels.showDetails}
        </button>
      </div>
    );
  }

  return (
    <div dir={direction} data-testid="mastery-section" data-variant="full">
      {totalsBlock}
      {degraded && (
        <p data-testid="mastery-degraded-note" className="mt-1 text-[10px] text-immigo-gray-500 dark:text-gray-400">
          {labels.degraded}
        </p>
      )}
      <ul className="mt-2 flex flex-col gap-2">
        {categories.map((row) => {
          const counts = countLadder(row.statusCounts);
          const isWeakest = row.categoryId === weakestId;
          return (
            <li key={row.categoryId} data-testid={`mastery-category-${row.categoryId}`} className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="text-xs font-semibold leading-snug text-immigo-gray-700 dark:text-gray-200">
                  {row.title}
                </span>
                {isWeakest && (
                  <span data-testid="mastery-weakest-marker" className="inline-flex items-center gap-1 text-[10px] font-semibold text-art-red-600 dark:text-art-red-400">
                    <WeakestIcon className="h-3 w-3" aria-hidden="true" />
                    {labels.weakest}
                  </span>
                )}
                {row.dueCount > 0 && (
                  <span data-testid="mastery-due-badge" className="rounded-full bg-art-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-art-blue-700 dark:bg-art-blue-900/30 dark:text-art-blue-200">
                    {row.dueCount} {labels.dueToday}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[10.5px] text-immigo-gray-600 dark:text-gray-300">
                {ladderLine(counts, labels)} · {row.seen}/{row.poolSize} {labels.seen}
              </p>
              <SegmentBar
                testId={`coverage-bar-${row.categoryId}`}
                className="mt-1"
                ariaLabel={`${row.title} — ${labels.sectionTitle}`}
                summary={`${row.title}: ${ladderLine(counts, labels)}`}
                segments={ladderSegments(counts, labels)}
                legend={false}
              />
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        data-testid="coverage-collapse"
        onClick={onCollapse}
        aria-expanded
        aria-controls="panel-body-left.questionMastery"
        className="mt-2 min-h-8 text-[11px] font-semibold text-art-blue-700 underline underline-offset-2 dark:text-art-blue-200"
      >
        {labels.hideDetails}
      </button>
    </div>
  );
}
