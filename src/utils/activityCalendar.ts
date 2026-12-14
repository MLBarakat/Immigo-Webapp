// Plan v4 PR-D §8.5: Activity calendar maths live outside the component file
// so the view module only exports components (react-refresh) and the streak can
// be unit-tested without React.

export interface ActivityCalendarDay {
  date: string;
  correct: number;
  partial: number;
  incorrect: number;
}

const DAY_MS = 86_400_000;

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

/** Consecutive active days ending today (or yesterday if today is still quiet). */
export function deriveActivityStreak(
  days: readonly ActivityCalendarDay[] | null | undefined,
  accountDate: string,
): number {
  const today = parseDateOnly(accountDate);
  if (!today || !days || days.length === 0) return 0;
  const activeByDate = new Map<string, boolean>();
  for (const day of days) activeByDate.set(day.date, answersOn(day) > 0);

  let cursor = today;
  if (!activeByDate.get(isoDate(cursor))) cursor -= DAY_MS;
  let streak = 0;
  while (activeByDate.get(isoDate(cursor))) {
    streak += 1;
    cursor -= DAY_MS;
  }
  return streak;
}
