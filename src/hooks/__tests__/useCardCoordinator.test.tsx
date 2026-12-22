import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatPersistenceService } from '../../services/chatPersistenceService';
import {
  dailyBriefStorageKey,
  readDailyBriefRecord,
  writeDailyBriefRecord,
  clearDailyBriefRecords,
} from '../../utils/cards/dailyBriefState';
import type { DailyBriefRecord } from '../../utils/cards/dailyBriefState';
import type {
  ActivitySummaryPayload,
  DailyBriefPayload,
  WelcomeBackPayload,
} from '../../utils/cards/cardTypes';
import { useCardCoordinator } from '../useCardCoordinator';

beforeEach(() => {
  localStorage.clear();
});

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

const summary: ActivitySummaryPayload = {
  activityId: 'act-1',
  mode: 'practice',
  outcome: 'exited',
  answered: 5,
  correct: 3,
  partial: 1,
  incorrect: 1,
  firstTry: null,
  focusAreas: [],
  dueCount: null,
  questionsStudied: null,
  position: null,
  durationMinutes: 4,
  interrupted: false,
  completed: false,
};

const welcomeBack: WelcomeBackPayload = {
  weeklyAnswered: 12,
  weeklyTarget: 50,
  today: null,
  savedNextStep: null,
  recommendation: null,
  dueCount: null,
  strongDelta: null,
  gapDays: null,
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

describe('useCardCoordinator daily brief persistence', () => {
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

  it('reconciles the account day when a render crosses midnight before the next timer tick', () => {
    clearDailyBriefRecords('coordinator-user');
    let accountDate = '2026-11-29';
    vi.spyOn(ChatPersistenceService, 'getSessionDate').mockImplementation(() => accountDate);
    const { result, rerender } = renderHook(
      (props: Parameters<typeof useCardCoordinator>[0]) => useCardCoordinator(props),
      { initialProps: options({ dailyPlan: null }) },
    );
    expect(result.current.cards.banner).toBeNull();

    accountDate = '2026-11-30';
    act(() => rerender(options({ dailyPlan: brief })));

    expect(result.current.state.accountDate).toBe('2026-11-30');
    expect(result.current.cards.banner?.type).toBe('daily_brief');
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

describe('F-08 Daily Brief suppression', () => {
  it('does not show the Daily Brief after a Session Summary is dismissed', () => {
    const { result, rerender } = renderHook(
      (props: Parameters<typeof useCardCoordinator>[0]) => useCardCoordinator(props),
      { initialProps: options({ userId: 'user-summary', sessionSummary: summary }) },
    );
    expect(result.current.cards.banner?.type).toBe('session_summary');

    act(() => rerender(options({ userId: 'user-summary', sessionSummary: null })));

    expect(result.current.cards.banner).toBeNull();
  });

  it('does not show the Daily Brief after Welcome back is dismissed', () => {
    writeDailyBriefRecord('user-welcome', ChatPersistenceService.getSessionDate('UTC'), {
      v: 1,
      status: 'presented',
      snapshotId: 'snapshot-1',
      actions: [],
    });
    const { result, rerender } = renderHook(
      (props: Parameters<typeof useCardCoordinator>[0]) => useCardCoordinator(props),
      { initialProps: options({ userId: 'user-welcome', welcomeBack }) },
    );
    expect(result.current.cards.banner?.type).toBe('welcome_back');

    act(() => rerender(options({ userId: 'user-welcome', welcomeBack: null })));

    expect(result.current.cards.banner).toBeNull();
  });

  it('F-08 gap return: keeps the Daily Brief superseded when a gap Welcome back renders', () => {
    writeDailyBriefRecord('user-welcome-gap', ChatPersistenceService.getSessionDate('UTC'), {
      v: 1,
      status: 'presented',
      snapshotId: 'snapshot-1',
      actions: [],
    });
    const { result } = renderHook(
      (props: Parameters<typeof useCardCoordinator>[0]) => useCardCoordinator(props),
      {
        initialProps: options({
          userId: 'user-welcome-gap',
          welcomeBack: { ...welcomeBack, gapDays: 6 },
        }),
      },
    );
    expect(result.current.cards.banner?.type).toBe('welcome_back');
    expect(
      readDailyBriefRecord('user-welcome-gap', ChatPersistenceService.getSessionDate('UTC'))?.status,
    ).toBe('superseded');
  });

  it('still shows the Daily Brief when only the Resume card was dismissed', () => {
    const { result } = renderHook(
      (props: Parameters<typeof useCardCoordinator>[0]) => useCardCoordinator(props),
      {
        initialProps: options({
          unfinished: {
            exam: {
              id: 'exam-1',
              test_version: '2020',
              current_index: 4,
              question_ids: ['q-1'],
              correct_count: 2,
              incorrect_count: 1,
              include_english_simulation: false,
              english_stage: 'none',
            },
            answered: 4,
            remaining: 16,
          },
        }),
      },
    );
    expect(result.current.cards.banner?.type).toBe('resume_interview');

    act(() => {
      result.current.send({ kind: 'banner_dismissed', card: 'resume_interview' });
    });

    expect(result.current.cards.banner?.type).toBe('daily_brief');
  });

  it('shows the Daily Brief on a day after the summary was shown', () => {
    writeDailyBriefRecord('user-yesterday', '2020-01-01', {
      v: 1,
      status: 'superseded',
      snapshotId: 'snapshot-1',
      actions: [],
    });

    const { result } = renderHook(
      (props: Parameters<typeof useCardCoordinator>[0]) => useCardCoordinator(props),
      { initialProps: options({ userId: 'user-yesterday' }) },
    );

    expect(result.current.cards.banner?.type).toBe('daily_brief');
  });

  it('keeps the Daily Brief eligible for another user on the same device', () => {
    const { result, rerender } = renderHook(
      (props: Parameters<typeof useCardCoordinator>[0]) => useCardCoordinator(props),
      { initialProps: options({ userId: 'user-device-a', sessionSummary: summary }) },
    );
    expect(result.current.cards.banner?.type).toBe('session_summary');

    act(() => rerender(options({ userId: 'user-device-b', sessionSummary: null })));

    expect(result.current.cards.banner?.type).toBe('daily_brief');
  });

  it('keeps the Daily Brief suppressed after a reload once the summary was shown', () => {
    const first = renderHook(
      (props: Parameters<typeof useCardCoordinator>[0]) => useCardCoordinator(props),
      { initialProps: options({ userId: 'user-reload', sessionSummary: summary }) },
    );
    expect(first.result.current.cards.banner?.type).toBe('session_summary');
    first.unmount();

    const reloaded = renderHook(
      (props: Parameters<typeof useCardCoordinator>[0]) => useCardCoordinator(props),
      { initialProps: options({ userId: 'user-reload' }) },
    );

    expect(reloaded.result.current.cards.banner).toBeNull();
  });
});
