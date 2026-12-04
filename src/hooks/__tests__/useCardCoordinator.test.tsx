import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatPersistenceService } from '../../services/chatPersistenceService';
import {
  dailyBriefStorageKey,
  readDailyBriefRecord,
  writeDailyBriefRecord,
  clearDailyBriefRecords,
} from '../../utils/cards/dailyBriefState';
import type { DailyBriefRecord } from '../../utils/cards/dailyBriefState';
import type { DailyBriefPayload } from '../../utils/cards/cardTypes';
import { useCardCoordinator } from '../useCardCoordinator';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

const brief: DailyBriefPayload = {
  snapshotId: 'snapshot-1',
  engineMode: 'on',
  actions: [],
  degraded: false,
};

function options(overrides: Partial<Parameters<typeof useCardCoordinator>[0]> = {}) {
  return {
    userId: 'coordinator-user',
    accountTimezone: 'UTC',
    authReady: true,
    onboardingTerminal: true,
    onboardingHandoffPending: false,
    isSessionActive: false,
    isAssistantBusy: false,
    focusGatePending: false,
    lookup: 'ready' as const,
    unfinished: null,
    engineMode: 'on' as const,
    dailyPlan: brief,
    ...overrides,
  };
}

function record(status: DailyBriefRecord['status']): DailyBriefRecord {
  return {
    v: 1,
    status,
    snapshotId: 'snapshot-1',
    actions: [],
  };
}

describe('useCardCoordinator', () => {
  it('persists a presented brief as superseded when another session starts', async () => {
    vi.spyOn(ChatPersistenceService, 'getSessionDate').mockReturnValue('2026-11-29');
    writeDailyBriefRecord('coordinator-user', '2026-11-29', record('presented'));
    const { result, rerender } = renderHook(props => useCardCoordinator(props), {
      initialProps: options(),
    });

    expect(result.current.cards.banner?.type).toBe('daily_brief');
    rerender(options({ isSessionActive: true }));
    await waitFor(() => {
      expect(readDailyBriefRecord('coordinator-user', '2026-11-29')?.status).toBe('superseded');
    });
    rerender(options());
    expect(result.current.cards.banner).toBeNull();
  });

  it('does not present a brief after a session that started before the plan loaded', async () => {
    vi.spyOn(ChatPersistenceService, 'getSessionDate').mockReturnValue('2026-11-29');
    const { result, rerender } = renderHook(props => useCardCoordinator(props), {
      initialProps: options({ dailyPlan: null }),
    });

    expect(result.current.cards.banner).toBeNull();
    rerender(options({ dailyPlan: null, isSessionActive: true }));
    await waitFor(() => {
      expect(readDailyBriefRecord('coordinator-user', '2026-11-29')?.status).toBe('superseded');
    });
    rerender(options());

    expect(result.current.cards.banner).toBeNull();
  });

  it('restores the new account-day state when the date rolls over', async () => {
    let accountDate = '2026-11-29';
    vi.spyOn(ChatPersistenceService, 'getSessionDate').mockImplementation(() => accountDate);
    writeDailyBriefRecord('coordinator-user', '2026-11-30', record('dismissed'));
    const { result } = renderHook(() => useCardCoordinator(options()));

    accountDate = '2026-11-30';
    act(() => window.dispatchEvent(new Event('focus')));

    await waitFor(() => expect(result.current.state.accountDate).toBe('2026-11-30'));
    expect(result.current.cards.banner).toBeNull();
    expect(localStorage.getItem(dailyBriefStorageKey('coordinator-user', '2026-11-30'))).not.toBeNull();
  });

  it('checks for account-day rollover while the app remains open and idle', async () => {
    let accountDate = '2026-11-29';
    vi.useFakeTimers();
    vi.spyOn(ChatPersistenceService, 'getSessionDate').mockImplementation(() => accountDate);
    const { result } = renderHook(() => useCardCoordinator(options()));

    accountDate = '2026-11-30';
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    expect(result.current.state.accountDate).toBe('2026-11-30');
  });

  it('T8: coordinator and dailyBrief record agree after present → act → dismiss → rollover', async () => {
    clearDailyBriefRecords('coordinator-user');
    vi.spyOn(ChatPersistenceService, 'getSessionDate').mockReturnValue('2026-11-29');
    const { result } = renderHook(() => useCardCoordinator(options()));

    // Banner auto-presents: coordinator state moves to 'presented'
    await waitFor(() => expect(result.current.state.daily).toBe('presented'));
    // useDailyBrief.markPresented() would persist this; simulate it:
    writeDailyBriefRecord('coordinator-user', '2026-11-29', record('presented'));
    expect(readDailyBriefRecord('coordinator-user', '2026-11-29')?.status).toBe('presented');
    expect(result.current.state.daily).toBe(readDailyBriefRecord('coordinator-user', '2026-11-29')?.status);

    // Act on the brief
    act(() => {
      result.current.send({ kind: 'daily_acted' });
    });
    writeDailyBriefRecord('coordinator-user', '2026-11-29', record('acted'));
    expect(result.current.state.daily).toBe('acted');
    expect(result.current.state.daily).toBe(readDailyBriefRecord('coordinator-user', '2026-11-29')?.status);

    // Dismiss the brief
    act(() => {
      result.current.send({ kind: 'banner_dismissed', card: 'daily_brief' });
    });
    writeDailyBriefRecord('coordinator-user', '2026-11-29', record('dismissed'));
    expect(result.current.state.daily).toBe('dismissed');
    expect(result.current.state.daily).toBe(readDailyBriefRecord('coordinator-user', '2026-11-29')?.status);

    // Day rollover: coordinator moves to the new day; no carried-over record
    let accountDate = '2026-11-29';
    vi.spyOn(ChatPersistenceService, 'getSessionDate').mockImplementation(() => accountDate);
    accountDate = '2026-11-30';
    act(() => window.dispatchEvent(new Event('focus')));
    await waitFor(() => expect(result.current.state.accountDate).toBe('2026-11-30'));
    // New day: no persisted record carried over from the previous day
    expect(readDailyBriefRecord('coordinator-user', '2026-11-30')).toBeNull();
  });
});
