import { useCallback, useRef, useState } from 'react';
import type { ApiClient, MockExamReview, MockExamReviewDecision, MockExamReviewDecisionChoice } from '../services/apiClient';
import { MockExamService } from '../services/mockExamService';
import type { SimulationMode } from '../context/conversationContextTypes';
import { logger } from '../logger';

export interface InterviewReportView {
  review: MockExamReview | null;
  decision: MockExamReviewDecision | null;
  proceeded: boolean;
  showNextStep: boolean;
  isLoading: boolean;
  error: string | null;
  decisionSaving: boolean;
  decisionError: string | null;
}

interface CachedInterviewReport extends InterviewReportView {
  decisionLoaded: boolean;
}

interface InterviewReportCache {
  ownerUserId: string | null;
  reports: Record<string, CachedInterviewReport>;
}

interface UseInterviewReportOptions {
  userId: string | null;
  language: string;
  apiClient: Pick<ApiClient, 'getMockExamFeedback'> | null;
  t: (key: string) => string;
  onContinueWithGoal: (goal: string, mode: SimulationMode) => Promise<boolean>;
  onStartNewInterview: () => Promise<boolean>;
  onGoalRefresh: (goal: string) => Promise<void>;
}

const emptyReport: CachedInterviewReport = {
  review: null,
  decision: null,
  proceeded: false,
  showNextStep: true,
  isLoading: false,
  error: null,
  decisionSaving: false,
  decisionError: null,
  decisionLoaded: false,
};

export function useInterviewReport(options: UseInterviewReportOptions) {
  const {
    userId,
    language,
    apiClient,
    t,
    onContinueWithGoal,
    onStartNewInterview,
    onGoalRefresh,
  } = options;
  const [cache, setCache] = useState<InterviewReportCache>({
    ownerUserId: userId,
    reports: {},
  });
  const cacheRef = useRef(cache);
  const savingExamIdsRef = useRef(new Set<string>());
  const loadRequestIdRef = useRef(0);

  const updateReport = useCallback((
    examId: string,
    update: Partial<CachedInterviewReport>,
  ) => {
    const previous = cacheRef.current;
    const reports = previous.ownerUserId === userId ? previous.reports : {};
    const next: InterviewReportCache = {
      ownerUserId: userId,
      reports: {
        ...reports,
        [examId]: { ...emptyReport, ...reports[examId], ...update },
      },
    };
    cacheRef.current = next;
    setCache(next);
  }, [userId]);

  const getCachedReport = useCallback((examId: string) => {
    if (cacheRef.current.ownerUserId !== userId) return emptyReport;
    return cacheRef.current.reports[examId] ?? emptyReport;
  }, [userId]);

  const getReport = useCallback((examId: string): InterviewReportView => {
    const report = cache.ownerUserId === userId
      ? cache.reports[examId] ?? emptyReport
      : emptyReport;
    return {
      review: report.review,
      decision: report.decision,
      proceeded: report.proceeded,
      showNextStep: report.decision !== null || !report.proceeded,
      isLoading: report.isLoading,
      error: report.error,
      decisionSaving: report.decisionSaving,
      decisionError: report.decisionError,
    };
  }, [cache, userId]);

  const load = useCallback(async (examId: string): Promise<void> => {
    const requestId = ++loadRequestIdRef.current;
    const current = getCachedReport(examId);
    if (current.review && current.decisionLoaded
      && (current.decision !== null || current.proceeded)) {
      return;
    }
    if (!apiClient || !userId) {
      updateReport(examId, {
        isLoading: false,
        error: t('workspace.examReview.unavailable'),
      });
      return;
    }

    updateReport(examId, {
      isLoading: true,
      error: null,
      decisionError: null,
    });
    try {
      const [review, decision, proceeded] = await Promise.all([
        current.review
          ? Promise.resolve(current.review)
          : apiClient.getMockExamFeedback(examId, language),
        current.decisionLoaded
          ? Promise.resolve(current.decision)
          : MockExamService.getReviewDecision(userId, examId),
        current.decision
          ? Promise.resolve(false)
          : MockExamService.hasUserProceededAfterExam(userId, examId),
      ]);
      // Ignore results from a stale request: a newer load call has since started.
      if (requestId !== loadRequestIdRef.current) return;
      updateReport(examId, {
        review,
        decision,
        decisionLoaded: true,
        proceeded: decision ? false : proceeded,
        isLoading: false,
        error: null,
      });
    } catch (error) {
      if (requestId !== loadRequestIdRef.current) return;
      logger.warn('Could not generate mock exam feedback.', { examId, error: String(error) });
      updateReport(examId, {
        isLoading: false,
        error: t('workspace.examReview.loadFailed'),
      });
    }
  }, [
    getCachedReport,
    apiClient,
    language,
    t,
    userId,
    updateReport,
  ]);

  const saveDecision = useCallback(async (
    examId: string,
    choice: MockExamReviewDecisionChoice,
    note: string | null,
  ): Promise<MockExamReviewDecision | null> => {
    if (!userId || savingExamIdsRef.current.has(examId)) {
      updateReport(examId, {
        decisionError: t('workspace.examReview.saveFailed'),
      });
      return null;
    }

    savingExamIdsRef.current.add(examId);
    updateReport(examId, {
      decisionSaving: true,
      decisionError: null,
    });
    try {
      const result = await MockExamService.recordReviewDecision(
        userId,
        examId,
        choice,
        note,
      );
      updateReport(examId, {
        decision: result.decision,
        decisionLoaded: true,
      });

      if ((result.decision.choice === 'practice' || result.decision.choice === 'study')
        && result.decision.note) {
        try {
          await onGoalRefresh(result.decision.note);
        } catch (error) {
          logger.warn('The saved interview decision could not refresh account settings in memory.', {
            examId,
            error: String(error),
          });
          updateReport(examId, {
            decisionError: t('workspace.examReview.goalRefreshFailed'),
          });
        }
      }
      if (!result.wasCreated
        && (result.decision.choice !== choice || result.decision.note !== note)) {
        updateReport(examId, {
          decisionError: t('workspace.examReview.alreadyDecided'),
        });
      }
      if (result.wasCreated) {
        const recommendedChoice = getCachedReport(examId).review?.feedback.recommendedChoice;
        if (recommendedChoice) {
          void MockExamService.recordRecommendationEventForDecision(
            userId,
            result.decision.choice,
            recommendedChoice,
          );
        }
      }
      return result.decision;
    } catch (error) {
      logger.error('Could not save the Standard Interview decision.', undefined, {
        examId,
        error: String(error),
      });
      updateReport(examId, {
        decisionError: t('workspace.examReview.saveFailed'),
      });
      return null;
    } finally {
      savingExamIdsRef.current.delete(examId);
      updateReport(examId, { decisionSaving: false });
    }
  }, [
    getCachedReport,
    onGoalRefresh,
    t,
    userId,
    updateReport,
  ]);

  const continueDecision = useCallback(async (
    examId: string,
    decision: MockExamReviewDecision,
  ): Promise<boolean> => {
    try {
      if (decision.choice === 'practice' || decision.choice === 'study') {
        if (!decision.note) return false;
        return await onContinueWithGoal(decision.note, decision.choice);
      }
      if (decision.choice === 'new_interview') {
        return await onStartNewInterview();
      }
      return false;
    } catch (error) {
      logger.error('Could not continue with the saved interview decision.', undefined, {
        examId,
        choice: decision.choice,
        error: String(error),
      });
      return false;
    }
  }, [onContinueWithGoal, onStartNewInterview]);

  return { getReport, load, saveDecision, continueDecision };
}
