import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearDailyBriefRecord,
  clearDailyBriefRecords,
  dailyBriefStorageKey,
  readDailyBriefRecord,
  writeDailyBriefRecord,
} from '../dailyBriefState';
import type { DailyBriefRecord } from '../dailyBriefState';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

const record = (overrides: Partial<DailyBriefRecord> = {}): DailyBriefRecord => ({
  v: 1,
  status: 'presented',
  snapshotId: 'snapshot-1',
  actions: [],
  ...overrides,
});

describe('daily brief day-state', () => {
  it('round-trips an account-local day record and isolates dates and users', () => {
    writeDailyBriefRecord('user-1', '2026-11-29', record());

    expect(readDailyBriefRecord('user-1', '2026-11-29')).toEqual(record());
    expect(readDailyBriefRecord('user-1', '2026-11-30')).toBeNull();
    expect(readDailyBriefRecord('user-2', '2026-11-29')).toBeNull();
  });

  it('ignores malformed JSON and unsupported record versions', () => {
    localStorage.setItem(dailyBriefStorageKey('user-1', '2026-11-29'), '{');
    expect(readDailyBriefRecord('user-1', '2026-11-29')).toBeNull();

    localStorage.setItem(dailyBriefStorageKey('user-1', '2026-11-29'), JSON.stringify({
      ...record(),
      v: 2,
    }));
    expect(readDailyBriefRecord('user-1', '2026-11-29')).toBeNull();
  });

  it('does not replace a persisted snapshot id with a null id', () => {
    writeDailyBriefRecord('user-1', '2026-11-29', record());
    writeDailyBriefRecord('user-1', '2026-11-29', record({
      snapshotId: null,
      coachNote: 'A new note',
    }));

    expect(readDailyBriefRecord('user-1', '2026-11-29')).toMatchObject({
      snapshotId: 'snapshot-1',
      coachNote: 'A new note',
    });
  });

  it('clears only the requested account’s records across all dates', () => {
    writeDailyBriefRecord('logout-user', '2026-11-29', record());
    writeDailyBriefRecord('logout-user', '2026-11-30', record({ snapshotId: 'snapshot-next-day' }));
    writeDailyBriefRecord('other-user', '2026-11-29', record({ snapshotId: 'snapshot-other' }));

    clearDailyBriefRecords('logout-user');

    expect(readDailyBriefRecord('logout-user', '2026-11-29')).toBeNull();
    expect(readDailyBriefRecord('logout-user', '2026-11-30')).toBeNull();
    expect(readDailyBriefRecord('other-user', '2026-11-29')?.snapshotId).toBe('snapshot-other');
  });

  it('falls back to memory when browser storage throws and clears only the requested key', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Storage disabled');
    });
    writeDailyBriefRecord('user-1', '2026-11-29', record());
    expect(setItem).toHaveBeenCalled();
    expect(readDailyBriefRecord('user-1', '2026-11-29')).toEqual(record());

    setItem.mockRestore();
    writeDailyBriefRecord('user-2', '2026-11-29', record({ snapshotId: 'snapshot-2' }));
    clearDailyBriefRecord('user-1', '2026-11-29');
    expect(readDailyBriefRecord('user-1', '2026-11-29')).toBeNull();
    expect(readDailyBriefRecord('user-2', '2026-11-29')?.snapshotId).toBe('snapshot-2');
  });
});
