// PR-3 (F-17): Progress subsection inside PanelSubsection left.progress.
//
// Renders the three-owner-approved learner states (active, week 1, new) from
// plan.reporting + plan.coverage + live weekly stats + latest report facts.
// Charts are pure presentational components from ProgressCharts.
//
// Analytics: progress_viewed on mount; progress_block_opened when a tile jumps
// to a block. Payload: block_id, design_version, account_date only.
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useDirection } from '../../hooks/useDirection';
import { analytics } from '../../analytics';
import {
  ActivityDots,
  DayColumns,
  GoalRing,
  ScoreBars,
  StackedWeeks,
  TrendLine,
  UnlockBar,
  WeekGoalBars,
  type ChartLabels,
} from '../charts/ProgressCharts';
import type { ProgressReport } from '../../services/liveProgressService';
import type { ReportFactsV1 } from '../../types/reportFacts';
import type { RecommendationPanelState } from '../../utils/recommendationActions';
import type { LiveSessionStats } from '../../context/conversationContextTypes';

interface ProgressPanelProps {
  plan: RecommendationPanelState | null;
  facts: ReportFactsV1 | null;
  weeklyStats: LiveSessionStats | null;
  weeklyTarget: number;
  accountDate: string;
  accountTimezone: string;
  todayReport: ProgressReport | null;
  onOpenReport: (report: ProgressReport) => void;
  onStartSimulation: () => void;
  onReviewNow: () => void;
  onOpenCoverage: () => void;
}

const DESIGN_VERSION = 1;

/** Sum strongDelta7d across focus areas, ignoring null values. */
function sumStrongDelta7d(focusAreas: ReportFactsV1['focusAreas']): number | null {
  const deltas = focusAreas.map((area) => area.strongDelta7d).filter((d): d is number => d !== null);
  if (deltas.length === 0) return null;
  return deltas.reduce((acc, delta) => acc + delta, 0);
}

export function ProgressPanel({
  plan,
  facts,
  weeklyStats,
  weeklyTarget,
  accountDate,
  todayReport,
  onOpenReport,
  onStartSimulation,
  onReviewNow,
  onOpenCoverage,
}: ProgressPanelProps): JSX.Element | null {
  const { t } = useTranslation('conversation');
  const direction = useDirection();

  const labels: ChartLabels = {
    showAsTable: t('workspace.charts.showAsTable'),
  };

  const reporting = plan?.reporting;
  const sims = reporting?.simulations ?? null;
  const reviews = reporting?.review;
  // Non-null render data: an absent block renders its empty state, never a zero.
  const simsData = sims ?? { passMark: 0, questionsAsked: 0, recent: [], mostMissed: [] };
  const reviewsData = reviews ?? { dueNow: 0, reviewAgain: 0, next7: [] };
  const activity = reporting?.activity;
  const firstTry = reporting?.firstTry30d ?? null;

  // ── Derived data ─────────────────────────────────────────────────────────

  const simsPassed = simsData.recent.filter((s) => s.passed).length ?? 0;
  const simsTotal = simsData.recent.length ?? 0;
  const simsTileValue = simsTotal === 0 ? '—' : `${simsPassed}/${simsTotal}`;

  const strongDelta = sumStrongDelta7d(facts?.focusAreas ?? []);
  const strongNow = facts?.bankJourney.slice(-1)[0]?.strong ?? 0;

  const dueToday = reviewsData.dueNow ?? 0;
  const reviewAgain = reviewsData.reviewAgain ?? 0;

  const weeklyAnswered = weeklyStats?.answered ?? 0;
  const weeklyDaysLeft = facts?.weeklyGoal.daysLeftInWeek ?? 0;
  const weeklyWeeks = facts?.weeklyGoal.weeks ?? [];
  const weeklyToGo = Math.max(0, weeklyTarget - weeklyAnswered);
  const weeklyGoalReached = weeklyTarget > 0 && weeklyAnswered >= weeklyTarget;

  const firstTryEligible = firstTry?.eligible ?? 0;
  const firstTryWeekly = firstTry?.weekly ?? [];
  const firstTryClean = firstTry?.clean ?? 0;
  const firstTryMeasured = firstTryEligible >= 10;
  const firstTryEarly = firstTryEligible >= 10 && firstTryEligible < 30;
  const firstTryPct =
    firstTryEligible > 0 ? Math.round((firstTryClean / firstTryEligible) * 100) : 0;

  const activeDays = activity?.activeDaysLast14 ?? 0;

  const journey = facts?.bankJourney ?? [];
  const lastWeek = journey[journey.length - 1];
  const prevWeek = journey.length > 1 ? journey[journey.length - 2] : null;
  const strongSinceLastWeek = prevWeek ? lastWeek.strong - prevWeek.strong : strongNow;

  const totalInJourney = lastWeek ? lastWeek.poolSize : 0;
  const lastReviewAgain = lastWeek?.reviewAgain ?? 0;

  // ── Analytics ────────────────────────────────────────────────────────────

  useEffect(() => {
    analytics.track('progress_viewed', {
      design_version: DESIGN_VERSION,
      account_date: accountDate,
    });
  }, [accountDate]);

  const trackBlockOpened = useCallback(
    (blockId: string) => {
      analytics.track('progress_block_opened', {
        block_id: blockId,
        design_version: DESIGN_VERSION,
        account_date: accountDate,
      });
    },
    [accountDate]
  );

  const scrollToBlock = useCallback(
    (blockId: string) => {
      trackBlockOpened(blockId);
      const element = document.getElementById(`progress-block-${blockId}`);
      element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      element?.focus();
    },
    [trackBlockOpened]
  );

  // Engine off or no reporting block → the subsection stays hidden.
  if (!plan) return null;

  const tile = (props: {
    testId: string;
    blockId: string;
    value: string;
    label: string;
    extra?: JSX.Element | null;
  }) => (
    <button
      type="button"
      data-testid={props.testId}
      onClick={() => scrollToBlock(props.blockId)}
      className="flex min-w-[88px] flex-1 basis-[calc(33.333%-0.5rem)] flex-col gap-1.5 rounded-lg border border-immigo-gray-200 bg-star-white p-2.5 text-start hover:bg-immigo-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:hover:bg-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500"
    >
      <span className="text-xs font-semibold text-deep-navy dark:text-gray-100">
        {props.value}
      </span>
      {props.extra}
      <span className="text-[10px] text-immigo-gray-600 dark:text-gray-400">
        {props.label}
      </span>
    </button>
  );

  return (
    <div data-testid="progress-panel" dir={direction}>
      {plan.degraded && (
        <p data-testid="progress-degraded" className="text-[11px] text-immigo-gray-500 dark:text-gray-400">
          {t('workspace.progress.degraded')}
        </p>
      )}

      {/* ── Summary tiles ── */}
      <div className="flex flex-wrap gap-2">
        {tile({
          testId: 'progress-tile-simulations',
          blockId: 'simulations',
          value: simsTileValue,
          label: t('workspace.progress.tiles.simulationsPassed'),
        })}
        {tile({
          testId: 'progress-tile-journey',
          blockId: 'journey',
          value: String(strongNow),
          extra:
            strongDelta !== null && strongDelta > 0 ? (
              <span className="text-[10px] font-semibold text-art-blue-600 dark:text-art-blue-300">
                +{strongDelta}
              </span>
            ) : null,
          label: t('workspace.progress.tiles.questionsStrong'),
        })}
        {tile({
          testId: 'progress-tile-reviews',
          blockId: 'reviews',
          value: String(dueToday),
          label: t('workspace.progress.tiles.dueToday'),
        })}
      </div>

      {/* ── 1. Interview Simulations ── */}
      <section
        id="progress-block-simulations"
        tabIndex={-1} data-progress-block="simulations"
        className="mt-4 shrink-0 rounded-lg border border-immigo-gray-200 bg-star-white p-3 dark:border-gray-700 dark:bg-gray-800"
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <h3 className="text-xs font-semibold text-deep-navy dark:text-gray-100">
            {t('workspace.progress.sections.simulations')}
          </h3>
          <button
            type="button"
            onClick={onStartSimulation}
            className="text-[10px] font-semibold text-art-blue-700 underline underline-offset-2 dark:text-art-blue-200 hover:decoration-art-blue-700 dark:hover:decoration-art-blue-200"
          >
            {t('workspace.progress.simulations.startLink')}
          </button>
        </div>

        {simsTotal === 0 ? (
          <>
            <div className="text-xs font-semibold text-deep-navy dark:text-gray-100">
              {t('workspace.progress.simulations.empty')}
            </div>
            <p className="mt-1 text-[10px] text-immigo-gray-600 dark:text-gray-400">
              {t('workspace.progress.simulations.emptyDescription')}
            </p>
            <button
              type="button"
              onClick={onStartSimulation}
              className="mt-2 inline-flex items-center gap-1 rounded-lg bg-art-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-art-blue-700 dark:bg-art-blue-700 dark:hover:bg-art-blue-600"
            >
              {t('workspace.progress.simulations.startButton')}
            </button>
          </>
        ) : (
          <>
            <div className="text-xs font-semibold text-deep-navy dark:text-gray-100">
              {simsTotal >= 2
                ? t('workspace.progress.simulations.headlineMultiple', {
                    passed: simsPassed,
                    total: simsTotal,
                  })
                : simsData.recent[simsTotal - 1]!.passed
                  ? t('workspace.progress.simulations.headlineFirstPassed')
                  : t('workspace.progress.simulations.headlineFirstDone')}
            </div>
            <div className="mt-1 text-[10px] text-immigo-gray-600 dark:text-gray-400">
              {t('workspace.progress.simulations.subline', {
                correct: simsData.recent[simsTotal - 1]!.correct,
                total:
                  simsData.recent[simsTotal - 1]!.correct + simsData.recent[simsTotal - 1]!.incorrect,
                passMark: simsData.passMark,
                date: simsData.recent[simsTotal - 1]!.completedAt.slice(0, 10),
              })}
            </div>
            <ScoreBars
              labels={labels}
              scores={simsData.recent.slice(0, 5).map((s, index) => ({
                key: `score-${index}`,
                label: new Date(s.completedAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                }),
                correct: s.correct,
                total: (s.correct + s.incorrect),
                passed: s.passed,
                tooltip: t('workspace.progress.simulations.scoreTooltip', {
                  date: new Date(s.completedAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  }),
                  correct: s.correct,
                  total: (s.correct + s.incorrect),
                  result: s.passed
                    ? t('workspace.progress.simulations.passed')
                    : t('workspace.progress.simulations.notPassed'),
                }),
              }))}
              passMark={simsData.passMark}
              maxScore={simsData.questionsAsked}
              passMarkLabel={t('workspace.progress.simulations.passMarkLabel', {
                passMark: simsData.passMark,
              })}
              ariaLabel={t('workspace.progress.simulations.ariaLabel', {
                count: simsTotal,
                passMark: simsData.passMark,
              })}
              summary={
                simsTotal >= 2
                  ? t('workspace.progress.simulations.summaryMultiple', {
                      passed: simsPassed,
                      total: simsTotal,
                    })
                  : simsData.recent[simsTotal - 1]!.passed
                    ? t('workspace.progress.simulations.summaryFirstPassed')
                    : t('workspace.progress.simulations.summaryFirstDone')}
              nLabel={`n = ${simsTotal}`}
              table={{
                headings: [
                  t('workspace.progress.simulations.tableDate'),
                  t('workspace.progress.simulations.tableCorrect'),
                  t('workspace.progress.simulations.tableResult'),
                ],
                rows: simsData.recent.slice(0, 5).map((s) => [
                  new Date(s.completedAt).toLocaleDateString(),
                  `${s.correct} of ${(s.correct + s.incorrect)}`,
                  s.passed
                    ? t('workspace.progress.simulations.passed')
                    : t('workspace.progress.simulations.notPassed'),
                ]),
              }}
            />
            {simsData.mostMissed.length >= 2 ? (
              <>
                <div className="mt-2 text-[10px] font-semibold text-immigo-gray-600 dark:text-gray-400">
                  {t('workspace.progress.simulations.mostMissed')}
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {simsData.mostMissed.slice(0, 4).map((miss) => (
                    <span
                      key={miss.categoryId}
                      className="rounded-lg bg-immigo-gray-100 px-2 py-0.5 text-[10px] text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200"
                    >
                      {t('workspace.progress.simulations.missedChip', {
                        title: miss.title,
                        misses: miss.misses,
                        asked: miss.asked,
                      })}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <div className="mt-2 text-[10px] text-immigo-gray-400 dark:text-gray-500">
                {t('workspace.progress.simulations.mostMissedFootnote')}
              </div>
            )}
          </>
        )}
      </section>

      {/* ── 2. Reviews ── */}
      <section
        id="progress-block-reviews"
        tabIndex={-1} data-progress-block="reviews"
        className="mt-4 shrink-0 rounded-lg border border-immigo-gray-200 bg-star-white p-3 dark:border-gray-700 dark:bg-gray-800"
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <h3 className="text-xs font-semibold text-deep-navy dark:text-gray-100">
            {t('workspace.progress.sections.reviews')}
          </h3>
        </div>

        {dueToday === 0 && !reviewsData.next7.some((day) => day.count > 0) ? (
          <>
            <div className="text-xs font-semibold text-deep-navy dark:text-gray-100">
              {t('workspace.progress.reviews.empty')}
            </div>
            <p className="mt-1 text-[10px] text-immigo-gray-600 dark:text-gray-400">
              {t('workspace.progress.reviews.emptyDescription')}
            </p>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-[20px] font-extrabold text-deep-navy dark:text-gray-100">
                  {dueToday}
                </div>
                <div className="text-[10px] text-immigo-gray-600 dark:text-gray-400">
                  {t('workspace.progress.reviews.dueToday')}
                </div>
              </div>
              {dueToday > 0 && (
                <button
                  type="button"
                  onClick={onReviewNow}
                  className="rounded-lg bg-art-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-art-blue-700 dark:bg-art-blue-700 dark:hover:bg-art-blue-600"
                >
                  {t('workspace.progress.reviews.reviewNow')}
                </button>
              )}
            </div>
            {reviewAgain > 0 && (
              <div className="mt-2 flex items-start gap-1.5 text-[10px] text-art-red-600 dark:text-art-red-400">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full bg-art-red-600 shrink-0 dark:bg-art-red-400"
                  aria-hidden="true"
                />
                <span>
                  {t('workspace.progress.reviews.needReviewAgain', { count: reviewAgain })}
                </span>
              </div>
            )}
            <DayColumns
              labels={labels}
              days={reviewsData.next7.map((day, index) => ({
                key: `review-${index}`,
                label: new Date(day.date).toLocaleDateString(undefined, { weekday: 'short' }),
                segments: [
                  { key: 'due', value: day.count, colorClass: 'text-status-review' },
                ],
                tooltip: t('workspace.progress.reviews.dayTooltip', {
                  day: new Date(day.date).toLocaleDateString(undefined, { weekday: 'short' }),
                  count: day.count,
                }),
              }))}
              ariaLabel={t('workspace.progress.reviews.ariaLabel')}
              summary={
                dueToday > 0
                  ? t('workspace.progress.reviews.summaryDue', { count: dueToday })
                  : t('workspace.progress.reviews.summaryNone')
              }
              nLabel={`n = ${reviewsData.next7.length} days`}
              table={{
                headings: [
                  t('workspace.progress.reviews.tableDay'),
                  t('workspace.progress.reviews.tableDue'),
                ],
                rows: reviewsData.next7.map((day) => [
                  new Date(day.date).toLocaleDateString(undefined, { weekday: 'short' }),
                  String(day.count),
                ]),
              }}
              legend={[
                {
                  key: 'due',
                  label: t('workspace.progress.reviews.legendDue'),
                  colorClass: 'text-status-review',
                },
              ]}
            />
            <p className="mt-1 text-[10px] text-immigo-gray-500 dark:text-gray-400">
              {t('workspace.progress.reviews.scheduledFootnote')}
            </p>
          </>
        )}
      </section>

      {/* ── 3. Weekly Learning Goal ── */}
      <section
        id="progress-block-goal"
        tabIndex={-1} data-progress-block="goal"
        className="mt-4 shrink-0 rounded-lg border border-immigo-gray-200 bg-star-white p-3 dark:border-gray-700 dark:bg-gray-800"
      >
        <h3 className="text-xs font-semibold text-deep-navy dark:text-gray-100">
          {t('workspace.progress.sections.weeklyGoal')}
        </h3>
        <div className="flex items-center gap-3 mt-2">
          <GoalRing
            value={weeklyAnswered}
            target={weeklyTarget}
            centerLabel={t('workspace.progress.weeklyGoal.ofTarget', { target: weeklyTarget })}
            ariaLabel={t('workspace.progress.weeklyGoal.ariaLabel', {
              answered: weeklyAnswered,
              target: weeklyTarget,
            })}
            summary={weeklyGoalReached
              ? t('workspace.progress.weeklyGoal.summaryReached')
              : t('workspace.progress.weeklyGoal.summaryToGo', { toGo: weeklyToGo })}
            nLabel={`n = ${weeklyAnswered}`}
            labels={labels}
            table={{
              headings: [
                t('workspace.progress.weeklyGoal.tableAnswered'),
                t('workspace.progress.weeklyGoal.tableGoal'),
              ],
              rows: [[String(weeklyAnswered), String(weeklyTarget)]],
            }}
          />
          <div>
            <div className="text-xs font-semibold text-deep-navy dark:text-gray-100">
              {weeklyGoalReached
                ? t('workspace.progress.weeklyGoal.headlineReached')
                : t('workspace.progress.weeklyGoal.headlineToGo', { toGo: weeklyToGo })}
            </div>
            <div className="mt-0.5 text-[10px] text-immigo-gray-600 dark:text-gray-400">
              {t('workspace.progress.weeklyGoal.daysLeft', { daysLeft: weeklyDaysLeft })}
            </div>
          </div>
        </div>
        {weeklyWeeks.length > 1 && (
          <WeekGoalBars
            labels={labels}
            weeks={weeklyWeeks.map((week, index) => ({
              key: `week-goal-${index}`,
              label:
                index === weeklyWeeks.length - 1
                  ? 'Now'
                  : `−${weeklyWeeks.length - 1 - index}w`,
              answered: week.answered,
              met: weeklyTarget > 0 && week.answered >= weeklyTarget,
              tooltip: t('workspace.progress.weeklyGoal.weekTooltip', {
                week:
                  index === weeklyWeeks.length - 1
                    ? 'This week'
                    : `${weeklyWeeks.length - 1 - index} wk ago`,
                answered: week.answered,
                target: weeklyTarget,
                met: weeklyTarget > 0 && week.answered >= weeklyTarget ? ' · goal met ✓' : '',
              }),
            }))}
            target={weeklyTarget}
            ariaLabel={t('workspace.progress.weeklyGoal.weeksAriaLabel')}
            summary={t('workspace.progress.weeklyGoal.weeksSummary', {
              answered: weeklyAnswered,
              target: weeklyTarget,
            })}
            nLabel={`n = ${weeklyWeeks.length} weeks`}
            table={{
              headings: [
                t('workspace.progress.weeklyGoal.tableWeek'),
                t('workspace.progress.weeklyGoal.tableAnswered'),
                t('workspace.progress.weeklyGoal.tableGoal'),
              ],
              rows: weeklyWeeks.map((week) => [
                week.weekStart,
                String(week.answered),
                String(weeklyTarget),
              ]),
            }}
          />
        )}
      </section>

      {/* ── 4. Bank journey ── */}
      <section
        id="progress-block-journey"
        tabIndex={-1} data-progress-block="journey"
        className="mt-4 shrink-0 rounded-lg border border-immigo-gray-200 bg-star-white p-3 dark:border-gray-700 dark:bg-gray-800"
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <h3 className="text-xs font-semibold text-deep-navy dark:text-gray-100">
            {t('workspace.progress.sections.journey')}
          </h3>
          <button
            type="button"
            onClick={onOpenCoverage}
            className="text-[10px] font-semibold text-art-blue-700 underline underline-offset-2 dark:text-art-blue-200 hover:decoration-art-blue-700 dark:hover:decoration-art-blue-200"
          >
            {t('workspace.progress.journey.byArea')}
          </button>
        </div>

        {journey.length === 0 ? (
          <>
            <div className="text-xs font-semibold text-deep-navy dark:text-gray-100">
              {t('workspace.progress.journey.empty')}
            </div>
            <p className="mt-1 text-[10px] text-immigo-gray-600 dark:text-gray-400">
              {t('workspace.progress.journey.emptyDescription')}
            </p>
          </>
        ) : (
          <>
            <div className="text-xs font-semibold text-deep-navy dark:text-gray-100">
              {journey.length > 1 && strongSinceLastWeek > 0
                ? t('workspace.progress.journey.headlineMultiple', { delta: strongSinceLastWeek })
                : t('workspace.progress.journey.headlineSingle', { strong: strongNow })}
            </div>
            <div className="mt-1 text-[10px] text-immigo-gray-600 dark:text-gray-400">
              {t('workspace.progress.journey.subline', {
                started: totalInJourney - lastWeek.notStarted,
                total: totalInJourney,
                reviewAgainSuffix:
                  lastReviewAgain > 0 ? ` · ${lastReviewAgain} to review again` : '',
              })}
            </div>
            <StackedWeeks
              labels={labels}
              weeks={journey.map((week, index) => ({
                key: `journey-${index}`,
                label: week.weekStart,
                counts: {
                  strong: week.strong,
                  learning: week.learning,
                  reviewAgain: week.reviewAgain,
                  notStarted: week.notStarted,
                },
                tooltip: t('workspace.progress.journey.weekTooltip', {
                  week: week.weekStart,
                  strong: week.strong,
                  learning: week.learning,
                  reviewAgain: week.reviewAgain,
                  notStarted: week.notStarted,
                }),
              }))}
              legend={[
                {
                  key: 'strong',
                  label: t('workspace.progress.journey.legendStrong'),
                  colorClass: 'fill-status-strong',
                },
                {
                  key: 'learning',
                  label: t('workspace.progress.journey.legendLearning'),
                  colorClass: 'fill-status-learning',
                },
                {
                  key: 'reviewAgain',
                  label: t('workspace.progress.journey.legendReviewAgain'),
                  colorClass: 'fill-status-review',
                },
                {
                  key: 'notStarted',
                  label: t('workspace.progress.journey.legendNotStarted'),
                  colorClass: 'fill-status-not-started',
                },
              ]}
              ariaLabel={t('workspace.progress.journey.ariaLabel')}
              summary={t('workspace.progress.journey.summary', { delta: strongSinceLastWeek })}
              nLabel={`n = ${totalInJourney} questions`}
              table={{
                headings: [
                  t('workspace.progress.journey.tableWeek'),
                  t('workspace.progress.journey.tableStrong'),
                  t('workspace.progress.journey.tableLearning'),
                  t('workspace.progress.journey.tableReviewAgain'),
                  t('workspace.progress.journey.tableNotStarted'),
                ],
                rows: journey.map((week) => [
                  week.weekStart,
                  String(week.strong),
                  String(week.learning),
                  String(week.reviewAgain),
                  String(week.notStarted),
                ]),
              }}
            />
          </>
        )}
      </section>

      {/* ── 5. First try, on your own ── */}
      <section
        id="progress-block-firstTry"
        tabIndex={-1} data-progress-block="firstTry"
        className="mt-4 shrink-0 rounded-lg border border-immigo-gray-200 bg-star-white p-3 dark:border-gray-700 dark:bg-gray-800"
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <h3 className="text-xs font-semibold text-deep-navy dark:text-gray-100">
            {t('workspace.progress.sections.firstTry')}
          </h3>
          {firstTryEarly && (
            <span className="rounded-md bg-art-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-art-amber-800 dark:bg-art-amber-900/30 dark:text-art-amber-200">
              {t('workspace.progress.firstTry.earlyBadge')}
            </span>
          )}
        </div>

        {!firstTryMeasured ? (
          <>
            <div className="text-xs font-semibold text-deep-navy dark:text-gray-100">
              {t('workspace.progress.firstTry.notMeasured')}
            </div>
            <div className="mt-1 text-[10px] text-immigo-gray-600 dark:text-gray-400">
              {t('workspace.progress.firstTry.unlockSubline', {
                needed: 10 - firstTryEligible,
              })}
            </div>
            <UnlockBar
              value={firstTryEligible}
              max={10}
              ariaLabel={t('workspace.progress.firstTry.unlockAnswers', { n: firstTryEligible })}
            />
            <div className="mt-1 text-[10px] text-immigo-gray-600 dark:text-gray-400">
              {t('workspace.progress.firstTry.unlockAnswers', { n: firstTryEligible })}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-[20px] font-extrabold text-deep-navy dark:text-gray-100">
                {firstTryClean}
              </span>{' '}
              <span className="text-xs font-semibold text-immigo-gray-600 dark:text-gray-400">
                {t('workspace.progress.firstTry.ofEligible', { eligible: firstTryEligible })}
              </span>
            </div>
            <div className="mt-0.5 text-[10px] text-immigo-gray-600 dark:text-gray-400 text-end">
              {t('workspace.progress.firstTry.pct', { pct: firstTryPct })}
            </div>
            {firstTryWeekly.length > 1 && (
              <TrendLine
                labels={labels}
                points={firstTryWeekly.map((week, index) => ({
                  key: `first-try-${index}`,
                  label: week.weekStart,
                  value: week.eligible > 0 ? Math.round((week.clean / week.eligible) * 100) : 0,
                  tooltip: t('workspace.progress.firstTry.weekTooltip', {
                    week: week.weekStart,
                    clean: week.clean,
                    eligible: week.eligible,
                    pct: week.eligible > 0 ? Math.round((week.clean / week.eligible) * 100) : 0,
                  }),
                }))}
                ariaLabel={t('workspace.progress.firstTry.ariaLabel')}
                summary={t('workspace.progress.firstTry.summary', { pct: firstTryPct })}
                nLabel={`n = ${firstTryEligible}`}
                table={{
                  headings: [
                    t('workspace.progress.firstTry.tableWeek'),
                    t('workspace.progress.firstTry.tableFirstTry'),
                  ],
                  rows: firstTryWeekly.map((week) => {
                    const pct = week.eligible > 0 ? Math.round((week.clean / week.eligible) * 100) : 0;
                    return [week.weekStart, `${pct}%`];
                  }),
                }}
              />
            )}
            <p className="mt-1 text-[10px] text-immigo-gray-500 dark:text-gray-400">
              {t('workspace.progress.firstTry.footnote', { eligible: firstTryEligible })}
              {firstTryEarly ? t('workspace.progress.firstTry.footnoteReliable') : ''}
            </p>
          </>
        )}
      </section>

      {/* ── 6. Activity ── */}
      <section
        id="progress-block-activity"
        tabIndex={-1} data-progress-block="activity"
        className="mt-4 shrink-0 rounded-lg border border-immigo-gray-200 bg-star-white p-3 dark:border-gray-700 dark:bg-gray-800"
      >
        <h3 className="text-xs font-semibold text-deep-navy dark:text-gray-100">
          {t('workspace.progress.sections.activity')}
        </h3>
        <div className="text-xs font-semibold text-deep-navy dark:text-gray-100 mt-1">
          {activeDays <= 1
            ? t('workspace.progress.activity.headlineStarting')
            : t('workspace.progress.activity.headlineMultiple', { n: activeDays })}
        </div>
        <ActivityDots
          labels={labels}
          days={facts?.last14Days.map((day, index) => ({
            key: `activity-${index}`,
            label: index === 13 ? 'Today' : `${13 - index} days ago`,
            active: day.correct > 0 || day.partial > 0 || day.incorrect > 0,
            isToday: index === 13,
            tooltip: t('workspace.progress.activity.dayTooltip', {
              day: index === 13 ? 'Today' : `${13 - index} days ago`,
              practiced: day.correct > 0 || day.partial > 0 || day.incorrect > 0,
            }),
          })) ?? []}
          ariaLabel={t('workspace.progress.activity.ariaLabel')}
          summary={t('workspace.progress.activity.summary', { n: activeDays })}
          nLabel={`n = 14 days`}
          table={{
            headings: [t('workspace.progress.activity.tableDay'), t('workspace.progress.activity.tablePracticed')],
            rows: (facts?.last14Days ?? []).map((day, index) => [
              index === 13 ? 'Today' : `${13 - index} days ago`,
              day.correct > 0 || day.partial > 0 || day.incorrect > 0 ? 'Yes' : 'No',
            ]),
          }}
        />
        <p className="mt-1 text-[10px] text-immigo-gray-500 dark:text-gray-400">
          {t('workspace.progress.activity.footnote')}
        </p>
      </section>

      {/* ── Footer ── */}
      <div className="mt-4">
        {todayReport ? (
          <button
            type="button"
            onClick={() => onOpenReport(todayReport)}
            className="flex items-center gap-1 text-[11px] font-semibold text-art-blue-700 underline underline-offset-2 dark:text-art-blue-200"
          >
            {t('workspace.progress.footer.openReport')}
          </button>
        ) : (
          <p className="text-[11px] text-immigo-gray-500 dark:text-gray-400">
            {t('workspace.progress.footer.noReport')}
          </p>
        )}
      </div>
    </div>
  );
}
