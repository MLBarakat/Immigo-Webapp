// F-08 PR-3: one builder for the charted report body.
//
// The interactive viewer and the printed document render the same sections from
// this module, so a fact is drawn (or omitted) identically in both places. It
// uses no hooks and no `window`, so `renderToStaticMarkup` produces the print
// HTML. Every number arrives in `facts`; nothing is derived or invented here.
import type { ReactNode } from 'react';
import {
  DayColumns,
  GoalRing,
  ScoreBars,
  StackedWeeks,
  TrendLine,
  WeekGoalBars,
  UnlockBar,
  type ChartLabels,
} from '../charts/ProgressCharts';
import type { ReportFactsV1 } from '../../types/reportFacts';

/** Resolves a key under `workspace.report` in the active locale. */
export type ReportCopyFn = (key: string, options?: Record<string, unknown>) => string;

export interface ReportFactsOptions {
  /** Print renders every table open; the viewer starts them closed. */
  tableOpen?: boolean;
  onTableToggle?: (blockId: string, open: boolean) => void;
}

export interface ReportFactsSection {
  /** Stable id used by analytics and by the print section wrapper. */
  id: string;
  heading: string;
  node: ReactNode;
}

const STATUS_STRONG = 'text-status-strong';
const STATUS_LEARNING = 'text-status-learning';
const STATUS_REVIEW = 'text-status-review';
const STATUS_NOT_STARTED = 'text-status-not-started';

function fillOf(colorClass: string): string {
  return colorClass.replace('text-', 'fill-');
}

export function buildReportFactsSections(
  facts: ReportFactsV1,
  t: ReportCopyFn,
  options: ReportFactsOptions = {},
): ReportFactsSection[] {
  const labels: ChartLabels = { showAsTable: t('charts.showAsTable') };
  const direction = facts.language === 'ar-SA' ? 'rtl' : 'ltr';
  const locale = facts.language;
  const formatDay = (date: string, style: 'short' | 'weekday' = 'short') =>
    new Date(`${date}T00:00:00`).toLocaleDateString(locale, {
      weekday: style === 'weekday' ? 'short' : undefined,
      month: style === 'short' ? 'short' : undefined,
      day: style === 'short' ? 'numeric' : undefined,
    });
  const tableOptions = (blockId: string) => ({
    tableOpen: options.tableOpen,
    onTableToggle: options.onTableToggle
      ? (open: boolean) => options.onTableToggle?.(blockId, open)
      : undefined,
  });

  const sections: ReportFactsSection[] = [];

  const { today, weeklyGoal, bankJourney, focusAreas, simulations, reviews, firstTry30d, english } =
    facts;

  // ── Today at a glance ────────────────────────────────────────────────────
  const firstTryText = today.firstTry
    ? `${today.firstTry.clean} ${t('goalOf', { goal: String(today.firstTry.eligible) })}`
    : t('notMeasured');
  sections.push({
    id: 'glance',
    heading: t('headings.glance'),
    node: (
      <dl data-testid="report-glance" className="mt-1 grid grid-cols-3 gap-2">
        {[
          { key: 'answered', value: String(today.answered), label: t('labels.answered') },
          { key: 'correct', value: String(today.correct), label: t('labels.correct') },
          { key: 'firstTry', value: firstTryText, label: t('labels.firstTry') },
        ].map((tile) => (
          <div
            key={tile.key}
            className="rounded-lg border border-immigo-gray-200 bg-immigo-gray-50 p-2 text-center dark:border-gray-700 dark:bg-gray-800"
          >
            <dt className="text-[10px] text-immigo-gray-600 dark:text-gray-400">{tile.label}</dt>
            <dd className="m-0 text-sm font-extrabold text-deep-navy dark:text-gray-100">
              {tile.value}
            </dd>
          </div>
        ))}
      </dl>
    ),
  });

  // ── Today's answers ──────────────────────────────────────────────────────
  const todayTotal = today.correct + today.partial + today.incorrect;
  if (todayTotal > 0) {
    sections.push({
      id: 'today-answers',
      heading: t('headings.todayAnswers'),
      node: (
        <DayColumns
          labels={labels}
          direction={direction}
          days={[
            {
              key: 'today',
              label: t('labels.today'),
              segments: [
                { key: 'correct', value: today.correct, colorClass: STATUS_STRONG },
                { key: 'partial', value: today.partial, colorClass: STATUS_LEARNING },
                { key: 'incorrect', value: today.incorrect, colorClass: STATUS_REVIEW },
              ],
              tooltip: t('summary.dayAnswers', {
                day: t('labels.today'),
                correct: today.correct,
                partial: today.partial,
                incorrect: today.incorrect,
              }),
            },
          ]}
          ariaLabel={t('aria.todayAnswers')}
          summary={t('summary.todayAnswers', {
            correct: today.correct,
            partial: today.partial,
            incorrect: today.incorrect,
          })}
          nLabel={t('nLabel', { n: todayTotal })}
          table={{
            headings: [
              t('table.date'),
              t('table.correct'),
              t('table.partial'),
              t('table.incorrect'),
            ],
            rows: [
              [
                t('labels.today'),
                String(today.correct),
                String(today.partial),
                String(today.incorrect),
              ],
            ],
          }}
          legend={[
            { key: 'correct', label: t('labels.correct'), colorClass: STATUS_STRONG },
            { key: 'partial', label: t('labels.partial'), colorClass: STATUS_LEARNING },
            { key: 'incorrect', label: t('labels.incorrect'), colorClass: STATUS_REVIEW },
          ]}
          {...tableOptions('today-answers')}
        />
      ),
    });
  }

  // ── Last 14 days ─────────────────────────────────────────────────────────
  const last14Total = facts.last14Days.reduce(
    (sum, day) => sum + day.correct + day.partial + day.incorrect,
    0,
  );
  sections.push({
    id: 'last-14-days',
    heading: t('headings.last14Days'),
    node: (
      <DayColumns
        labels={labels}
        direction={direction}
        days={facts.last14Days.map((day, index) => {
          const remaining = facts.last14Days.length - 1 - index;
          const label = remaining === 0 ? t('labels.today') : t('labels.daysAgo', { count: remaining });
          return {
            key: `day-${index}`,
            label,
            segments: [
              { key: 'correct', value: day.correct, colorClass: STATUS_STRONG },
              { key: 'partial', value: day.partial, colorClass: STATUS_LEARNING },
              { key: 'incorrect', value: day.incorrect, colorClass: STATUS_REVIEW },
            ],
            tooltip: t('summary.dayAnswers', {
              day: label,
              correct: day.correct,
              partial: day.partial,
              incorrect: day.incorrect,
            }),
          };
        })}
        ariaLabel={t('aria.last14')}
        summary={
          last14Total > 0
            ? t('summary.last14', { total: last14Total })
            : t('summary.last14None')
        }
        nLabel={t('nDays', { n: facts.last14Days.length })}
        table={{
          headings: [
            t('table.day'),
            t('table.correct'),
            t('table.partial'),
            t('table.incorrect'),
          ],
          rows: facts.last14Days.map((day, index) => {
            const remaining = facts.last14Days.length - 1 - index;
            return [
              remaining === 0 ? t('labels.today') : t('labels.daysAgo', { count: remaining }),
              String(day.correct),
              String(day.partial),
              String(day.incorrect),
            ];
          }),
        }}
        legend={[
          { key: 'correct', label: t('labels.correct'), colorClass: STATUS_STRONG },
          { key: 'partial', label: t('labels.partial'), colorClass: STATUS_LEARNING },
          { key: 'incorrect', label: t('labels.incorrect'), colorClass: STATUS_REVIEW },
        ]}
        {...tableOptions('last-14-days')}
      />
    ),
  });

  // ── Weekly Learning Goal ─────────────────────────────────────────────────
  const target = weeklyGoal.target;
  if (target !== null) {
    const thisWeek = weeklyGoal.weeks.length > 0 ? weeklyGoal.weeks[weeklyGoal.weeks.length - 1].answered : 0;
    const toGo = Math.max(0, target - thisWeek);
    const reached = thisWeek >= target;
    sections.push({
      id: 'weekly-goal',
      heading: t('headings.weeklyGoal'),
      node: (
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <GoalRing
            labels={labels}
            direction={direction}
            value={thisWeek}
            target={target}
            centerLabel={t('goalOf', { goal: target })}
            ariaLabel={t('summary.weekAnswered', { week: t('labels.thisWeek'), answered: thisWeek, goal: target })}
            summary={reached ? t('summary.goalReached') : t('summary.goalToGo', { toGo })}
            nLabel={t('nLabel', { n: thisWeek })}
            table={{
              headings: [t('table.answered'), t('table.goal')],
              rows: [[String(thisWeek), String(target)]],
            }}
            {...tableOptions('weekly-goal')}
          />
          {weeklyGoal.weeks.length > 1 && (
            <WeekGoalBars
              labels={labels}
              direction={direction}
              weeks={weeklyGoal.weeks.map((week, index) => {
                const remaining = weeklyGoal.weeks.length - 1 - index;
                return {
                  key: `week-goal-${index}`,
                  label: remaining === 0 ? t('labels.weekNow') : t('labels.weeksAgo', { count: remaining }),
                  answered: week.answered,
                  met: week.answered >= target,
                  tooltip: t('summary.weekAnswered', {
                    week: week.weekStart,
                    answered: week.answered,
                    goal: target,
                  }),
                };
              })}
              target={target}
              ariaLabel={t('aria.goal')}
              summary={reached ? t('summary.goalReached') : t('summary.goalToGo', { toGo })}
              nLabel={t('nWeeks', { n: weeklyGoal.weeks.length })}
              table={{
                headings: [t('table.week'), t('table.answered'), t('table.goal')],
                rows: weeklyGoal.weeks.map((week) => [
                  week.weekStart,
                  String(week.answered),
                  String(target),
                ]),
              }}
              {...tableOptions('weekly-goal-bars')}
            />
          )}
        </div>
      ),
    });
  }

  // ── Question bank over time ──────────────────────────────────────────────
  const latestJourney = bankJourney[bankJourney.length - 1];
  const previousJourney = bankJourney.length > 1 ? bankJourney[bankJourney.length - 2] : null;
  if (latestJourney) {
    const strongDelta = previousJourney ? latestJourney.strong - previousJourney.strong : null;
    sections.push({
      id: 'question-bank-over-time',
      heading: t('headings.bankOverTime'),
      node: (
        <div className="mt-1">
          <p className="m-0 text-[11px] font-semibold text-deep-navy dark:text-gray-100">
            {strongDelta !== null && strongDelta > 0
              ? t('summary.bankDelta', { delta: strongDelta })
              : t('summary.bankSingle', { strong: latestJourney.strong })}
          </p>
          <StackedWeeks
            labels={labels}
            direction={direction}
            weeks={bankJourney.map((week, index) => ({
              key: `journey-${index}`,
              label: week.weekStart,
              counts: {
                strong: week.strong,
                learning: week.learning,
                reviewAgain: week.reviewAgain,
                notStarted: week.notStarted,
              },
              tooltip: `${week.weekStart}: ${week.strong} ${t('labels.strong')} · ${week.learning} ${t('labels.learning')} · ${week.reviewAgain} ${t('labels.reviewAgain')} · ${week.notStarted} ${t('labels.notStarted')}`,
            }))}
            legend={[
              { key: 'strong', label: t('labels.strong'), colorClass: fillOf(STATUS_STRONG) },
              { key: 'learning', label: t('labels.learning'), colorClass: fillOf(STATUS_LEARNING) },
              { key: 'reviewAgain', label: t('labels.reviewAgain'), colorClass: fillOf(STATUS_REVIEW) },
              { key: 'notStarted', label: t('labels.notStarted'), colorClass: fillOf(STATUS_NOT_STARTED) },
            ]}
            ariaLabel={t('aria.bank')}
            summary={
              strongDelta !== null && strongDelta > 0
                ? t('summary.bankDelta', { delta: strongDelta })
                : t('summary.bankSingle', { strong: latestJourney.strong })
            }
            nLabel={t('nQuestions', { n: latestJourney.poolSize })}
            table={{
              headings: [
                t('table.week'),
                t('table.strong'),
                t('table.learning'),
                t('table.reviewAgain'),
                t('table.notStarted'),
              ],
              rows: bankJourney.map((week) => [
                week.weekStart,
                String(week.strong),
                String(week.learning),
                String(week.reviewAgain),
                String(week.notStarted),
              ]),
            }}
            {...tableOptions('question-bank-over-time')}
          />
        </div>
      ),
    });
  }

  // ── Focus areas ──────────────────────────────────────────────────────────
  if (focusAreas.length > 0) {
    sections.push({
      id: 'focus-areas',
      heading: t('headings.focusAreas'),
      node: (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {focusAreas.map((area) => (
            <li key={area.categoryId} data-focus-area={area.categoryId}>
              <div className="flex flex-wrap items-baseline justify-between gap-1">
                <span className="text-[11px] font-semibold text-deep-navy dark:text-gray-100">
                  {area.title}
                </span>
                {area.strongDelta7d !== null && area.strongDelta7d !== 0 && (
                  <span className="text-[10px] text-immigo-gray-600 dark:text-gray-300">
                    {area.strongDelta7d > 0 ? '▲' : '▼'} {Math.abs(area.strongDelta7d)}
                  </span>
                )}
              </div>
              <DayColumns
                labels={labels}
                direction={direction}
                testId={`focus-area-${area.categoryId}`}
                days={[
                  {
                    key: area.categoryId,
                    label: area.title,
                    segments: [
                      { key: 'strong', value: area.strong, colorClass: STATUS_STRONG },
                      { key: 'learning', value: area.learning, colorClass: STATUS_LEARNING },
                      { key: 'reviewAgain', value: area.reviewAgain, colorClass: STATUS_REVIEW },
                      { key: 'notStarted', value: area.notStarted, colorClass: STATUS_NOT_STARTED },
                    ],
                    tooltip: `${area.title}: ${area.strong} ${t('labels.strong')} · ${area.learning} ${t('labels.learning')} · ${area.reviewAgain} ${t('labels.reviewAgain')} · ${area.notStarted} ${t('labels.notStarted')}`,
                  },
                ]}
                ariaLabel={t('aria.focus', { title: area.title })}
                summary={t('summary.focus', { seen: area.seen, pool: area.poolSize, title: area.title })}
                nLabel={t('nQuestions', { n: area.poolSize })}
                table={{
                  headings: [t('table.status'), t('table.answered')],
                  rows: [
                    [t('labels.strong'), String(area.strong)],
                    [t('labels.learning'), String(area.learning)],
                    [t('labels.reviewAgain'), String(area.reviewAgain)],
                    [t('labels.notStarted'), String(area.notStarted)],
                  ],
                }}
                {...tableOptions(`focus-area-${area.categoryId}`)}
              />
            </li>
          ))}
          <li>
            <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-[10px] text-immigo-gray-600 dark:text-gray-300">
              {[
                ['strong', t('labels.strong'), STATUS_STRONG],
                ['learning', t('labels.learning'), STATUS_LEARNING],
                ['reviewAgain', t('labels.reviewAgain'), STATUS_REVIEW],
                ['notStarted', t('labels.notStarted'), STATUS_NOT_STARTED],
              ].map(([key, label, colorClass]) => (
                <li key={key} className="inline-flex items-center gap-1">
                  <span aria-hidden="true" className={`inline-block h-2.5 w-2.5 rounded-sm ${colorClass}`} />
                  <span>{label}</span>
                </li>
              ))}
            </ul>
          </li>
        </ul>
      ),
    });
  }

  // ── Interview Simulations ────────────────────────────────────────────────
  if (simulations && simulations.recent.length > 0) {
    const recent = simulations.recent.slice(-5);
    const passed = recent.filter((row) => row.passed).length;
    const latest = recent[recent.length - 1];
    const latestLabel = formatDay(latest.completedAt.slice(0, 10));
    const headline =
      recent.length >= 2
        ? t('summary.simsMultiple', { passed, total: recent.length })
        : latest.passed
          ? t('summary.simsFirstPassed')
          : t('summary.simsFirstDone');
    sections.push({
      id: 'interview-simulations',
      heading: t('headings.simulations'),
      node: (
        <div className="mt-1">
          <p className="m-0 text-[11px] font-semibold text-deep-navy dark:text-gray-100">{headline}</p>
          <ScoreBars
            labels={labels}
            direction={direction}
            scores={recent.map((row, index) => {
              const label = formatDay(row.completedAt.slice(0, 10));
              return {
                key: `score-${index}`,
                label,
                correct: row.correct,
                total: row.correct + row.incorrect,
                passed: row.passed,
                tooltip: `${label}: ${row.correct} ${t('goalOf', { goal: String(row.correct + row.incorrect) })} · ${row.passed ? t('labels.passed') : t('labels.notPassed')}`,
              };
            })}
            passMark={simulations.passMark}
            maxScore={simulations.questionsAsked}
            passMarkLabel={t('labels.passMark', { passMark: simulations.passMark })}
            ariaLabel={t('aria.simulations', {
              count: recent.length,
              passMark: simulations.passMark,
            })}
            summary={headline}
            nLabel={t('nLabel', { n: recent.length })}
            table={{
              headings: [t('table.date'), t('table.correct'), t('table.result')],
              rows: recent.map((row) => [
                formatDay(row.completedAt.slice(0, 10)),
                `${row.correct} / ${row.correct + row.incorrect}`,
                row.passed ? t('labels.passed') : t('labels.notPassed'),
              ]),
            }}
            {...tableOptions('interview-simulations')}
          />
          {recent.length >= 2 && simulations.mostMissed.length > 0 && (
            <div className="mt-2">
              <p className="m-0 text-[10px] font-semibold text-immigo-gray-600 dark:text-gray-400">
                {t('labels.mostMissed')}
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {simulations.mostMissed.map((miss) => (
                  <span
                    key={miss.categoryId}
                    className="rounded-lg bg-immigo-gray-100 px-2 py-0.5 text-[10px] text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200"
                  >
                    {t('labels.missedChip', {
                      title: miss.title,
                      misses: miss.misses,
                      asked: miss.asked,
                    })}
                  </span>
                ))}
              </div>
            </div>
          )}
          <p className="m-0 mt-1 text-[10px] text-immigo-gray-500 dark:text-gray-400">
            {t('summary.weekAnswered', {
              week: latestLabel,
              answered: latest.correct,
              goal: simulations.passMark,
            })}
          </p>
        </div>
      ),
    });
  }

  // ── Reviews ──────────────────────────────────────────────────────────────
  if (reviews) {
    const next7Total = reviews.next7.reduce((sum, day) => sum + day.count, 0);
    if (reviews.dueNow > 0 || next7Total > 0) {
      sections.push({
        id: 'reviews',
        heading: t('headings.reviews'),
        node: (
          <DayColumns
            labels={labels}
            direction={direction}
            days={reviews.next7.map((day, index) => {
              const label = formatDay(day.date, 'weekday');
              return {
                key: `review-${index}`,
                label,
                segments: [{ key: 'due', value: day.count, colorClass: STATUS_REVIEW }],
                tooltip: `${label}: ${day.count}`,
              };
            })}
            ariaLabel={t('aria.reviews')}
            summary={
              reviews.dueNow > 0
                ? t('summary.reviewsDue', { count: reviews.dueNow })
                : t('summary.reviewsNone')
            }
            nLabel={t('nDays', { n: reviews.next7.length })}
            table={{
              headings: [t('table.day'), t('table.due')],
              rows: reviews.next7.map((day) => [formatDay(day.date, 'weekday'), String(day.count)]),
            }}
            legend={[{ key: 'due', label: t('labels.due'), colorClass: STATUS_REVIEW }]}
            {...tableOptions('reviews')}
          />
        ),
      });
    }
  }

  // ── First try on your own ────────────────────────────────────────────────
  if (firstTry30d && firstTry30d.eligible > 0) {
    const pct = Math.round((firstTry30d.clean / firstTry30d.eligible) * 100);
    const measured = firstTry30d.eligible >= 10;
    const weekly = firstTry30d.weekly.filter((week) => week.eligible > 0);
    sections.push({
      id: 'first-try',
      heading: t('headings.firstTry'),
      node: measured ? (
        <div className="mt-1">
          <p className="m-0 text-[11px] font-semibold text-deep-navy dark:text-gray-100">
            {t('summary.firstTry', { pct })}
          </p>
          {weekly.length > 1 && (
            <TrendLine
              labels={labels}
              direction={direction}
              points={weekly.map((week, index) => ({
                key: `first-try-${index}`,
                label: week.weekStart,
                value: Math.round((week.clean / week.eligible) * 100),
                tooltip: `${week.weekStart}: ${week.clean} / ${week.eligible}`,
              }))}
              ariaLabel={t('aria.firstTry')}
              summary={t('summary.firstTry', { pct })}
              nLabel={t('nLabel', { n: firstTry30d.eligible })}
              table={{
                headings: [t('table.week'), t('table.firstTry')],
                rows: weekly.map((week) => [
                  week.weekStart,
                  `${Math.round((week.clean / week.eligible) * 100)}%`,
                ]),
              }}
              {...tableOptions('first-try')}
            />
          )}
        </div>
      ) : (
        <div className="mt-1">
          <p className="m-0 text-[11px] font-semibold text-deep-navy dark:text-gray-100">
            {t('summary.firstTryNone')}
          </p>
          <UnlockBar
            value={firstTry30d.eligible}
            max={10}
            ariaLabel={t('nLabel', { n: firstTry30d.eligible })}
          />
        </div>
      ),
    });
  }

  // ── English ──────────────────────────────────────────────────────────────
  if (english && english.required && (english.reading.length > 0 || english.writing.length > 0)) {
    const results = [
      ...english.reading.map((passed, index) => ({
        key: `reading-${index}`,
        label: t('labels.reading'),
        passed,
      })),
      ...english.writing.map((passed, index) => ({
        key: `writing-${index}`,
        label: t('labels.writing'),
        passed,
      })),
    ];
    sections.push({
      id: 'english',
      heading: t('headings.english'),
      node: (
        <ul className="m-0 mt-1 flex list-none flex-wrap gap-1.5 p-0" data-testid="report-english">
          {results.map((result) => (
            <li
              key={result.key}
              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                result.passed
                  ? 'bg-art-blue-50 text-status-strong dark:bg-art-blue-900/30'
                  : 'bg-immigo-gray-100 text-status-review dark:bg-gray-700'
              }`}
            >
              {result.passed ? '✓' : '✗'} {result.label} ·{' '}
              {result.passed ? t('labels.passed') : t('labels.notPassed')}
            </li>
          ))}
        </ul>
      ),
    });
  }

  return sections;
}
