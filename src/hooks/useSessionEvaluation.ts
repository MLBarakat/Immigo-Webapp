import { useEffect, useRef, useState } from 'react';
import { fetchSessionEvaluation } from '../services/liveProgressService';
import { computeSessionEvaluation, type SessionEvaluation, type TestVersion } from '../services/sessionEvaluationService';
import { logger } from '../logger';

export interface SessionEvaluationState {
  evaluation: SessionEvaluation | null;
  status: 'loading' | 'ready' | 'error';
  updatedAt: Date | null;
}

export function useSessionEvaluation(
  userId: string | undefined,
  sessionId: string | null,
  testVersion: TestVersion,
  refreshToken: unknown,
): SessionEvaluationState {
  const [state, setState] = useState<SessionEvaluationState>(() => ({
    evaluation: userId ? null : computeSessionEvaluation([], [], testVersion),
    status: userId ? 'loading' : 'ready',
    updatedAt: userId ? null : new Date(),
  }));
  const requestGeneration = useRef(0);

  useEffect(() => {
    if (!userId) return;
    const generation = ++requestGeneration.current;
    void fetchSessionEvaluation(userId, sessionId, testVersion).then((evaluation) => {
      if (requestGeneration.current !== generation) return;
      setState({ evaluation, status: 'ready', updatedAt: new Date() });
    }).catch((error: unknown) => {
      if (requestGeneration.current !== generation) return;
      logger.warn('[SessionAnalytics] Could not refresh committed session evaluation.', { error: String(error) });
      setState({ evaluation: null, status: 'error', updatedAt: null });
    });
    return () => { requestGeneration.current += 1; };
  }, [userId, sessionId, testVersion, refreshToken]);

  return state;
}
