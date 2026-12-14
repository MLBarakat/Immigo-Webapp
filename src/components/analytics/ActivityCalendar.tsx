// Plan v4 PR-D §8.5: the Activity block is a two-week calendar strip.
//
// Pure presentational view: the server's `reporting.activity.activeDaysLast14`
// supplies the active-day count and `reportFacts.last14Days` supplies the daily
// answer counts. No number is recomputed on the client except the streak, which
// is derived from the same 14 day rows for the header chip.
import { ChartFrame, type ChartLabels } from '../charts/ProgressCharts';
import type { ActivityCalendarDay } from '../../utils/activityCalendar';

export interface ActivityCalendarLabels {
  activeDays: string;
  dayLabel: string;
  ariaLabel: string;
  empty: string;
  tableDay: string;
  tablePracticed: string;
  legendLess: string;
  legendMore: string;
}

interface ActivityCalendarProps {
  days: readonly ActivityCalendarDay[] | null | undefined;
  activeDays: number;
  /** Account-local today, `YYYY-MM-DD`. */
  accountDate: string;
  locale: string;
  direction: 'ltr' | 'rtl';
  labels: ActivityCalendarLabels;
  chartLabels: ChartLabels;
}

const DAY_MS = 86_400_000;
const WEEK_LENGTH = 7;

/** 0 = no answers, 3 = the busiest day. */
const INTENSITY_CLASS: readonly string[] = [
  'border-immigo-gray-200 bg-immigo-gray-100 dark:border-gray-600 dark:bg-gray-700',
  'border-art-blue-200 bg-art-blue-100 dark:border-art-blue-900 dark:bg-art-blue-900/40',
  'border-art-blue-400 bg-art-blue-300 dark:border-art-blue-700 dark:bg-art-blue-700',
  'border-art-blue-700 bg-art-blue-600 dark:border-art-blue-300 dark:bg-art-blue-300',
];

function parseDateOnly(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const time = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isFinite(time) ? time : null;
}

function isoDate(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

function answersOn(day: ActivityCalendarDay | undefined): number {
  if (!day) return 0;
  return day.correct + day.partial + day.incorrect;
}

function intensityFor(answers: number): number {
  if (answers <= 0) return 0;
  if (answers <= 5) return 1;
  if (answers <= 15) return 2;
  return 3;
}

/** Locale week start as a JS day index (0 = Sunday). Defaults to Monday. */
function firstDayOfWeek(locale: string): number {
  try {
    const intl = Intl as unknown as {
      Locale?: new (tag: string) => { weekInfo?: { firstDay?: number } };
    };
    const firstDay = intl.Locale ? new intl.Locale(locale).weekInfo?.firstDay : undefined;
    if (typeof firstDay === 'number' && firstDay >= 1 && firstDay <= 7) {
      return firstDay % 7;
    }
  } catch {
    // Older runtimes without Intl.Locale.weekInfo use Monday.
  }
  return 1;
}

export function ActivityCalendar({
  days,
  activeDays,
  accountDate,
  locale,
  direction,
  labels,
  chartLabels,
}: ActivityCalendarProps): JSX.Element {
  const today = parseDateOnly(accountDate);
  if (!today || !days || days.length === 0) {
    return (
      <p data-testid="activity-empty" className="mt-1 text-[10.5px] text-immigo-gray-500 dark:text-gray-400">
        {labels.empty}
      </p>
    );
  }

  const firstDay = firstDayOfWeek(locale);
  const todayIndex = new Date(today).getUTCDay();
  const currentWeekStart = today - ((todayIndex - firstDay + WEEK_LENGTH) % WEEK_LENGTH) * DAY_MS;
  const stripStart = currentWeekStart - WEEK_LENGTH * DAY_MS;
  const byDate = new Map(days.map((day) => [day.date, day]));
  const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' });
  const dayFormat = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

  const cells = Array.from({ length: WEEK_LENGTH * 2 }, (_, index) => {
    const time = stripStart + index * DAY_MS;
    const date = isoDate(time);
    const answers = answersOn(byDate.get(date));
    const isToday = time === today;
    const isFuture = time > today;
    const dayLabel = dayFormat.format(time);
    return {
      key: date,
      date,
      dayLabel,
      answers,
      isToday,
      isFuture,
      intensity: isFuture ? 0 : intensityFor(answers),
      ariaLabel: labels.dayLabel.replace('{{day}}', dayLabel).replace('{{count}}', String(answers)),
    };
  });

  const weekdayLetters = cells.slice(WEEK_LENGTH, WEEK_LENGTH * 2).map((cell) => ({
    key: `weekday-${cell.key}`,
    label: weekdayFormat.format(parseDateOnly(cell.date) ?? today),
  }));

  return (
    <ChartFrame
      testId="activity-calendar"
      labels={chartLabels}
      summary={labels.activeDays.replace('{{n}}', String(activeDays))}
      summaryPlacement="bottom"
      direction={direction}
      table={{
        headings: [labels.tableDay, labels.tablePracticed],
        rows: cells.map((cell) => [cell.dayLabel, String(cell.answers)]),
      }}
      className="mt-1"
    >
      <div
        data-testid="activity-calendar-grid"
        role="group"
        aria-label={labels.ariaLabel}
        className="mt-1 grid grid-cols-7 gap-1"
      >
        {weekdayLetters.map((letter) => (
          <span
            key={letter.key}
            aria-hidden="true"
            className="text-center text-[9.5px] font-bold text-immigo-gray-500 dark:text-gray-400"
          >
            {letter.label}
          </span>
        ))}
        {cells.map((cell) => (
          <span
            key={cell.key}
            role="img"
            aria-label={cell.ariaLabel}
            title={cell.ariaLabel}
            data-intensity={cell.intensity}
            data-today={cell.isToday ? 'true' : undefined}
            data-future={cell.isFuture ? 'true' : undefined}
            className={`block aspect-square rounded-lg border ${INTENSITY_CLASS[cell.intensity]} ${
              cell.isToday ? 'outline outline-2 outline-offset-1 outline-deep-navy dark:outline-white' : ''
            } ${cell.isFuture ? 'border-dashed bg-transparent dark:bg-transparent' : ''}`}
          />
        ))}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-end gap-1 text-[10px] text-immigo-gray-600 dark:text-gray-300">
        <span>{labels.legendLess}</span>
        {[0, 1, 2, 3].map((intensity) => (
          <span
            key={`legend-${intensity}`}
            aria-hidden="true"
            className={`inline-block h-2.5 w-2.5 rounded-sm border ${INTENSITY_CLASS[intensity]}`}
          />
        ))}
        <span>{labels.legendMore}</span>
      </div>
    </ChartFrame>
  );
}
