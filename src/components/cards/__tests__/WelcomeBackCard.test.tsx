import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WelcomeBackPayload } from '../../../utils/cards/cardTypes';
import type { RecommendationMessageAction } from '../../../context/conversationContextTypes';
import { WelcomeBackCard } from '../WelcomeBackCard';

afterEach(() => cleanup());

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

const basePayload: WelcomeBackPayload = {
  weeklyAnswered: 8,
  weeklyTarget: 10,
  today: { kind: 'interview', passed: true, correct: 6, asked: 8 },
  savedNextStep: null,
  recommendation: makeAction(),
  dueCount: 3,
  strongDelta: 2,
};

const makePayload = (overrides: Partial<WelcomeBackPayload> = {}): WelcomeBackPayload =>
  ({ ...basePayload, ...overrides } as WelcomeBackPayload);

const renderWelcomeBack = (payload: WelcomeBackPayload, onApply = vi.fn(() => Promise.resolve(true))) => {
  const onChooseMode = vi.fn();
  const onOpenTodayReport = vi.fn();
  const onDismiss = vi.fn();
  render(
    <WelcomeBackCard
      payload={payload}
      accountDate="2026-12-12"
      onApply={onApply}
      onChooseMode={onChooseMode}
      onOpenTodayReport={onOpenTodayReport}
      onDismiss={onDismiss}
    />,
  );
  return { onApply, onChooseMode, onOpenTodayReport, onDismiss };
};

describe('WelcomeBackCard (§5.8 come-back)', () => {
  it('renders the weekly goal ring and today interview result', () => {
    renderWelcomeBack(makePayload());

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeDefined();
    expect(screen.getByRole('img', { name: '8 / 10' })).toBeDefined();
    expect(screen.getByText(/Passed/)).toBeDefined();
  });

  it('renders the come-back line when the server provides one', () => {
    renderWelcomeBack(
      makePayload({ comeBack: { at: '2026-12-12T15:30:00Z', count: 3 } }),
    );

    expect(screen.getByTestId('welcome-come-back')).toBeDefined();
    expect(screen.getByText(/questions ready again around/)).toBeDefined();
  });

  it('does not render the come-back line when absent', () => {
    renderWelcomeBack(makePayload({ comeBack: null }));
    expect(screen.queryByTestId('welcome-come-back')).toBeNull();
  });

  it('applies the primary action and dismisses on success', async () => {
    const { onApply, onDismiss } = renderWelcomeBack(makePayload());

    fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await Promise.resolve();
    expect(onApply).toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalled();
  });

  it('does not dismiss when the apply fails', async () => {
    const { onApply, onDismiss } = renderWelcomeBack(
      makePayload(),
      vi.fn(() => Promise.resolve(false)),
    );

    fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await Promise.resolve();
    expect(onApply).toHaveBeenCalled();
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('opens the today report and dismisses via Not now', () => {
    const { onOpenTodayReport, onDismiss } = renderWelcomeBack(makePayload());

    fireEvent.click(screen.getByRole('button', { name: /Open today/ }));
    expect(onOpenTodayReport).toHaveBeenCalled();

    const dismiss = within(screen.getByTestId('card-action-grid'))
      .getByRole('button', { name: 'Not now' });
    fireEvent.click(dismiss);
    expect(onDismiss).toHaveBeenCalled();
  });

  it('dismisses after choosing another mode', () => {
    const { onChooseMode, onDismiss } = renderWelcomeBack(makePayload());

    fireEvent.click(screen.getByRole('button', { name: 'Choose another' }));
    fireEvent.click(screen.getByRole('button', { name: 'Study' }));
    expect(onChooseMode).toHaveBeenCalledWith('study');
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
