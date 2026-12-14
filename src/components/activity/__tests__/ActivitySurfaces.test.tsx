import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActivityExitDialog } from '../ActivityExitDialog';
import { EndedComposer, type EndedComposerSituation } from '../EndedComposer';
import { InterviewPausedNotice } from '../InterviewPausedNotice';
import { ActivityInProgressBanner } from '../../cards/ActivityInProgressBanner';

afterEach(cleanup);

describe('ActivityExitDialog', () => {
  const baseProps = {
    title: 'Exit Interview?',
    body: 'Your answers are saved.',
    confirmLabel: 'Exit',
    cancelLabel: 'Keep going',
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
  };

  it('is a labelled modal with equal confirm and cancel buttons', () => {
    render(<ActivityExitDialog {...baseProps} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBe('activity-exit-title');
    expect(dialog.getAttribute('aria-describedby')).toBe('activity-exit-body');
    expect(screen.getByRole('heading', { name: 'Exit Interview?' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Exit' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Keep going' })).toBeDefined();
  });

  it('confirms once and keeps the dialog open while busy', () => {
    const onConfirm = vi.fn();
    const { rerender } = render(<ActivityExitDialog {...baseProps} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole('button', { name: 'Exit' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    rerender(<ActivityExitDialog {...baseProps} onConfirm={onConfirm} busy />);
    const exit = screen.getByRole('button', { name: 'Exit' }) as HTMLButtonElement;
    const cancel = screen.getByRole('button', { name: 'Keep going' }) as HTMLButtonElement;
    expect(exit.disabled).toBe(true);
    expect(cancel.disabled).toBe(true);
    fireEvent.click(exit);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('treats Escape and the backdrop as keep going', () => {
    const onCancel = vi.fn();
    render(<ActivityExitDialog {...baseProps} onCancel={onCancel} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.mouseDown(screen.getByRole('dialog').parentElement as HTMLElement);
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('does not cancel with Escape or the backdrop while busy', () => {
    const onCancel = vi.fn();
    render(<ActivityExitDialog {...baseProps} onCancel={onCancel} busy />);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement as HTMLElement);
    expect(onCancel).not.toHaveBeenCalled();
  });
});

describe('EndedComposer', () => {
  const situations: EndedComposerSituation[] = [
    'interviewPaused',
    'interviewEnded',
    'interviewCompleted',
    'practiceEnded',
    'studyEnded',
    'chooseStart',
  ];

  it('renders one locked line for every ended situation and no controls', () => {
    const lines = new Set<string>();
    for (const situation of situations) {
      cleanup();
      render(<EndedComposer situation={situation} />);
      const locked = screen.getByTestId('ended-composer');
      expect(locked.getAttribute('data-situation')).toBe(situation);
      const text = locked.textContent ?? '';
      expect(text.trim().length).toBeGreaterThan(0);
      lines.add(text);
      expect(screen.queryAllByRole('button')).toHaveLength(0);
      expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    }
    expect(lines.size).toBe(situations.length);
  });
});

describe('InterviewPausedNotice', () => {
  it('names the paused attempt and offers resume and dismiss', () => {
    const onResume = vi.fn();
    const onDismiss = vi.fn();
    render(<InterviewPausedNotice answered={3} onResume={onResume} onDismiss={onDismiss} />);
    expect(screen.getByRole('status').textContent).toContain('3');
    fireEvent.click(screen.getByRole('button', { name: /resume/i }));
    fireEvent.click(screen.getByRole('button', { name: /dismiss|close|×/i }));
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('uses the generic line when the answer count is unknown', () => {
    render(<InterviewPausedNotice answered={null} onResume={vi.fn()} onDismiss={vi.fn()} />);
    const text = screen.getByRole('status').textContent ?? '';
    expect(text.trim().length).toBeGreaterThan(0);
    expect(text).not.toContain('null');
  });
});

describe('ActivityInProgressBanner', () => {
  const payload = {
    activityId: 'act-1',
    mode: 'practice' as const,
    focusCategoryIds: [],
    answered: 4,
    lastActivityAt: new Date().toISOString(),
  };

  it('shows the mode, answered count and relative time', () => {
    render(<ActivityInProgressBanner payload={payload} onContinue={vi.fn()} onEnd={vi.fn()} />);
    const card = screen.getByTestId('activity-in-progress-card');
    expect(card.textContent).toContain('Practice');
    expect(card.textContent).toContain('4');
    expect(card.textContent).toContain('just now');
  });

  it('continues or ends the activity and has no dismiss control', () => {
    const onContinue = vi.fn();
    const onEnd = vi.fn();
    render(<ActivityInProgressBanner payload={payload} onContinue={onContinue} onEnd={onEnd} />);
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    fireEvent.click(screen.getByRole('button', { name: /end/i }));
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /not now|dismiss|close/i })).toBeNull();
  });

  it('shows the minutes-ago bucket for an older activity', () => {
    const older = { ...payload, lastActivityAt: new Date(Date.now() - 25 * 60_000).toISOString() };
    render(<ActivityInProgressBanner payload={older} onContinue={vi.fn()} onEnd={vi.fn()} />);
    expect(screen.getByTestId('activity-in-progress-card').textContent).toContain('25');
  });
});
