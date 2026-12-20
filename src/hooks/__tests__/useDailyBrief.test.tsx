import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readDailyBriefRecord } from '../../utils/cards/dailyBriefState';
import type { ApiClient, RecommendationPlanResponse } from '../../services/apiClient';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { ReportFactsV1 } from '../../types/reportFacts';
import { useDailyBrief } from '../useDailyBrief';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const response: RecommendationPlanResponse = {
  plan: {
    engineVersion: 'reco-1.0.0',
    generatedAt: '2026-11-29T00:00:00.000Z',
    degraded: false,
    degradedReasons: [],
    primary: {
      id: 'start_mode:practice',
      type: 'start_mode',
      params: { mode: 'practice' },
      titleKey: 'recommendation.action.start_mode.practice.title',
      ctaKey: 'recommendation.action.start_mode.cta',
      reasons: [],
    },
    secondary: [],
  },
  snapshotId: 'daily-brief-hook-snapshot',
  engineMode: 'on',
};

function options(overrides: Partial<Parameters<typeof useDailyBrief>[0]> = {}) {
  return {
    userId: 'daily-brief-hook-user',
    accountDate: '2026-11-29',
    accountTimezone: 'UTC',
    apiClient: {
      fetchWelcomeBanner: vi.fn().mockResolvedValue({
        message: 'A short daily note.',
        isNewUser: false,
      }),
    } as unknown as ApiClient,
    planResponse: response,
    eligibleToPresent: true,
    recordRecommendationEvent: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('useDailyBrief', () => {
  it('does not fetch a coach note before the card is eligible to present', () => {
    const props = options({ userId: 'daily-brief-ineligible-user', eligibleToPresent: false });
    renderHook(() => useDailyBrief(props));

    expect(props.apiClient?.fetchWelcomeBanner).not.toHaveBeenCalled();
  });

  it('records shown once with the persisted snapshot and welcome_banner surface', async () => {
    const props = options({ userId: 'daily-brief-shown-user' });
    localStorage.removeItem(`recommendation-shown:${response.snapshotId}`);
    const { result } = renderHook(() => useDailyBrief(props));

    await waitFor(() => expect(result.current.payload?.coachNote).toBe('A short daily note.'));
    await act(async () => {
      await result.current.recordShown();
      await result.current.recordShown();
    });

    expect(props.recordRecommendationEvent).toHaveBeenCalledOnce();
    expect(props.recordRecommendationEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        snapshotId: response.snapshotId,
        actionId: 'start_mode:practice',
      } satisfies Partial<RecommendationMessageAction>),
      'shown',
      'welcome_banner',
    );
    expect(localStorage.getItem(`recommendation-shown:${response.snapshotId}`)).toBe('done');
  });

  it('T1: does not set the shown flag when the shown event rejects', async () => {
    const props = options({
      userId: 'daily-brief-t1-user',
      recordRecommendationEvent: vi.fn().mockRejectedValue(new Error('event failed')),
    });
    localStorage.removeItem(`recommendation-shown:${response.snapshotId}`);
    const { result } = renderHook(() => useDailyBrief(props));

    await waitFor(() => expect(result.current.payload?.coachNote).toBe('A short daily note.'));

    await expect(result.current.recordShown()).rejects.toThrow('event failed');
    expect(localStorage.getItem(`recommendation-shown:${response.snapshotId}`)).not.toBe('done');
  });

  it('T2: sends shown once across remount after success', async () => {
    const props = options({
      userId: 'daily-brief-t2-user',
    });
    localStorage.removeItem(`recommendation-shown:${response.snapshotId}`);
    const { result, rerender } = renderHook(() => useDailyBrief(props));

    await waitFor(() => expect(result.current.payload?.coachNote).toBe('A short daily note.'));

    await act(async () => {
      await result.current.recordShown();
    });
    expect(props.recordRecommendationEvent).toHaveBeenCalledTimes(1);

    rerender({ ...props });
    await act(async () => {
      await result.current.recordShown();
    });
    expect(props.recordRecommendationEvent).toHaveBeenCalledTimes(1);
  });

  it('persists dismissal before awaiting the recommendation event', async () => {
    let resolveEvent!: () => void;
    const props = options({
      userId: 'daily-brief-dismiss-user',
      recordRecommendationEvent: vi.fn(() => new Promise<void>((resolve) => {
        resolveEvent = resolve;
      })),
    });
    const { result } = renderHook(() => useDailyBrief(props));
    await waitFor(() => expect(result.current.payload?.coachNote).toBe('A short daily note.'));

    let dismissal!: Promise<void>;
    act(() => {
      dismissal = result.current.dismiss();
    });

    expect(readDailyBriefRecord('daily-brief-dismiss-user', '2026-11-29')?.status).toBe('dismissed');
    expect(props.recordRecommendationEvent).toHaveBeenCalledWith(
      expect.objectContaining({ snapshotId: response.snapshotId }),
      'dismissed',
      'welcome_banner',
    );
    resolveEvent();
    await act(async () => dismissal);
  });

  it('CRD-03: sets yesterday from the previous day report facts', async () => {
    const props = options({
      userId: 'daily-brief-yesterday-user',
      accountDate: '2026-11-29',
      accountTimezone: 'UTC',
      records: [{
        id: 'report-2026-11-28',
        date: '2026-11-28',
        report_markdown: 'yesterday',
        report_facts: {
          v: 1,
          generatedAt: '2026-11-29T00:00:00.000Z',
          accountDate: '2026-11-29',
          timezone: 'UTC',
          language: 'en-US',
          testVersion: '2020',
          engineMode: 'on',
          today: { answered: 0, correct: 0, partial: 0, incorrect: 0, byMode: [], firstTry: null },
          last14Days: [
            { date: '2026-11-28', correct: 1, partial: 0, incorrect: 3 },
          ],
          weeklyGoal: { weeks: [{ weekStart: '2026-11-29', answered: 0 }], target: null, targetSource: null, daysLeftInWeek: 4 },
          bankJourney: [],
          focusAreas: [],
          reviews: null,
          simulations: null,
          firstTry30d: null,
          english: null,
        } as ReportFactsV1,
      }],
    });
    const { result } = renderHook(() => useDailyBrief(props));
    await waitFor(() => expect(result.current.payload?.yesterday).toEqual({
      kind: 'practice',
      answered: 4,
      correct: 1,
      strongArea: null,
      strongDelta: null,
    }));
  });

  it('CRD-03: leaves yesterday undefined when there is no prior report', async () => {
    const props = options({
      userId: 'daily-brief-no-yesterday-user',
      records: [],
    });
    const { result } = renderHook(() => useDailyBrief(props));
    await waitFor(() => expect(result.current.payload?.yesterday).toBeUndefined());
  });
});
