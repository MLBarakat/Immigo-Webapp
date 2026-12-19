import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResumeInterviewCard } from '../ResumeInterviewCard';
import { InterviewNotStartedCard } from '../InterviewNotStartedCard';
import type { InterviewNotStartedPayload, ResumeErrorPayload, ResumePayload } from '../../../utils/cards/cardTypes';

afterEach(cleanup);

function resumePayload(overrides: Partial<ResumePayload> = {}): ResumePayload {
  return {
    exam: {
      id: 'exam-1',
      test_version: '2020',
      current_index: 3,
      question_ids: ['a', 'b', 'c', 'd'],
      correct_count: 2,
      incorrect_count: 1,
      include_english_simulation: false,
      english_stage: 'none',
      updated_at: '2026-12-14T09:00:00.000Z',
    },
    answered: 3,
    remaining: 7,
    testVersion: '2020',
    correct: 2,
    neededToPass: 4,
    remainingMax: 7,
    failRemaining: 3,
    maxQuestions: 10,
    verdictSequence: ['correct', 'incorrect', 'correct'],
    pausedAt: '2026-12-14T09:00:00.000Z',
    ...overrides,
  };
}

function notStartedPayload(overrides: Partial<InterviewNotStartedPayload> = {}): InterviewNotStartedPayload {
  return {
    simulationsThisWeek: 2,
    passedThisWeek: 1,
    weeklyAnswered: 12,
    weeklyTarget: 30,
    primary: null,
    ...overrides,
  };
}

describe('ResumeInterviewCard (§3.5)', () => {
  it('shows the server figures, resumes once and dismisses the card', async () => {
    const onResume = vi.fn(async () => true);
    const onDismiss = vi.fn();
    render(
      <ResumeInterviewCard
        payload={resumePayload()}
        onResume={onResume}
        onStartNew={vi.fn(async () => true)}
        onRetry={vi.fn()}
        onDismiss={onDismiss}
      />,
    );
    const card = screen.getByTestId('resume-interview-card');
    expect(card.textContent).toContain('3');
    expect(card.textContent).toContain('2');
    fireEvent.click(screen.getByRole('button', { name: /^resume/i }));
    await waitFor(() => expect(onResume).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));
  });

  it('dismisses after a warm-up starts', async () => {
    const action = {
      kind: 'recommendation' as const,
      actionId: 'review_due',
      actionType: 'review_due',
      params: {},
      titleKey: 'workspace.cards.dailyTitle',
      snapshotId: null,
      label: 'Warm-up',
    };
    const onWarmUp = vi.fn(async () => true);
    const onDismiss = vi.fn();
    render(
      <ResumeInterviewCard
        payload={resumePayload({ warmUp: { action, dueCount: 6 } })}
        onResume={vi.fn(async () => true)}
        onStartNew={vi.fn(async () => true)}
        onRetry={vi.fn()}
        onDismiss={onDismiss}
        onWarmUp={onWarmUp}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /warm-up|warm up/i }));
    await waitFor(() => expect(onWarmUp).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));
  });

  it('asks before starting a new interview and can cancel', async () => {
    const onStartNew = vi.fn(async () => true);
    render(
      <ResumeInterviewCard
        payload={resumePayload()}
        onResume={vi.fn(async () => true)}
        onStartNew={onStartNew}
        onRetry={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /start new/i }));
    expect(onStartNew).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('button', { name: /^cancel$/i })).toBeNull();
    expect(onStartNew).not.toHaveBeenCalled();
  });

  it('shows a lookup error with retry only', () => {
    const onRetry = vi.fn();
    const payload: ResumeErrorPayload = { kind: 'error' };
    render(
      <ResumeInterviewCard
        payload={payload}
        onResume={vi.fn(async () => true)}
        onStartNew={vi.fn(async () => true)}
        onRetry={onRetry}
        onDismiss={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /^resume/i })).toBeNull();
  });

  it('offers the warm-up row only when reviews are due', () => {
    const warmUpAction = {
      kind: 'recommendation' as const,
      actionId: 'review_due',
      actionType: 'review_due',
      params: {},
      titleKey: 'workspace.cards.dailyTitle',
      snapshotId: null,
      label: 'Warm-up',
    };
    const { rerender } = render(
      <ResumeInterviewCard
        payload={resumePayload({ warmUp: { action: warmUpAction, dueCount: 0 } })}
        onResume={vi.fn(async () => true)}
        onStartNew={vi.fn(async () => true)}
        onRetry={vi.fn()}
        onDismiss={vi.fn()}
        onWarmUp={vi.fn(async () => true)}
      />,
    );
    expect(screen.queryByRole('button', { name: /warm-up|warm up/i })).toBeNull();
    rerender(
      <ResumeInterviewCard
        payload={resumePayload({ warmUp: { action: warmUpAction, dueCount: 6 } })}
        onResume={vi.fn(async () => true)}
        onStartNew={vi.fn(async () => true)}
        onRetry={vi.fn()}
        onDismiss={vi.fn()}
        onWarmUp={vi.fn(async () => true)}
      />,
    );
    expect(screen.getByRole('button', { name: /warm-up|warm up/i })).toBeDefined();
  });

  it('shows an inline error when resume fails and keeps the card usable', async () => {
    render(
      <ResumeInterviewCard
        payload={resumePayload()}
        onResume={vi.fn(async () => false)}
        onStartNew={vi.fn(async () => true)}
        onRetry={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^resume/i }));
    expect(await screen.findByRole('alert')).toBeDefined();
  });
});

describe('InterviewNotStartedCard (§3.6)', () => {
  it('renders the three server tiles', () => {
    render(
      <InterviewNotStartedCard
        payload={notStartedPayload()}
        onApply={vi.fn(async () => true)}
        onStartInterview={vi.fn()}
        onChooseMode={vi.fn()}
        onFinishForNow={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    const card = screen.getByTestId('interview-not-started-card');
    expect(card.textContent).toContain('2');
    expect(card.textContent).toContain('12 / 30');
  });

  it('says "not measured" instead of a zero when a figure is missing', () => {
    render(
      <InterviewNotStartedCard
        payload={notStartedPayload({
          simulationsThisWeek: null,
          passedThisWeek: null,
          weeklyAnswered: null,
          weeklyTarget: null,
        })}
        onApply={vi.fn(async () => true)}
        onStartInterview={vi.fn()}
        onChooseMode={vi.fn()}
        onFinishForNow={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    expect(screen.getAllByText(/not measured yet/i).length).toBeGreaterThan(0);
    const card = screen.getByTestId('interview-not-started-card');
    expect(card.textContent).not.toContain('0 / 0');
  });

  it('starts the interview, lists the three modes and finishes for now', async () => {
    const onStartInterview = vi.fn(async () => true);
    const onChooseMode = vi.fn();
    const onFinishForNow = vi.fn();
    const onDismiss = vi.fn();
    render(
      <InterviewNotStartedCard
        payload={notStartedPayload()}
        onApply={vi.fn(async () => true)}
        onStartInterview={onStartInterview}
        onChooseMode={onChooseMode}
        onFinishForNow={onFinishForNow}
        onDismiss={onDismiss}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /start interview/i }));
    await waitFor(() => expect(onStartInterview).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: /choose another/i }));
    fireEvent.click(screen.getByRole('button', { name: /practice/i }));
    expect(onChooseMode).toHaveBeenCalledWith('practice');
    expect(onDismiss).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: /finish for now/i }));
    expect(onFinishForNow).toHaveBeenCalledTimes(1);
  });

  it('applies the primary action once and reports failure inline', async () => {
    const onApply = vi.fn(async () => false);
    render(
      <InterviewNotStartedCard
        payload={notStartedPayload({
          primary: {
            kind: 'recommendation',
            actionId: 'primary',
            actionType: 'start_mode',
            params: { mode: 'practice' },
            titleKey: 'workspace.cards.dailyTitle',
            snapshotId: null,
            label: 'Continue',
          },
        })}
        onApply={onApply}
        onStartInterview={vi.fn()}
        onChooseMode={vi.fn()}
        onFinishForNow={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('alert')).toBeDefined();
  });

  it('dismisses after the primary action succeeds', async () => {
    const onDismiss = vi.fn();
    render(
      <InterviewNotStartedCard
        payload={notStartedPayload({
          primary: {
            kind: 'recommendation',
            actionId: 'primary',
            actionType: 'start_mode',
            params: { mode: 'practice' },
            titleKey: 'workspace.cards.dailyTitle',
            snapshotId: null,
            label: 'Continue',
          },
        })}
        onApply={vi.fn(async () => true)}
        onStartInterview={vi.fn()}
        onChooseMode={vi.fn()}
        onFinishForNow={vi.fn()}
        onDismiss={onDismiss}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));
  });
});
