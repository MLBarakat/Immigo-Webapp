import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActivitySummaryPayload } from '../../../utils/cards/cardTypes';
import type { RecommendationMessageAction } from '../../../context/conversationContextTypes';
import { SessionSummaryCard } from '../SessionSummaryCard';

afterEach(() => cleanup());

const basePayload: ActivitySummaryPayload = {
  activityId: 'act-1',
  mode: 'practice',
  outcome: 'completed',
  answered: 5,
  correct: 3,
  partial: 1,
  incorrect: 1,
  firstTry: null,
  focusAreas: [],
  dueCount: null,
  questionsStudied: null,
  position: null,
  durationMinutes: null,
  interrupted: false,
  completed: true,
};

const makePayload = (overrides: Partial<ActivitySummaryPayload> = {}): ActivitySummaryPayload =>
  ({ ...basePayload, ...overrides } as ActivitySummaryPayload);

const makeAction = (overrides: Partial<RecommendationMessageAction> = {}): RecommendationMessageAction =>
  ({
    kind: 'recommendation',
    actionId: 'rec-1',
    actionType: 'start_mode',
    params: { mode: 'practice' },
    snapshotId: null,
    label: 'Keep practicing',
    variant: 'primary',
    ...overrides,
  } as RecommendationMessageAction);

const renderSummary = (payload: ActivitySummaryPayload, onApply = vi.fn(() => Promise.resolve(true))) => {
  const onKeep = vi.fn();
  const onFinish = vi.fn();
  const onDismiss = vi.fn();
  const onChooseMode = vi.fn();
  render(
    <SessionSummaryCard
      payload={payload}
      onApply={onApply}
      onKeep={onKeep}
      onFinish={onFinish}
      onDismiss={onDismiss}
      onChooseMode={onChooseMode}
    />,
  );
  return { onApply, onKeep, onFinish, onDismiss, onChooseMode };
};

describe('SessionSummaryCard (§5.8)', () => {
  it('shows the "session ended" state and mode-chooser when nothing was answered', () => {
    const { onFinish, onChooseMode } = renderSummary(makePayload({ answered: 0, correct: 0, partial: 0, incorrect: 0 }));

    expect(screen.getByText('Session ended')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Practice' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
    expect(onFinish).not.toHaveBeenCalled();
    expect(onChooseMode).toHaveBeenCalledWith('practice');
  });

  it('renders answered / correct / first-try tiles when answers exist', () => {
    renderSummary(makePayload({ answered: 5, correct: 3, partial: 1, incorrect: 1 }));

    expect(screen.getByText('5')).toBeDefined();
    expect(screen.getByText('3')).toBeDefined();
    expect(screen.getByText('60%')).toBeDefined();
  });

  it('shows the recommended line and a grid of up to three options', async () => {
    const { onApply, onDismiss } = renderSummary(
      makePayload({
        options: [
          { id: 'next-set', kind: 'next_set', size: 5, estMinutes: 5, recommended: true },
          { id: 'quick', kind: 'quick_quiz', size: 5, estMinutes: 3, recommended: false },
          { id: 'bonus', kind: 'bonus', size: 3, estMinutes: 3, recommended: false },
          { id: 'finish', kind: 'finish', recommended: false },
        ],
      }),
    );

    expect(screen.getByTestId('summary-recommended')).toBeDefined();
    const rows = screen.getAllByTestId('card-action-grid');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every(row => row.querySelectorAll('button').length <= 3)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Next set' }));
    await Promise.resolve();
    expect(onApply).toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalled();
  });

  it('calls onFinish for the finish option and does not dismiss on failure', () => {
    const onApply = vi.fn(() => Promise.resolve(false));
    const { onFinish, onDismiss } = renderSummary(
      makePayload({
        options: [{ id: 'finish', kind: 'finish', recommended: true }],
      }),
      onApply,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Finish for today' }));
    expect(onFinish).toHaveBeenCalled();
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('renders today progress, next-set line, come-back and tomorrow when present', () => {
    renderSummary(
      makePayload({
        todayProgress: { answeredToday: 8, budget: 10 },
        setPlan: { size: 5, kind: 'core', estMinutes: 5, reasons: [] },
        comeBack: { at: '2026-12-12T15:30:00Z', count: 3 },
        tomorrow: { due: 2, newItems: 1 },
      }),
    );

    expect(screen.getByTestId('summary-today-progress')).toBeDefined();
    expect(screen.getByTestId('summary-set-plan')).toBeDefined();
    expect(screen.getByTestId('summary-come-back')).toBeDefined();
    expect(screen.getByTestId('summary-tomorrow')).toBeDefined();
  });

  it('falls back to primary / keep / choose when the server sends no options', () => {
    const { onApply, onKeep, onChooseMode, onDismiss } = renderSummary(
      makePayload({ recommendation: makeAction(), options: null }),
    );

    expect(screen.getByRole('button', { name: 'Keep practicing' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Choose another' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onApply).toHaveBeenCalledWith(makeAction());
    fireEvent.click(screen.getByRole('button', { name: 'Keep practicing' }));
    expect(onKeep).toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Choose another' }));
    fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
    expect(onChooseMode).toHaveBeenCalledWith('practice');
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });

  it('keeps finish reachable as an overflow action when it is not in the grid', () => {
    const { onFinish } = renderSummary(
      makePayload({
        options: [
          { id: 'a', kind: 'next_set', size: 5, estMinutes: 5, recommended: true },
          { id: 'b', kind: 'quick_quiz', size: 5, estMinutes: 3, recommended: false },
          { id: 'c', kind: 'bonus', size: 3, estMinutes: 3, recommended: false },
          { id: 'finish', kind: 'finish', recommended: false },
        ],
      }),
    );

    expect(screen.getByRole('button', { name: 'Finish for today' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Finish for today' }));
    expect(onFinish).toHaveBeenCalled();
  });
});
