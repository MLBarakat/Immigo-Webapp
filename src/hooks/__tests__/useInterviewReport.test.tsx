import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockExamService } from '../../services/mockExamService';
import type {
  ApiClient,
  MockExamReview,
  MockExamReviewDecision,
} from '../../services/apiClient';
import { useInterviewReport } from '../useInterviewReport';

const review: MockExamReview = {
  report: 'Interview report',
  feedback: {
    summary: 'A concise review.',
    strengths: [],
    suggestions: [],
    recommendedMode: 'practice',
    recommendationReason: 'Practice will reinforce the weaker areas.',
    recommendedChoice: 'practice',
  },
  scorecard: {
    testVersion: '2020',
    civics: {
      correct: 8,
      incorrect: 2,
      total: 10,
      accuracyPercent: 80,
      passAt: 12,
      thresholdReached: false,
    },
    english: { included: false, readingPassed: null, writingPassed: null },
  },
  questionOutcomes: [],
  suggestedFocus: [],
};

const makeDecision = (
  choice: MockExamReviewDecision['choice'],
  note: string | null,
): MockExamReviewDecision => ({
  choice,
  note,
  decidedAt: '2026-12-01T00:00:00Z',
});

const getReview = vi.fn<Pick<ApiClient, 'getMockExamFeedback'>['getMockExamFeedback']>();
const getReviewDecision = vi.spyOn(MockExamService, 'getReviewDecision');
const hasProceeded = vi.spyOn(MockExamService, 'hasUserProceededAfterExam');
const recordDecision = vi.spyOn(MockExamService, 'recordReviewDecision');
const recordRecommendationEvent = vi.spyOn(MockExamService, 'recordRecommendationEventForDecision');
const onContinueWithGoal = vi.fn(async () => true);
const onStartNewInterview = vi.fn(async () => true);
const onGoalRefresh = vi.fn(async () => undefined);
const translate = (key: string) => key;

function options(userId = 'user-1') {
  return {
    userId,
    language: 'en-US',
    apiClient: { getMockExamFeedback: getReview },
    t: translate,
    onContinueWithGoal,
    onStartNewInterview,
    onGoalRefresh,
  };
}

beforeEach(() => {
  getReview.mockResolvedValue(review);
  getReviewDecision.mockResolvedValue(null);
  hasProceeded.mockResolvedValue(true);
  recordDecision.mockResolvedValue({
    wasCreated: true,
    decision: makeDecision('practice', 'Symbols'),
  });
  recordRecommendationEvent.mockResolvedValue({ recorded: true });
  onContinueWithGoal.mockResolvedValue(true);
  onStartNewInterview.mockResolvedValue(true);
  onGoalRefresh.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('useInterviewReport', () => {
  it('T4: older slower report load cannot overwrite a newer request', async () => {
    // Deferred promises to make the first request slow
    let resolveFirstReview!: (r: MockExamReview) => void;
    let resolveFirstDecision!: (d: MockExamReviewDecision | null) => void;
    let resolveFirstProceeded!: (p: boolean) => void;
    const firstReview = new Promise<MockExamReview>((resolve) => { resolveFirstReview = resolve; });
    const firstDecision = new Promise<MockExamReviewDecision | null>((resolve) => { resolveFirstDecision = resolve; });
    const firstProceeded = new Promise<boolean>((resolve) => { resolveFirstProceeded = resolve; });

    getReview.mockImplementationOnce(() => firstReview);
    getReviewDecision.mockImplementationOnce(() => firstDecision);
    hasProceeded.mockImplementationOnce(() => firstProceeded);

    // Fast values consumed by the second request after the once-mocks are exhausted
    getReview.mockResolvedValue(review);
    getReviewDecision.mockResolvedValue(makeDecision('practice', 'Symbols'));
    hasProceeded.mockResolvedValue(true);

    const { result } = renderHook(() => useInterviewReport(options()));

    let firstLoadPromise: Promise<void>;
    act(() => {
      firstLoadPromise = result.current.load('exam-1');
    });
    expect(result.current.getReport('exam-1').isLoading).toBe(true);

    // Start the second (fast) load immediately
    await act(async () => {
      await result.current.load('exam-1');
    });

    // Second request completed first
    expect(result.current.getReport('exam-1').isLoading).toBe(false);
    expect(result.current.getReport('exam-1').review).toEqual(review);
    expect(result.current.getReport('exam-1').decision).toEqual(makeDecision('practice', 'Symbols'));

    // Resolve the stale first request - it must be ignored
    await act(async () => {
      resolveFirstReview(review);
      resolveFirstDecision(null);
      resolveFirstProceeded(true);
      await firstLoadPromise;
    });

    // Report must not have been overwritten by the stale request
    expect(result.current.getReport('exam-1').review).toEqual(review);
    expect(result.current.getReport('exam-1').decision).toEqual(makeDecision('practice', 'Symbols'));
    expect(result.current.getReport('exam-1').isLoading).toBe(false);
  });

  it('caches the report and saved decision when reopening the same exam', async () => {
    getReviewDecision.mockResolvedValue(makeDecision('study', 'Symbols'));
    const { result } = renderHook(() => useInterviewReport(options()));

    await act(async () => result.current.load('exam-1'));
    await act(async () => result.current.load('exam-1'));

    expect(getReview).toHaveBeenCalledOnce();
    expect(getReviewDecision).toHaveBeenCalledOnce();
    expect(hasProceeded).toHaveBeenCalledOnce();
    expect(result.current.getReport('exam-1')).toMatchObject({
      decision: { choice: 'study', note: 'Symbols' },
      showNextStep: true,
    });
  });

  it('rechecks whether the learner proceeded when no decision was saved', async () => {
    hasProceeded.mockResolvedValue(false);
    const { result } = renderHook(() => useInterviewReport(options()));

    await act(async () => result.current.load('exam-1'));
    await act(async () => result.current.load('exam-1'));

    expect(getReview).toHaveBeenCalledOnce();
    expect(hasProceeded).toHaveBeenCalledTimes(2);
    expect(result.current.getReport('exam-1').showNextStep).toBe(true);
  });

  it('hides next-step choices when the learner already proceeded without a saved decision', async () => {
    hasProceeded.mockResolvedValue(true);
    const { result } = renderHook(() => useInterviewReport(options()));

    await act(async () => result.current.load('exam-1'));

    expect(result.current.getReport('exam-1').showNextStep).toBe(false);
  });

  it('records a recommendation event only for a newly created decision', async () => {
    const { result } = renderHook(() => useInterviewReport(options()));
    await act(async () => result.current.load('exam-1'));

    await act(async () => {
      await result.current.saveDecision('exam-1', 'practice', 'Symbols');
    });

    expect(recordDecision).toHaveBeenCalledWith('user-1', 'exam-1', 'practice', 'Symbols');
    expect(recordRecommendationEvent).toHaveBeenCalledWith('user-1', 'practice', 'practice');
    expect(onGoalRefresh).toHaveBeenCalledWith('Symbols');
    expect(result.current.getReport('exam-1').decision).toEqual(makeDecision('practice', 'Symbols'));
  });

  it('keeps an existing decision authoritative and reports a conflicting save', async () => {
    recordDecision.mockResolvedValue({
      wasCreated: false,
      decision: makeDecision('study', 'Symbols'),
    });
    const { result } = renderHook(() => useInterviewReport(options()));
    await act(async () => result.current.load('exam-1'));

    await act(async () => {
      await result.current.saveDecision('exam-1', 'practice', 'Rights');
    });

    expect(result.current.getReport('exam-1')).toMatchObject({
      decision: { choice: 'study', note: 'Symbols' },
      decisionError: 'workspace.examReview.alreadyDecided',
    });
    expect(recordRecommendationEvent).not.toHaveBeenCalled();
  });

  it('does not record another recommendation event for an already-saved matching decision', async () => {
    recordDecision.mockResolvedValue({
      wasCreated: false,
      decision: makeDecision('practice', 'Symbols'),
    });
    const { result } = renderHook(() => useInterviewReport(options()));
    await act(async () => result.current.load('exam-1'));

    await act(async () => {
      await result.current.saveDecision('exam-1', 'practice', 'Symbols');
    });

    expect(result.current.getReport('exam-1').decisionError).toBeNull();
    expect(recordRecommendationEvent).not.toHaveBeenCalled();
  });

  it.each([
    { choice: 'practice' as const, note: 'Symbols', mode: 'practice' },
    { choice: 'study' as const, note: 'Symbols', mode: 'study' },
  ])('continues a saved $choice decision through the existing mode handler', async ({ choice, note, mode }) => {
    const { result } = renderHook(() => useInterviewReport(options()));

    await expect(result.current.continueDecision('exam-1', makeDecision(choice, note))).resolves.toBe(true);
    expect(onContinueWithGoal).toHaveBeenCalledWith(note, mode);
  });

  it('starts a new interview only for the new-interview decision', async () => {
    const { result } = renderHook(() => useInterviewReport(options()));

    await expect(result.current.continueDecision(
      'exam-1',
      makeDecision('new_interview', null),
    )).resolves.toBe(true);
    expect(onStartNewInterview).toHaveBeenCalledOnce();
    expect(onContinueWithGoal).not.toHaveBeenCalled();
  });

  it.each(['finish_for_now', 'review_answers'] as const)(
    'does not start a session for the %s decision',
    async choice => {
      const { result } = renderHook(() => useInterviewReport(options()));

      await expect(result.current.continueDecision(
        'exam-1',
        makeDecision(choice, null),
      )).resolves.toBe(false);
      expect(onStartNewInterview).not.toHaveBeenCalled();
      expect(onContinueWithGoal).not.toHaveBeenCalled();
    },
  );

  it('does not expose one account’s cached report to another account', async () => {
    const { result, rerender } = renderHook(
      ({ userId }: { userId: string }) => useInterviewReport(options(userId)),
      { initialProps: { userId: 'user-1' } },
    );
    await act(async () => result.current.load('exam-1'));

    rerender({ userId: 'user-2' });

    await waitFor(() => expect(result.current.getReport('exam-1').review).toBeNull());
  });
});
