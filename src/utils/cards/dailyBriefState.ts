import type { RecommendationActionView, RecommendationProgressView } from '../../services/apiClient';

export interface DailyBriefRecord {
  v: 1;
  status: 'presented' | 'acted' | 'dismissed' | 'superseded';
  snapshotId: string | null;
  actions: RecommendationActionView[];
  coverage?: RecommendationProgressView['coverage'];
  coachNote?: string;
}

const KEY_PREFIX = 'immigo.cards.daily:';
const memoryRecords = new Map<string, DailyBriefRecord>();

export function dailyBriefStorageKey(userId: string, accountDate: string): string {
  return `${KEY_PREFIX}${userId}:${accountDate}`;
}

function isRecord(value: unknown): value is DailyBriefRecord {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return candidate.v === 1
    && (candidate.status === 'presented'
      || candidate.status === 'acted'
      || candidate.status === 'dismissed'
      || candidate.status === 'superseded')
    && (candidate.snapshotId === null || typeof candidate.snapshotId === 'string')
    && Array.isArray(candidate.actions)
    && candidate.actions.every(action =>
      typeof action === 'object'
      && action !== null
      && typeof (action as Record<string, unknown>).id === 'string'
      && typeof (action as Record<string, unknown>).type === 'string'
      && typeof (action as Record<string, unknown>).params === 'object'
      && (action as Record<string, unknown>).params !== null,
    )
    && (candidate.coachNote === undefined || typeof candidate.coachNote === 'string');
}

export function readDailyBriefRecord(
  userId: string,
  accountDate: string,
): DailyBriefRecord | null {
  if (!userId || !accountDate) return null;
  const key = dailyBriefStorageKey(userId, accountDate);
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return memoryRecords.get(key) ?? null;
  }
  if (raw !== null) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isRecord(parsed)) return null;
      memoryRecords.set(key, parsed);
      return parsed;
    } catch {
      return null;
    }
  }
  return memoryRecords.get(key) ?? null;
}

export function writeDailyBriefRecord(
  userId: string,
  accountDate: string,
  record: DailyBriefRecord,
): void {
  if (!userId || !accountDate) return;
  const key = dailyBriefStorageKey(userId, accountDate);
  const previous = readDailyBriefRecord(userId, accountDate);
  const next = previous?.snapshotId && !record.snapshotId
    ? { ...record, snapshotId: previous.snapshotId }
    : record;
  memoryRecords.set(key, next);
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // The in-memory record remains available for this page load.
  }
}

export function clearDailyBriefRecord(userId: string, accountDate: string): void {
  if (!userId || !accountDate) return;
  const key = dailyBriefStorageKey(userId, accountDate);
  memoryRecords.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // Best effort; the key is still cleared from this page's memory.
  }
}

export function clearDailyBriefRecords(userId: string): void {
  if (!userId) return;
  const prefix = `${KEY_PREFIX}${userId}:`;
  for (const key of memoryRecords.keys()) {
    if (key.startsWith(prefix)) memoryRecords.delete(key);
  }
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(prefix)) localStorage.removeItem(key);
    }
  } catch {
    // The in-memory records are cleared even when browser storage is unavailable.
  }
}
