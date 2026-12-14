// PR-3 (F-08, F-17): hand-built progress charts, no chart dependency.
//
// Every chart is presentational: labels, summaries, `n` and table rows arrive as
// props, so the same component renders inside the app, in `renderToStaticMarkup`
// for print, and in tests without `window`. Hover and keyboard focus share one
// tooltip; colour is never the only signal.
import { useId, useState, type ReactNode } from 'react';

export interface ChartLabels {
  showAsTable: string;
  passed?: string;
  notPassed?: string;
}

export interface ChartTable {
  headings: readonly string[];
  rows: readonly (readonly string[])[];
}

interface ChartFrameProps {
  testId: string;
  labels: ChartLabels;
  summary: string;
  nLabel?: string;
  table?: ChartTable;
  /** Print mode renders the table open; interactive charts start closed. */
  tableOpen?: boolean;
  onTableToggle?: (open: boolean) => void;
  direction?: 'ltr' | 'rtl';
  /** Plan v4 PR-D: the activity calendar puts its summary under the strip. */
  summaryPlacement?: 'top' | 'bottom';
  className?: string;
  children: ReactNode;
}

export function ChartFrame({
  testId,
  labels,
  summary,
  nLabel,
  table,
  tableOpen,
  onTableToggle,
  direction = 'ltr',
  summaryPlacement = 'top',
  className = '',
  children,
}: ChartFrameProps): JSX.Element {
  const summaryId = useId();
  const [openState, setOpenState] = useState(false);
  const open = tableOpen ?? openState;
  const toggle = () => {
    const next = !open;
    if (tableOpen === undefined) setOpenState(next);
    onTableToggle?.(next);
  };
  const caption = (
    <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <span id={summaryId} className="font-semibold text-deep-navy dark:text-gray-100">
        {summary}
      </span>
      {nLabel && (
        <span className="text-[10px] text-immigo-gray-500 dark:text-gray-400">{nLabel}</span>
      )}
    </figcaption>
  );

  return (
    <figure
      data-testid={testId}
      dir={direction}
      className={`m-0 min-w-0 text-[11px] text-immigo-gray-700 dark:text-gray-200 ${className}`}
    >
      {summaryPlacement === 'top' && caption}
      {children}
      {summaryPlacement === 'bottom' && caption}
      {table && (
        <div className="mt-1">
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            className="text-[10.5px] font-semibold text-art-blue-700 underline underline-offset-2 dark:text-art-blue-200"
          >
            {labels.showAsTable}
          </button>
          {open && (
            <table className="mt-1 w-full border-collapse text-start text-[10.5px]">
              <thead>
                <tr>
                  {table.headings.map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="border-b border-immigo-gray-200 px-1 py-0.5 text-start font-semibold dark:border-gray-700"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, rowIndex) => (
                  <tr key={`${rowIndex}-${row.join('|')}`}>
                    {row.map((cell, cellIndex) => (
                      <td
                        key={`${cellIndex}-${cell}`}
                        className="border-b border-immigo-gray-200 px-1 py-0.5 dark:border-gray-700"
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </figure>
  );
}

function Tooltip({ text }: { text: string | null }): JSX.Element | null {
  if (!text) return null;
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute bottom-full start-0 z-popover mb-1 max-w-[220px] rounded-md bg-deep-navy px-2 py-1 text-[10.5px] font-medium text-star-white shadow"
    >
      {text}
    </span>
  );
}

// ── ScoreBars ────────────────────────────────────────────────────────────────
export interface ScoreDatum {
  key: string;
  label: string;
  correct: number;
  total: number;
  passed: boolean;
  tooltip: string;
}

export interface ScoreBarsProps {
  labels: ChartLabels;
  scores: readonly ScoreDatum[];
  passMark: number;
  maxScore?: number;
  passMarkLabel: string;
  ariaLabel: string;
  summary: string;
  nLabel?: string;
  table?: ChartTable;
  tableOpen?: boolean;
  onTableToggle?: (open: boolean) => void;
  direction?: 'ltr' | 'rtl';
}

const SCORE_WIDTH = 280;
const SCORE_HEIGHT = 104;
const SCORE_PAD = 10;
const SCORE_TOP = 16;

/** Vertical scores against a dashed pass mark. One bar per recorded simulation. */
export function ScoreBars({
  labels,
  scores,
  passMark,
  maxScore = 10,
  passMarkLabel,
  ariaLabel,
  summary,
  nLabel,
  table,
  tableOpen,
  onTableToggle,
  direction = 'ltr',
}: ScoreBarsProps): JSX.Element {
  const [active, setActive] = useState<string | null>(null);
  const slots = 5;
  const barWidth = 28;
  const gap = (SCORE_WIDTH - SCORE_PAD - 46 - barWidth * slots) / (slots - 1);
  const y = (value: number) =>
    SCORE_TOP + (SCORE_HEIGHT - SCORE_TOP - SCORE_PAD) * (1 - value / maxScore);
  const passY = y(passMark);
  const passedLabel = labels.passed ?? 'Passed';
  const notPassedLabel = labels.notPassed ?? 'Not passed';

  return (
    <ChartFrame
      testId="score-bars"
      labels={labels}
      summary={summary}
      nLabel={nLabel}
      table={table}
      tableOpen={tableOpen}
      onTableToggle={onTableToggle}
      direction={direction}
    >
      <div className="relative mt-1">
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${SCORE_WIDTH} ${SCORE_HEIGHT}`}
          className="w-full"
        >
          <line
            x1={SCORE_PAD - 6}
            x2={SCORE_WIDTH - 4}
            y1={passY}
            y2={passY}
            className="stroke-immigo-gray-500 dark:stroke-gray-400"
            strokeDasharray="4 3"
            strokeWidth={1}
          />
          <rect
            x={SCORE_WIDTH - 40}
            y={passY - 7}
            width={38}
            height={14}
            rx={7}
            className="fill-immigo-gray-50 stroke-immigo-gray-400 dark:fill-gray-800 dark:stroke-gray-500"
            strokeWidth={0.8}
          />
          <text
            x={SCORE_WIDTH - 21}
            y={passY + 3.5}
            textAnchor="middle"
            fontSize={9}
            fontWeight={700}
            className="fill-immigo-gray-600 dark:fill-gray-300"
          >
            {passMarkLabel}
          </text>
          {scores.slice(0, slots).map((score, index) => {
            const slotIndex = direction === 'rtl' ? slots - 1 - index : index;
            const x = SCORE_PAD + slotIndex * (barWidth + gap);
            const barY = y(score.correct);
            const height = Math.max(0, y(0) - barY);
            const isActive = active === score.key;
            return (
              <g
                key={score.key}
                data-score-bar
                tabIndex={0}
                aria-label={score.tooltip}
                className="cursor-default focus:outline-none"
                onMouseEnter={() => setActive(score.key)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(score.key)}
                onBlur={() => setActive(null)}
              >
                <rect
                  x={x - 4}
                  y={SCORE_TOP}
                  width={barWidth + 8}
                  height={SCORE_HEIGHT - SCORE_TOP}
                  fill="transparent"
                />
                <rect
                  x={x}
                  y={barY}
                  width={barWidth}
                  height={height}
                  rx={4}
                  className={
                    score.passed
                      ? 'fill-art-blue-600 dark:fill-art-blue-300'
                      : 'fill-art-red-600 dark:fill-art-red-400'
                  }
                  opacity={isActive ? 0.82 : 1}
                />
                <text
                  x={x + barWidth / 2}
                  y={barY - 4}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={700}
                  className="fill-deep-navy dark:fill-gray-100"
                >
                  {score.correct}
                  {score.passed ? ' ✓' : ' ✗'}
                </text>
                <text
                  x={x + barWidth / 2}
                  y={SCORE_HEIGHT - 14}
                  textAnchor="middle"
                  fontSize={9.5}
                  className="fill-immigo-gray-500 dark:fill-gray-400"
                >
                  {score.label}
                </text>
                <text
                  x={x + barWidth / 2}
                  y={SCORE_HEIGHT - 2}
                  textAnchor="middle"
                  fontSize={8.5}
                  className="fill-immigo-gray-500 dark:fill-gray-400"
                >
                  {score.passed ? passedLabel : notPassedLabel}
                </text>
              </g>
            );
          })}
        </svg>
        <Tooltip text={active ? scores.find((score) => score.key === active)?.tooltip ?? null : null} />
      </div>
    </ChartFrame>
  );
}

// ── DayColumns ───────────────────────────────────────────────────────────────
export interface DaySegment {
  key: string;
  value: number;
  colorClass: string;
}

export interface DayColumn {
  key: string;
  label: string;
  segments: readonly DaySegment[];
  tooltip: string;
}

export interface DayColumnsProps {
  labels: ChartLabels;
  days: readonly DayColumn[];
  ariaLabel: string;
  summary: string;
  nLabel?: string;
  table?: ChartTable;
  tableOpen?: boolean;
  onTableToggle?: (open: boolean) => void;
  legend?: readonly { key: string; label: string; colorClass: string }[];
  direction?: 'ltr' | 'rtl';
  testId?: string;
}

const DAY_WIDTH = 280;
const DAY_HEIGHT = 86;
const DAY_BOTTOM = 16;

/** One stacked column per day (answers, or reviews due). */
export function DayColumns({
  labels,
  days,
  ariaLabel,
  summary,
  nLabel,
  table,
  tableOpen,
  onTableToggle,
  legend,
  direction = 'ltr',
  testId = 'day-columns',
}: DayColumnsProps): JSX.Element {
  const [active, setActive] = useState<string | null>(null);
  const totals = days.map((day) => day.segments.reduce((sum, segment) => sum + segment.value, 0));
  const max = Math.max(1, ...totals);
  const count = Math.max(1, days.length);
  const gap = 3;
  const barWidth = Math.max(4, (DAY_WIDTH - 8 - gap * (count - 1)) / count);

  return (
    <ChartFrame
      testId={testId}
      labels={labels}
      summary={summary}
      nLabel={nLabel}
      table={table}
      tableOpen={tableOpen}
      onTableToggle={onTableToggle}
      direction={direction}
    >
      <div className="relative mt-1">
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${DAY_WIDTH} ${DAY_HEIGHT}`}
          className="w-full"
        >
          {days.map((day, index) => {
            const slotIndex = direction === 'rtl' ? days.length - 1 - index : index;
            const x = 4 + slotIndex * (barWidth + gap);
            let cursor = DAY_HEIGHT - DAY_BOTTOM;
            const total = Math.max(1, totals[index]);
            const isActive = active === day.key;
            return (
              <g
                key={day.key}
                tabIndex={0}
                aria-label={day.tooltip}
                className="cursor-default focus:outline-none"
                onMouseEnter={() => setActive(day.key)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(day.key)}
                onBlur={() => setActive(null)}
              >
                <rect
                  x={x - 1}
                  y={0}
                  width={barWidth + 2}
                  height={DAY_HEIGHT}
                  fill="transparent"
                />
                {day.segments.map((segment) => {
                  if (segment.value <= 0) return null;
                  const height = Math.max(1, (DAY_HEIGHT - DAY_BOTTOM - 2) * (segment.value / max));
                  cursor -= height;
                  return (
                    <rect
                      key={segment.key}
                      x={x}
                      y={cursor}
                      width={barWidth}
                      height={height}
                      className={segment.colorClass}
                      fill="currentColor"
                      opacity={isActive ? 0.82 : 1}
                    />
                  );
                })}
                <text
                  x={x + barWidth / 2}
                  y={DAY_HEIGHT - 3}
                  textAnchor="middle"
                  fontSize={8.5}
                  className="fill-immigo-gray-500 dark:fill-gray-400"
                >
                  {day.label}
                </text>
                {total > 0 && (
                  <text
                    x={x + barWidth / 2}
                    y={Math.max(9, DAY_HEIGHT - DAY_BOTTOM - 4)}
                    textAnchor="middle"
                    fontSize={8.5}
                    fontWeight={600}
                    className="fill-deep-navy dark:fill-gray-100"
                  >
                    {totals[index]}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <Tooltip text={active ? days.find((day) => day.key === active)?.tooltip ?? null : null} />
      </div>
      {legend && legend.length > 0 && (
        <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-immigo-gray-600 dark:text-gray-300">
          {legend.map((entry) => (
            <li key={entry.key} className="inline-flex items-center gap-1">
              <span aria-hidden="true" className={`inline-block h-2.5 w-2.5 rounded-sm ${entry.colorClass}`} />
              <span>{entry.label}</span>
            </li>
          ))}
        </ul>
      )}
    </ChartFrame>
  );
}

// ── GoalRing ─────────────────────────────────────────────────────────────────
export interface GoalRingProps {
  labels: ChartLabels;
  value: number;
  target: number;
  centerLabel: string;
  ariaLabel: string;
  summary: string;
  nLabel?: string;
  table?: ChartTable;
  tableOpen?: boolean;
  onTableToggle?: (open: boolean) => void;
  direction?: 'ltr' | 'rtl';
}

/** CSS ring, deliberately not an SVG, so it reads as a summary tile. */
export function GoalRing({
  labels,
  value,
  target,
  centerLabel,
  ariaLabel,
  summary,
  nLabel,
  table,
  tableOpen,
  onTableToggle,
  direction = 'ltr',
}: GoalRingProps): JSX.Element {
  const ratio = target > 0 ? Math.max(0, Math.min(1, value / target)) : 0;
  const ring = `conic-gradient(#2563eb ${ratio * 360}deg, #e2e8f0 0deg)`;
  return (
    <ChartFrame
      testId="goal-ring"
      labels={labels}
      summary={summary}
      nLabel={nLabel}
      table={table}
      tableOpen={tableOpen}
      onTableToggle={onTableToggle}
      direction={direction}
    >
      <div
        role="img"
        aria-label={ariaLabel}
        className="mt-1 flex h-[76px] w-[76px] items-center justify-center rounded-full dark:bg-gray-700"
        style={{ background: ring }}
      >
        <div className="flex h-[60px] w-[60px] flex-col items-center justify-center rounded-full bg-star-white text-center dark:bg-gray-800">
          <span className="text-[15px] font-extrabold leading-none text-deep-navy dark:text-gray-100">
            {value}
          </span>
          <span className="mt-0.5 text-[9px] text-immigo-gray-600 dark:text-gray-300">{centerLabel}</span>
        </div>
      </div>
    </ChartFrame>
  );
}

// ── WeekGoalBars ─────────────────────────────────────────────────────────────
export interface WeekGoalDatum {
  key: string;
  label: string;
  answered: number;
  met: boolean;
  tooltip: string;
}

export interface WeekGoalBarsProps {
  labels: ChartLabels;
  weeks: readonly WeekGoalDatum[];
  target: number;
  ariaLabel: string;
  summary: string;
  nLabel?: string;
  table?: ChartTable;
  tableOpen?: boolean;
  onTableToggle?: (open: boolean) => void;
  direction?: 'ltr' | 'rtl';
}

/** Weekly answered counts against a dashed goal line. */
export function WeekGoalBars({
  labels,
  weeks,
  target,
  ariaLabel,
  summary,
  nLabel,
  table,
  tableOpen,
  onTableToggle,
  direction = 'ltr',
}: WeekGoalBarsProps): JSX.Element {
  const [active, setActive] = useState<string | null>(null);
  const width = 280;
  const height = 64;
  const pad = 4;
  const bottom = 16;
  const count = Math.max(1, weeks.length);
  const gap = 6;
  const barWidth = Math.min(36, (width - pad * 2 - gap * (count - 1)) / count);
  const max = Math.max(1, target);
  const heightFor = (answered: number) =>
    Math.max(2, (height - bottom - 4) * Math.min(1, answered / max));

  return (
    <ChartFrame
      testId="week-goal-bars"
      labels={labels}
      summary={summary}
      nLabel={nLabel}
      table={table}
      tableOpen={tableOpen}
      onTableToggle={onTableToggle}
      direction={direction}
    >
      <div className="relative mt-1">
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full"
        >
          <line
            x1={pad}
            x2={width - pad}
            y1={height - bottom - heightFor(target)}
            y2={height - bottom - heightFor(target)}
            className="stroke-immigo-gray-400 dark:stroke-gray-500"
            strokeDasharray="4 3"
          />
          {weeks.map((week, index) => {
            const slotIndex = direction === 'rtl' ? weeks.length - 1 - index : index;
            const x = pad + slotIndex * (barWidth + gap);
            const barHeight = heightFor(week.answered);
            const y = height - bottom - barHeight;
            return (
              <g
                key={week.key}
                data-week-goal-bar
                tabIndex={0}
                aria-label={week.tooltip}
                className="cursor-default focus:outline-none"
                onMouseEnter={() => setActive(week.key)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(week.key)}
                onBlur={() => setActive(null)}
              >
                <rect x={x} y={0} width={barWidth} height={height} fill="transparent" />
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barHeight}
                  rx={4}
                  className={
                    week.met
                      ? 'fill-art-blue-600 dark:fill-art-blue-300'
                      : 'fill-immigo-gray-300 dark:fill-gray-600'
                  }
                />
                <text
                  x={x + barWidth / 2}
                  y={height - 3}
                  textAnchor="middle"
                  fontSize={9}
                  className="fill-immigo-gray-500 dark:fill-gray-400"
                >
                  {week.label}
                  {week.met ? ' ✓' : ''}
                </text>
              </g>
            );
          })}
        </svg>
        <Tooltip text={active ? weeks.find((week) => week.key === active)?.tooltip ?? null : null} />
      </div>
    </ChartFrame>
  );
}

// ── StackedWeeks ─────────────────────────────────────────────────────────────
export type StackedCounts = {
  strong: number;
  learning: number;
  reviewAgain: number;
  notStarted: number;
};

export interface StackedWeek {
  key: string;
  label: string;
  counts: StackedCounts;
  tooltip: string;
}

export interface StackedWeeksProps {
  labels: ChartLabels;
  weeks: readonly StackedWeek[];
  legend: readonly { key: string; label: string; colorClass: string }[];
  ariaLabel: string;
  summary: string;
  nLabel?: string;
  table?: ChartTable;
  tableOpen?: boolean;
  onTableToggle?: (open: boolean) => void;
  direction?: 'ltr' | 'rtl';
}

const STACK_ORDER: readonly (keyof StackedCounts)[] = ['strong', 'learning', 'reviewAgain', 'notStarted'];
const STACK_CLASS: Record<keyof StackedCounts, string> = {
  strong: 'fill-status-strong',
  learning: 'fill-status-learning',
  reviewAgain: 'fill-status-review',
  notStarted: 'fill-status-not-started',
};

/** Bank journey: one stacked column per week, mirrored for RTL. */
export function StackedWeeks({
  labels,
  weeks,
  legend,
  ariaLabel,
  summary,
  nLabel,
  table,
  tableOpen,
  onTableToggle,
  direction = 'ltr',
}: StackedWeeksProps): JSX.Element {
  const [active, setActive] = useState<string | null>(null);
  const width = 280;
  const height = 118;
  const pad = 4;
  const bottom = 16;
  const count = Math.max(1, weeks.length);
  const barWidth = Math.min(36, (width - pad * 2) / count - 10);
  const gap = count > 1 ? (width - pad * 2 - barWidth * count) / (count - 1) : 0;

  return (
    <ChartFrame
      testId="stacked-weeks"
      labels={labels}
      summary={summary}
      nLabel={nLabel}
      table={table}
      tableOpen={tableOpen}
      onTableToggle={onTableToggle}
      direction={direction}
    >
      <div className="relative mt-1">
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full"
        >
          {weeks.map((week, index) => {
            const slotIndex = direction === 'rtl' ? weeks.length - 1 - index : index;
            const x = count > 1
              ? pad + slotIndex * (barWidth + gap)
              : (width - barWidth) / 2;
            const total = Math.max(
              1,
              week.counts.strong + week.counts.learning + week.counts.reviewAgain + week.counts.notStarted,
            );
            let cursor = height - bottom;
            return (
              <g
                key={week.key}
                data-testid={`stacked-week-${week.key}`}
                tabIndex={0}
                aria-label={week.tooltip}
                className="cursor-default focus:outline-none"
                onMouseEnter={() => setActive(week.key)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(week.key)}
                onBlur={() => setActive(null)}
              >
                <rect x={x - 4} y={0} width={barWidth + 8} height={height} fill="transparent" />
                {STACK_ORDER.map((status) => {
                  const value = week.counts[status];
                  if (value <= 0) return null;
                  const segmentHeight = Math.max(1, (height - bottom - 8) * (value / total));
                  cursor -= segmentHeight;
                  return (
                    <rect
                      key={status}
                      x={x}
                      y={cursor}
                      width={barWidth}
                      height={Math.max(1, segmentHeight - 1.5)}
                      className={STACK_CLASS[status]}
                      fill="currentColor"
                      opacity={active === week.key ? 0.82 : 1}
                    />
                  );
                })}
                <text
                  x={x + barWidth / 2}
                  y={height - 3}
                  textAnchor="middle"
                  fontSize={9.5}
                  className="fill-immigo-gray-500 dark:fill-gray-400"
                >
                  {week.label}
                </text>
              </g>
            );
          })}
        </svg>
        <Tooltip text={active ? weeks.find((week) => week.key === active)?.tooltip ?? null : null} />
      </div>
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-immigo-gray-600 dark:text-gray-300">
        {legend.map((entry) => (
          <li key={entry.key} className="inline-flex items-center gap-1">
            <span aria-hidden="true" className={`inline-block h-2.5 w-2.5 rounded-sm ${entry.colorClass}`} />
            <span>{entry.label}</span>
          </li>
        ))}
      </ul>
    </ChartFrame>
  );
}

// ── TrendLine ────────────────────────────────────────────────────────────────
export interface TrendPoint {
  key: string;
  label: string;
  value: number;
  tooltip: string;
}

export interface TrendLineProps {
  labels: ChartLabels;
  points: readonly TrendPoint[];
  ariaLabel: string;
  summary: string;
  nLabel?: string;
  table?: ChartTable;
  tableOpen?: boolean;
  onTableToggle?: (open: boolean) => void;
  direction?: 'ltr' | 'rtl';
}

/** First-try rate by week. Values are already rounded percentages (0–100). */
export function TrendLine({
  labels,
  points,
  ariaLabel,
  summary,
  nLabel,
  table,
  tableOpen,
  onTableToggle,
  direction = 'ltr',
}: TrendLineProps): JSX.Element {
  const [active, setActive] = useState<string | null>(null);
  const width = 280;
  const height = 78;
  const pad = 30;
  const x = (index: number) =>
    points.length > 1 ? pad + (index * (width - 2 * pad)) / (points.length - 1) : width / 2;
  const y = (value: number) => height - 16 - ((height - 30) * value) / 100;
  const ordered = direction === 'rtl' ? [...points].reverse() : points;

  return (
    <ChartFrame
      testId="trend-line"
      labels={labels}
      summary={summary}
      nLabel={nLabel}
      table={table}
      tableOpen={tableOpen}
      onTableToggle={onTableToggle}
      direction={direction}
    >
      <div className="relative mt-1">
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full"
        >
          {[0, 50, 100].map((tick) => (
            <g key={tick}>
              <line
                x1={4}
                x2={width - 4}
                y1={y(tick)}
                y2={y(tick)}
                className="stroke-immigo-gray-200 dark:stroke-gray-700"
              />
              <text x={4} y={y(tick) - 2} fontSize={8.5} className="fill-immigo-gray-500 dark:fill-gray-400">
                {tick}%
              </text>
            </g>
          ))}
          {ordered.length > 1 && (
            <polyline
              points={ordered.map((point, index) => `${x(index)},${y(point.value)}`).join(' ')}
              fill="none"
              className="stroke-art-blue-600 dark:stroke-art-blue-300"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          )}
          {ordered.map((point, index) => (
            <g
              key={point.key}
              tabIndex={0}
              aria-label={point.tooltip}
              className="cursor-default focus:outline-none"
              onMouseEnter={() => setActive(point.key)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(point.key)}
              onBlur={() => setActive(null)}
            >
              <circle cx={x(index)} cy={y(point.value)} r={10} fill="transparent" />
              <circle
                cx={x(index)}
                cy={y(point.value)}
                r={4.5}
                className="fill-art-blue-600 stroke-star-white dark:fill-art-blue-300 dark:stroke-gray-800"
                strokeWidth={2}
              />
              {index === ordered.length - 1 && (
                <text
                  x={x(index)}
                  y={y(point.value) - 8}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={700}
                  className="fill-deep-navy dark:fill-gray-100"
                >
                  {point.value}%
                </text>
              )}
              <text
                x={x(index)}
                y={height - 1}
                textAnchor="middle"
                fontSize={9}
                className="fill-immigo-gray-500 dark:fill-gray-400"
              >
                {point.label}
              </text>
            </g>
          ))}
        </svg>
        <Tooltip text={active ? points.find((point) => point.key === active)?.tooltip ?? null : null} />
      </div>
    </ChartFrame>
  );
}

// ── ActivityDots ─────────────────────────────────────────────────────────────
export interface ActivityDay {
  key: string;
  label: string;
  active: boolean;
  isToday: boolean;
  tooltip: string;
}

export interface ActivityDotsProps {
  labels: ChartLabels;
  days: readonly ActivityDay[];
  ariaLabel: string;
  summary: string;
  nLabel?: string;
  table?: ChartTable;
  tableOpen?: boolean;
  onTableToggle?: (open: boolean) => void;
  direction?: 'ltr' | 'rtl';
}

/** 14 activity dots; hover and keyboard focus both read the same tooltip. */
export function ActivityDots({
  labels,
  days,
  ariaLabel,
  summary,
  nLabel,
  table,
  tableOpen,
  onTableToggle,
  direction = 'ltr',
}: ActivityDotsProps): JSX.Element {
  const [active, setActive] = useState<string | null>(null);
  return (
    <ChartFrame
      testId="activity-dots"
      labels={labels}
      summary={summary}
      nLabel={nLabel}
      table={table}
      tableOpen={tableOpen}
      onTableToggle={onTableToggle}
      direction={direction}
    >
      <div className="relative mt-1">
        <div role="group" aria-label={ariaLabel} className="flex flex-wrap gap-1.5">
          {days.map((day) => (
            <button
              key={day.key}
              type="button"
              aria-label={day.tooltip}
              className={`h-3.5 w-3.5 rounded-full border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500 ${
                day.active
                  ? 'border-art-blue-700 bg-art-blue-600 dark:border-art-blue-200 dark:bg-art-blue-300'
                  : 'border-immigo-gray-300 bg-immigo-gray-100 dark:border-gray-600 dark:bg-gray-700'
              } ${day.isToday ? 'ring-2 ring-art-blue-400 ring-offset-1 dark:ring-art-blue-200 dark:ring-offset-gray-800' : ''}`}
              onMouseEnter={() => setActive(day.key)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(day.key)}
              onBlur={() => setActive(null)}
            />
          ))}
        </div>
        <Tooltip text={active ? days.find((day) => day.key === active)?.tooltip ?? null : null} />
      </div>
    </ChartFrame>
  );
}

// ── UnlockBar ────────────────────────────────────────────────────────────────
export function UnlockBar({
  value,
  max,
  ariaLabel,
  testId = 'unlock-bar',
}: {
  value: number;
  max: number;
  ariaLabel: string;
  testId?: string;
}): JSX.Element {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div data-testid={testId} className="mt-1">
      <div
        role="img"
        aria-label={ariaLabel}
        className="h-2 overflow-hidden rounded-full bg-immigo-gray-200 dark:bg-gray-700"
      >
        <div
          className="h-full origin-left rounded-full bg-art-blue-600 dark:bg-art-blue-300"
          style={{ transform: `scaleX(${ratio})` }}
        />
      </div>
      <p className="mt-1 text-[10px] text-immigo-gray-500 dark:text-gray-400">{ariaLabel}</p>
    </div>
  );
}
