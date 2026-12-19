import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLearningActivity } from '../useLearningActivity';
import type { LearningActivityRow } from '../../services/learningActivityService';

const mocks = vi.hoisted(() => ({
  start: vi.fn(),
  end: vi.fn(),
  getOpen: vi.fn(),
  getEndedBetween: vi.fn(),
  touch: vi.fn(),
  markSummaryShown: vi.fn(),
}));

vi.mock('../../services/learningActivityService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/learningActivityService')>();
  return {
    ...actual,
    LearningActivityService: {
      start: mocks.start,
      end: mocks.end,
      getOpen: mocks.getOpen,
      getEndedBetween: mocks.getEndedBetween,
      touch: mocks.touch,
      markSummaryShown: mocks.markSummaryShown,
    },
  };
});

const row = (overrides: Partial<LearningActivityRow> = {}): LearningActivityRow => ({
  id: 'activity-1',
  user_id: 'user-1',
  session_id: 'session-1',
  mode: 'practice',
  test_version: '2020',
  focus_category_ids: [],
  exam_id: null,
  started_at: '2026-12-11T10:00:00.000Z',
  last_activity_at: '2026-12-11T10:00:00.000Z',
  ended_at: null,
  outcome: null,
  summary_shown_at: null,
  created_at: '2026-12-11T10:00:00.000Z',
  updated_at: '2026-12-11T10:00:00.000Z',
  ...overrides,
});

const options = {
  userId: 'user-1',
  accountTimezone: 'UTC',
  sessionId: 'session-1',
  testVersion: '2020' as const,
  hasUnfinishedInterview: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.getOpen.mockResolvedValue(null);
  mocks.getEndedBetween.mockResolvedValue([]);
  mocks.start.mockResolvedValue(row());
  mocks.end.mockResolvedValue(row({ ended_at: '2026-12-11T10:05:00.000Z', outcome: 'exited' }));
});

describe('useLearningActivity', () => {
  it('starts one activity, opens the gate, and closes it with a single end write', async () => {
    const onActivityEnded = vi.fn();
    const { result } = renderHook(() => useLearningActivity({ ...options, onActivityEnded }));
    await waitFor(() => expect(mocks.getOpen).toHaveBeenCalled());

    await act(async () => {
      await result.current.startActivity({ mode: 'practice', focusCategoryIds: ['history'] });
    });

    expect(mocks.start).toHaveBeenCalledWith('user-1', expect.objectContaining({
      mode: 'practice',
      closeOpenAs: 'exited',
    }));
    expect(result.current.state).toBe('active');
    expect(result.current.gate.isActive).toBe(true);
    expect(result.current.gate.activityId).toBe('activity-1');

    let first = false;
    let second = true;
    await act(async () => {
      first = await result.current.endActivity('exited');
      second = await result.current.endActivity('exited');
    });

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(mocks.end).toHaveBeenCalledTimes(1);
    expect(mocks.end).toHaveBeenCalledWith('user-1', 'activity-1', 'exited');
    expect(onActivityEnded).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe('ended');
    expect(result.current.gate.isActive).toBe(false);
    expect(result.current.lastEnded?.outcome).toBe('exited');
  });

  it('refuses to end before an activity is active', async () => {
    const { result } = renderHook(() => useLearningActivity(options));
    let ended = true;
    await act(async () => {
      ended = await result.current.endActivity('exited');
    });
    expect(ended).toBe(false);
    expect(mocks.end).not.toHaveBeenCalled();
  });

  it('ends a same-day banner activity without continuing it first', async () => {
    mocks.getOpen.mockResolvedValueOnce(row({ last_activity_at: new Date().toISOString() }));
    const onActivityEnded = vi.fn();
    const { result } = renderHook(() => useLearningActivity({ ...options, onActivityEnded }));
    await waitFor(() => expect(result.current.bannerActivity?.id).toBe('activity-1'));
    expect(result.current.state).toBe('idle');

    let ended = false;
    await act(async () => {
      ended = await result.current.endActivity('exited');
    });

    expect(ended).toBe(true);
    expect(mocks.end).toHaveBeenCalledWith('user-1', 'activity-1', 'exited');
    expect(onActivityEnded).toHaveBeenCalledWith(expect.objectContaining({
      outcome: 'exited',
      activity: expect.objectContaining({ id: 'activity-1' }),
    }));
    expect(result.current.state).toBe('ended');
    expect(result.current.bannerActivity).toBeNull();
  });

  it('keeps the activity active and surfaces the error when the end write fails online', async () => {
    mocks.end.mockRejectedValueOnce(new Error('network'));
    const { result } = renderHook(() => useLearningActivity(options));
    await waitFor(() => expect(mocks.getOpen).toHaveBeenCalled());
    await act(async () => {
      await result.current.startActivity({ mode: 'study' });
      await result.current.endActivity('exited');
    });
    await waitFor(() => expect(result.current.endError).toBe(true));
    expect(result.current.state).toBe('active');
    expect(result.current.gate.isActive).toBe(true);
  });

  it('A-3 closes an interview as completed through the same single write', async () => {
    mocks.start.mockResolvedValueOnce(row({ mode: 'standard', exam_id: 'exam-1' }));
    mocks.end.mockResolvedValueOnce(row({ ended_at: '2026-12-11T10:05:00.000Z', outcome: 'completed' }));
    const onActivityEnded = vi.fn();
    const { result } = renderHook(() => useLearningActivity({ ...options, onActivityEnded }));
    await waitFor(() => expect(mocks.getOpen).toHaveBeenCalled());

    await act(async () => {
      await result.current.startActivity({ mode: 'standard', examId: 'exam-1' });
      await result.current.endActivity('completed');
    });

    expect(mocks.end).toHaveBeenCalledWith('user-1', 'activity-1', 'completed');
    expect(onActivityEnded).toHaveBeenCalledWith(expect.objectContaining({
      outcome: 'completed',
      activity: expect.objectContaining({ id: 'activity-1' }),
    }));
    expect(result.current.gate.isActive).toBe(false);
  });
});
