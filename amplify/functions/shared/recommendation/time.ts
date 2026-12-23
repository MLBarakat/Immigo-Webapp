// Pure date helpers for the recommendation engine. No clock access: every
// instant comes from the caller-injected snapshot.

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_FORMATTERS = new Map<string, Intl.DateTimeFormat>();
const MILLIS_CACHE = new Map<string, number>();

export function toMillis(iso: string): number {
  let value = MILLIS_CACHE.get(iso);
  if (value === undefined) {
    value = Date.parse(iso);
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid ISO timestamp: ${iso}`);
    }
    MILLIS_CACHE.set(iso, value);
  }
  return value;
}

export function diffDays(from: string, to: string): number {
  return (toMillis(to) - toMillis(from)) / DAY_MS;
}

export function addDays(iso: string, days: number): string {
  return new Date(toMillis(iso) + days * DAY_MS).toISOString();
}

export function dayKey(iso: string): string {
  return new Date(toMillis(iso)).toISOString().slice(0, 10);
}

export function addDayKey(value: string, days: number): string {
  const base = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(base)) {
    throw new Error(`Invalid day key: ${value}`);
  }
  return new Date(base + days * DAY_MS).toISOString().slice(0, 10);
}

export function wholeDaysBetweenDayKeys(from: string, to: string): number {
  const fromMs = Date.parse(`${from}T00:00:00.000Z`);
  const toMs = Date.parse(`${to}T00:00:00.000Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) {
    throw new Error(`Invalid day keys: ${from}, ${to}`);
  }
  return Math.floor((toMs - fromMs) / DAY_MS);
}

export function localDate(iso: string, timeZone: string): string {
  if (timeZone === 'UTC' || timeZone === 'Etc/UTC') {
    if (iso.length >= 10 && iso.charCodeAt(4) === 45 && iso.charCodeAt(7) === 45) {
      return iso.slice(0, 10);
    }
    const match = /^(\d{4}-\d{2}-\d{2})T/.exec(iso);
    if (match?.[1]) return match[1];
    return new Date(toMillis(iso)).toISOString().slice(0, 10);
  }
  try {
    let formatter = DATE_FORMATTERS.get(timeZone);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      DATE_FORMATTERS.set(timeZone, formatter);
    }
    const date = new Date(toMillis(iso));
    // `format` is about three times faster than `formatToParts`, which matters
    // because report and plan builders call this once per graded answer. The
    // en-US 2-digit pattern is MM/DD/YYYY; anything else takes the slow path.
    const text = formatter.format(date);
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(text)) {
      return `${text.slice(6, 10)}-${text.slice(0, 2)}-${text.slice(3, 5)}`;
    }
    const parts = formatter.formatToParts(date);
    const part = (type: string): string => parts.find((entry) => entry.type === type)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')}`;
  } catch {
    return dayKey(iso);
  }
}
