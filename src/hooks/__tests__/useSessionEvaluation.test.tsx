import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchSessionEvaluation } from '../../services/liveProgressService';
import { computeSessionEvaluation } from '../../services/sessionEvaluationService';
import { useSessionEvaluation } from '../useSessionEvaluation';

vi.mock('../../services/liveProgressService', () => ({ fetchSessionEvaluation: vi.fn() }));

describe('useSessionEvaluation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('ignores a late response from the previous user and test version', async () => {
    let resolveOld: ((value: ReturnType<typeof computeSessionEvaluation>) => void) | undefined;
    let resolveNew: ((value: ReturnType<typeof computeSessionEvaluation>) => void) | undefined;
    vi.mocked(fetchSessionEvaluation)
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveNew = resolve; }));

    const { result, rerender } = renderHook(
      ({ userId, version }: { userId: string; version: '2008' | '2020' }) =>
        useSessionEvaluation(userId, 'session-1', version, version),
      { initialProps: { userId: 'user-old', version: '2008' as '2008' | '2020' } },
    );
    rerender({ userId: 'user-new', version: '2020' });

    await act(async () => resolveNew?.(computeSessionEvaluation([
      { item_id: 'q-001', test_version: '2020', verdict: 'correct', created_at: '2026-12-04T10:00:00Z' },
    ], [], '2020')));
    await waitFor(() => expect(result.current.evaluation?.accuracyPct).toBe(100));

    await act(async () => resolveOld?.(computeSessionEvaluation([
      { item_id: '2008-001', test_version: '2008', verdict: 'incorrect', created_at: '2026-12-04T10:00:00Z' },
    ], [], '2008')));

    expect(result.current.evaluation?.bankTotal).toBe(128);
    expect(result.current.evaluation?.accuracyPct).toBe(100);
  });
});
