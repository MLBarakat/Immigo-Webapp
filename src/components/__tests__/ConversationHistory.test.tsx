import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConversationHistory } from '../ConversationHistory';
import { Message } from '../../context/conversationContextTypes';

afterEach(cleanup);

const displayUser = { name: 'Alex Morgan', initials: 'AM' };

function message(id: string, timestamp: string): Message {
  return { id, role: 'assistant', content: `Message ${id}`, timestamp };
}

describe('ConversationHistory', () => {
  it('separates messages by their local calendar day', () => {
    render(
      <ConversationHistory
        messages={[
          message('first', '2025-01-01T12:00:00.000Z'),
          message('same-day', '2025-01-01T18:00:00.000Z'),
          message('next-day', '2025-01-02T12:00:00.000Z'),
        ]}
        displayUser={displayUser}
        interimTranscript=""
      />
    );

    expect(screen.getAllByRole('separator')).toHaveLength(2);
    expect(screen.getByText('Wednesday, January 1, 2025')).toBeTruthy();
    expect(screen.getByText('Thursday, January 2, 2025')).toBeTruthy();
  });

  it('renders assistant answers as organized rich text', () => {
    render(
      <ConversationHistory
        messages={[{
          ...message('rich', '2025-01-01T12:00:00.000Z'),
          content: '## Study plan\n\n**Focus** on three ideas.\n\n1. Rights\n2. Duties\n\n- Review daily.',
        }]}
        displayUser={displayUser}
        interimTranscript=""
      />
    );

    expect(screen.getByRole('heading', { name: 'Study plan', level: 2 })).toBeTruthy();
    expect(screen.getByText('Focus').tagName).toBe('STRONG');
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Rights',
      'Duties',
      'Review daily.',
    ]);
    expect(screen.queryByText(/## Study plan/)).toBeNull();
  });

  it('does not interpret user-authored text as formatting', () => {
    render(
      <ConversationHistory
        messages={[{
          ...message('literal', '2025-01-01T12:00:00.000Z'),
          role: 'user',
          content: '**I typed this literally**',
        }]}
        displayUser={displayUser}
        interimTranscript=""
      />
    );

    expect(screen.getByText('**I typed this literally**')).toBeTruthy();
  });

  it('renders in-chat actions and reports the chosen one', () => {
    const onMessageAction = vi.fn();
    render(
      <ConversationHistory
        messages={[{
          ...message('welcome', '2025-01-01T12:00:00.000Z'),
          content: 'You have an unfinished exam.',
          actions: [
            { kind: 'exam', examAction: 'resume', label: 'Continue exam', variant: 'primary' },
            { kind: 'exam', examAction: 'new', label: 'Start a new exam', variant: 'secondary' },
          ],
        }]}
        displayUser={displayUser}
        interimTranscript=""
        onMessageAction={onMessageAction}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Continue exam' }));
    expect(onMessageAction).toHaveBeenCalledWith(
      'welcome',
      expect.objectContaining({ kind: 'exam', examAction: 'resume' })
    );
  });

  it('renders the persisted Interview Report marker as a compact open row', () => {
    const onOpenExamReview = vi.fn();
    const examId = '11111111-2222-3333-4444-555555555555';
    render(
      <ConversationHistory
        messages={[{
          ...message('report', '2025-01-01T12:00:00.000Z'),
          content: `[[MOCK_EXAM_REVIEW:${examId}]]`,
        }]}
        displayUser={displayUser}
        interimTranscript=""
        onOpenExamReview={onOpenExamReview}
      />
    );

    expect(screen.getByTestId('mock-exam-review-card').className).toContain('items-center');
    expect(screen.getByText('Your Interview Report is ready')).toBeTruthy();
    expect(screen.getByText('See your score, review each answer, and choose one next step.').className).toContain('sr-only');
    fireEvent.click(screen.getByRole('button', { name: 'Review this exam' }));
    expect(onOpenExamReview).toHaveBeenCalledWith(examId);
  });

  it('keeps the persisted Interview Report marker openable while the activity locks transcript actions', () => {
    const onOpenExamReview = vi.fn();
    const examId = '11111111-2222-3333-4444-555555555555';
    render(
      <ConversationHistory
        messages={[{
          ...message('report', '2025-01-01T12:00:00.000Z'),
          content: `[[MOCK_EXAM_REVIEW:${examId}]]`,
        }]}
        displayUser={displayUser}
        interimTranscript=""
        onOpenExamReview={onOpenExamReview}
        actionsDisabled
      />
    );

    // Reloads and ended activities leave the composer locked, but the marker
    // row is the documented manual reopen path for the saved report.
    const open = screen.getByRole('button', { name: 'Review this exam' }) as HTMLButtonElement;
    expect(open.disabled).toBe(false);
    fireEvent.click(open);
    expect(onOpenExamReview).toHaveBeenCalledWith(examId);
  });

  it('puts the report link on the last feedback bubble and keeps it openable after the activity ends', () => {
    const onOpenExamReview = vi.fn();
    const examId = '11111111-2222-3333-4444-555555555555';
    render(
      <ConversationHistory
        messages={[{
          ...message('feedback', '2025-01-01T12:00:00.000Z'),
          actions: [{ kind: 'examReview', examId, label: 'Review this exam', variant: 'secondary' }],
        }]}
        displayUser={displayUser}
        interimTranscript=""
        onOpenExamReview={onOpenExamReview}
        actionsDisabled
      />
    );

    expect(screen.queryByTestId('mock-exam-review-card')).toBeNull();
    expect(screen.getByText('Message feedback')).toBeTruthy();
    const link = screen.getByRole('button', { name: 'Review this exam' }) as HTMLButtonElement;
    expect(link.disabled).toBe(false);
    fireEvent.click(link);
    expect(onOpenExamReview).toHaveBeenCalledWith(examId);
  });

  it('renders the Ready gate as Speak and Type with their accessible names', () => {
    const onMessageAction = vi.fn();
    const speak = {
      kind: 'ready' as const,
      input: 'voice' as const,
      label: 'Speak',
      ariaLabel: 'Answer by speaking',
      variant: 'primary' as const,
    };
    const type = {
      kind: 'ready' as const,
      input: 'text' as const,
      label: 'Type',
      ariaLabel: 'Answer by typing',
      variant: 'primary' as const,
    };
    render(
      <ConversationHistory
        messages={[{ ...message('gate', '2025-01-01T12:00:00.000Z'), actions: [speak, type] }]}
        displayUser={displayUser}
        interimTranscript=""
        onMessageAction={onMessageAction}
      />
    );

    const speakButton = screen.getByRole('button', { name: 'Answer by speaking' });
    const typeButton = screen.getByRole('button', { name: 'Answer by typing' });
    expect(speakButton.textContent).toContain('Speak');
    expect(typeButton.textContent).toContain('Type');
    expect(screen.queryByRole('button', { name: 'Ready' })).toBeNull();
    fireEvent.click(speakButton);
    fireEvent.click(typeButton);
    expect(onMessageAction).toHaveBeenNthCalledWith(1, 'gate', speak);
    expect(onMessageAction).toHaveBeenNthCalledWith(2, 'gate', type);
  });

  it('lays Speak and Type on one row with equal-width buttons at every width', () => {
    const base = { kind: 'ready' as const, variant: 'primary' as const };
    render(
      <ConversationHistory
        messages={[{
          ...message('gate', '2025-01-01T12:00:00.000Z'),
          actions: [
            { ...base, input: 'voice' as const, label: 'Speak', ariaLabel: 'Answer by speaking' },
            { ...base, input: 'text' as const, label: 'Type', ariaLabel: 'Answer by typing' },
          ],
        }]}
        displayUser={displayUser}
        interimTranscript=""
        onMessageAction={vi.fn()}
      />
    );

    const row = screen.getByTestId('message-actions');
    expect(row.className).toContain('flex-row');
    expect(row.className).not.toContain('flex-col');
    const buttons = [
      screen.getByRole('button', { name: 'Answer by speaking' }),
      screen.getByRole('button', { name: 'Answer by typing' }),
    ];
    for (const button of buttons) {
      expect(button.className).toContain('w-full');
      expect(button.parentElement?.className).toContain('flex-1');
    }
  });

  it('PLAN-REC-01 PR-Ia lets the learner dismiss a recommended action', () => {
    const onDismissMessageAction = vi.fn();
    const action = {
      kind: 'recommendation' as const,
      actionId: 'start_mode:practice',
      actionType: 'start_mode',
      params: { mode: 'practice' },
      snapshotId: 'snapshot-1',
      label: 'Start Practice',
      variant: 'primary' as const,
    };
    render(
      <ConversationHistory
        messages={[{
          ...message('recommendation', '2025-01-01T12:00:00.000Z'),
          actions: [action],
        }]}
        displayUser={displayUser}
        interimTranscript=""
        onDismissMessageAction={onDismissMessageAction}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss Start Practice' }));
    expect(onDismissMessageAction).toHaveBeenCalledWith('recommendation', action);
  });

  it('renders assistant feedback without verdict badges', () => {
    render(
      <ConversationHistory
        messages={[
          {
            ...message('correct-turn', '2025-01-01T12:00:00.000Z'),
            content: 'Correct. The Constitution is the supreme law.',
            verdict: 'correct',
          },
          {
            ...message('incorrect-turn', '2025-01-01T12:01:00.000Z'),
            content: 'Incorrect. One correct answer is Freedom of speech.',
            verdict: 'incorrect',
          },
          {
            ...message('partial-turn', '2025-01-01T12:02:00.000Z'),
            content: "You're partly there.",
            verdict: 'partial',
          },
          {
            id: 'user-turn',
            role: 'user',
            content: 'It is the supreme law of the land.',
            timestamp: '2025-01-01T12:03:00.000Z',
            verdict: 'correct',
          },
          message('plain-assistant', '2025-01-01T12:04:00.000Z'),
        ]}
        displayUser={displayUser}
        interimTranscript=""
      />
    );

    // No verdict badges should be rendered for any message
    expect(screen.queryAllByTestId('message-verdict-badge')).toHaveLength(0);
    // All assistant feedback text is shown as-is
    expect(screen.getByText('Correct. The Constitution is the supreme law.')).toBeTruthy();
    expect(screen.getByText('Incorrect. One correct answer is Freedom of speech.')).toBeTruthy();
    expect(screen.getByText("You're partly there.")).toBeTruthy();
  });

  it('renders the ephemeral activity card full width with a progress bar', () => {
    render(
      <ConversationHistory
        messages={[{
          ...message('progress-card-1', '2025-01-01T12:00:00.000Z'),
          content: "Today's activity: 10 of 10 correct (100%).",
          presentation: 'progress',
          progress: { answered: 10, correct: 10, accuracyPct: 100 },
        }]}
        displayUser={displayUser}
        interimTranscript=""
      />
    );

    const card = screen.getByTestId('progress-card');
    expect(card.className).toContain('w-full');
    expect(screen.getByText("Today's activity: 10 of 10 correct (100%).")).toBeTruthy();
    const bar = screen.getByRole('progressbar', { name: 'Answer Accuracy' });
    expect(bar.getAttribute('aria-valuenow')).toBe('100');
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe('100');
  });

  it('does not render the officer avatar or message actions for an activity card', () => {
    render(
      <ConversationHistory
        messages={[{
          ...message('progress-card-1', '2025-01-01T12:00:00.000Z'),
          content: "Today's activity: 10 of 10 correct (100%).",
          presentation: 'progress',
          progress: { answered: 10, correct: 10, accuracyPct: 100 },
        }]}
        displayUser={displayUser}
        interimTranscript=""
      />
    );

    expect(screen.queryByAltText('USCIS Officer')).toBeNull();
    expect(screen.queryByTestId('message-actions')).toBeNull();
  });

  it('renders messages in deterministic order by timestamp then id as tiebreaker', () => {
    // Two messages share the same timestamp; id must break the tie deterministically.
    render(
      <ConversationHistory
        messages={[
          message('zzz-late-id', '2025-01-01T12:00:00.000Z'),
          message('aaa-early-id', '2025-01-01T12:00:00.000Z'),
          message('middle-id', '2025-01-01T12:01:00.000Z'),
        ]}
        displayUser={displayUser}
        interimTranscript=""
      />
    );

    const bubbles = screen.getAllByText(/^Message /);
    expect(bubbles.map(b => b.textContent)).toEqual([
      'Message aaa-early-id',
      'Message zzz-late-id',
      'Message middle-id',
    ]);
  });

  it('scrolls to the latest message when a new message is appended', () => {
    const { rerender } = render(
      <ConversationHistory messages={[message('first', '2025-01-01T12:00:00.000Z')]} displayUser={displayUser} interimTranscript="" />
    );
    const log = screen.getByRole('log');
    expect(log.className).toContain('overflow-y-auto');
    expect(log.className).toContain('touch-pan-y');
    expect(log.className).toContain('pt-14');
    Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 500 });
    log.scrollTop = 0;

    rerender(
      <ConversationHistory
        messages={[
          message('first', '2025-01-01T12:00:00.000Z'),
          message('latest', '2025-01-01T12:01:00.000Z'),
        ]}
        displayUser={displayUser}
        interimTranscript=""
      />
    );

    expect(log.scrollTop).toBe(500);
  });

  it('notifies the parent when the user scrolls the conversation', () => {
    const onUserScroll = vi.fn();
    render(
      <ConversationHistory
        messages={[message('first', '2025-01-01T12:00:00.000Z')]}
        displayUser={displayUser}
        interimTranscript=""
        onUserScroll={onUserScroll}
      />
    );

    const log = screen.getByRole('log');
    fireEvent.wheel(log);
    fireEvent.touchMove(log);

    expect(onUserScroll).toHaveBeenCalledTimes(2);
  });

  it('does not jump to the bottom when older messages are prepended', () => {
    const { rerender } = render(
      <ConversationHistory messages={[message('latest', '2025-01-01T12:01:00.000Z')]} displayUser={displayUser} interimTranscript="" />
    );
    const log = screen.getByRole('log');
    Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 500 });

    // jsdom has no layout, so the real scrollHeight at mount was 0 — the
    // anchor baseline in previousHeightRef only records AFTER the mock above
    // is installed. Rerender with equal content (fresh objects, same ids) to
    // re-run the layout effect: neither scroll branch fires, but the effect
    // re-records the mocked height as the baseline.
    rerender(
      <ConversationHistory messages={[message('latest', '2025-01-01T12:01:00.000Z')]} displayUser={displayUser} interimTranscript="" />
    );
    log.scrollTop = 120;

    rerender(
      <ConversationHistory
        messages={[
          message('older', '2025-01-01T12:00:00.000Z'),
          message('latest', '2025-01-01T12:01:00.000Z'),
        ]}
        displayUser={displayUser}
        interimTranscript=""
      />
    );

    // With the baseline matching the mocked height, the prepend anchor shift
    // is 500 - 500 = 0: the viewport must not move at all.
    expect(log.scrollTop).toBe(120);
  });

  it('shifts the scroll position by the height of prepended content', () => {
    const { rerender } = render(
      <ConversationHistory messages={[message('latest', '2025-01-01T12:01:00.000Z')]} displayUser={displayUser} interimTranscript="" />
    );
    const log = screen.getByRole('log');
    Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 500 });
    // Re-record the anchor baseline now that the height is mocked (see above).
    rerender(
      <ConversationHistory messages={[message('latest', '2025-01-01T12:01:00.000Z')]} displayUser={displayUser} interimTranscript="" />
    );
    log.scrollTop = 120;

    // Prepending content grows the list by 200px.
    Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 700 });
    rerender(
      <ConversationHistory
        messages={[
          message('older', '2025-01-01T12:00:00.000Z'),
          message('latest', '2025-01-01T12:01:00.000Z'),
        ]}
        displayUser={displayUser}
        interimTranscript=""
      />
    );

    // The anchor must compensate by exactly the inserted height so the user
    // stays on the same message: 120 + (700 - 500) = 320.
    expect(log.scrollTop).toBe(320);
  });

  it('shows a jump-to-latest button when scrolled away from the bottom', () => {
    render(
      <ConversationHistory messages={[message('latest', '2025-01-01T12:01:00.000Z')]} displayUser={displayUser} interimTranscript="" />
    );

    const log = screen.getByRole('log');
    Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 600 });
    Object.defineProperty(log, 'clientHeight', { configurable: true, value: 400 });
    Object.defineProperty(log, 'scrollTop', { configurable: true, get: () => 50, set: vi.fn() });
    log.scrollTo = vi.fn();

    // Fire the scroll handler explicitly since jsdom does not fire scroll events
    // for programmatic scrollTop assignments.
    fireEvent.scroll(log);

    const button = screen.getByTestId('jump-to-latest');
    expect(button).toBeTruthy();
    expect(button?.getAttribute('aria-label')).toBe('Jump to latest message');
  });

  it('hides the button when scrolled to the bottom threshold', () => {
    render(
      <ConversationHistory messages={[message('latest', '2025-01-01T12:01:00.000Z')]} displayUser={displayUser} interimTranscript="" />
    );

    const log = screen.getByRole('log');
    Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 600 });
    Object.defineProperty(log, 'clientHeight', { configurable: true, value: 595 });
    Object.defineProperty(log, 'scrollTop', { configurable: true, get: () => 0, set: vi.fn() });

    // Re-fire scroll so the new distances are evaluated.
    fireEvent.scroll(log);

    expect(screen.queryByTestId('jump-to-latest')).toBeFalsy();
  });

  it('scrolls to latest when the jump-to-latest button is clicked', () => {
    render(
      <ConversationHistory messages={[message('latest', '2025-01-01T12:01:00.000Z')]} displayUser={displayUser} interimTranscript="" />
    );

    const log = screen.getByRole('log');
    Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 600 });
    Object.defineProperty(log, 'clientHeight', { configurable: true, value: 400 });
    Object.defineProperty(log, 'scrollTop', { configurable: true, get: () => 50, set: vi.fn() });
    log.scrollTo = vi.fn();

    // Trigger scroll so the button becomes visible.
    fireEvent.scroll(log);

    const button = screen.getByTestId('jump-to-latest');
    fireEvent.click(button);

    expect(log.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 600, behavior: 'smooth' }));
  });

  it('reserves scroll padding below the floating status island for focused messages', () => {
    render(
      <ConversationHistory
        messages={[message('first', '2025-01-01T12:00:00.000Z')]}
        displayUser={displayUser}
        interimTranscript=""
      />
    );

    const log = screen.getByRole('log');
    expect(log.className).toContain('scroll-pt-20');
  });
});
