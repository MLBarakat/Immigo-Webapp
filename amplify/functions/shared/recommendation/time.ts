// Pure date helpers for the recommendation engine. No clock access: every
// instant comes from the caller-injected snapshot.

const DAY_MS = 24 * 60 * 60 * 1000;

export function toMillis(iso: string): number {
  const value = Date.parse(iso);
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid ISO timestamp: ${iso}`);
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
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(toMillis(iso)));
    const part = (type: string): string => parts.find((entry) => entry.type === type)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')}`;
  } catch {
    return dayKey(iso);
  }
}
