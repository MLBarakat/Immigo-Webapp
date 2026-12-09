import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../../i18n';
import { DailyBriefCard } from '../DailyBriefCard';
import type { DailyBriefPayload } from '../../../utils/cards/cardTypes';
import type { RecommendationMessageAction } from '../../../context/conversationContextTypes';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(async () => {
  await i18n.changeLanguage('en-US');
});

const weeklyProgress = {
  answered: 42,
  correct: 33,
  incorrect: 6,
  partial: 3,
  accuracyPct: 79,
  missedItemIds: [],
};

const payload: DailyBriefPayload = {
  snapshotId: 'snap-1',
  engineMode: 'on',
  actions: [],
  degraded: false,
  weeklyProgress,
  seen: 61,
  poolSize: 128,
  dueCount: 9,
  focusToday: [
    {
      categoryId: 'rights',
      title: 'Rights and Responsibilities',
      poolSize: 14,
      seen: 6,
      statusCounts: { unseen: 8, lapsed: 0, mastered: 1, solid: 2, shaky: 3, learning: 0 },
      dueCount: 2,
    },
    {
      categoryId: 'geography',
      title: 'Geography',
      poolSize: 11,
      seen: 4,
      statusCounts: { unseen: 7, lapsed: 0, mastered: 1, solid: 0, shaky: 2, learning: 1 },
      dueCount: 0,
    },
    {
      categoryId: 'extra',
      title: 'Should not render',
      poolSize: 10,
      seen: 1,
      statusCounts: { unseen: 9, lapsed: 0, mastered: 0, solid: 0, shaky: 1, learning: 0 },
      dueCount: 0,
    },
  ],
};

const action = {
  kind: 'recommendation',
  actionId: 'start_mode:practice',
  actionType: 'start_mode',
  params: { mode: 'practice' },
  titleKey: 'recommendation.action.start_mode.practice.title',
  ctaKey: 'recommendation.action.start_mode.cta',
  reasons: [{ code: 'PROFILE_NEW_TO_CIVICS', params: {} }],
  snapshotId: 'snap-1',
  label: 'Start',
  variant: 'primary',
} as RecommendationMessageAction;

function renderBrief(overrides: Partial<Parameters<typeof DailyBriefCard>[0]> = {}) {
  const onApply = vi.fn(async () => true);
  return render(
    <DailyBriefCard
      payload={payload}
      accountDate="2026-12-08"
      onApply={onApply}
      onStartStandard={vi.fn().mockResolvedValue(true)}
      onDismiss={vi.fn()}
      {...overrides}
    />,
  );
}

function mockViewport(wide: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: wide,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
}

describe('DailyBriefCard (T1.14-T1.16)', () => {
  it('formats the date per locale and never shows raw ISO', async () => {
    for (const lng of ['en-US', 'es-ES', 'fr-FR', 'ar-SA']) {
      await i18n.changeLanguage(lng);
      renderBrief();
      const card = screen.getByTestId('daily-brief-card');
      const eyebrow = card.querySelector('p')?.textContent ?? '';
      expect(eyebrow).not.toContain('2026-12-08');
      expect(eyebrow.length).toBeGreaterThan(0);
      cleanup();
    }
  });

  it('ar-SA uses Latin digits', async () => {
    await i18n.changeLanguage('ar-SA');
    renderBrief();
    const eyebrow = screen.getByTestId('daily-brief-card').querySelector('p')?.textContent ?? '';
    expect(/[٠-٩]/.test(eyebrow)).toBe(false);
    expect(/\d/.test(eyebrow)).toBe(true);
  });

  it('shows answered, correct percentage and seen/pool from the payload', () => {
    renderBrief();
    const metrics = screen.getByTestId('brief-metrics');
    expect(metrics.textContent).toContain('42');
    expect(metrics.textContent).toContain('79%');
    expect(metrics.textContent).toContain('61 / 128');
  });

  it('shows "Not measured yet" for correct % when nothing was answered', () => {
    renderBrief({
      payload: {
        ...payload,
        weeklyProgress: { ...weeklyProgress, answered: 0, correct: 0 },
      },
    });
    expect(screen.getByTestId('brief-metrics').textContent).toContain('Not measured');
    expect(screen.getByTestId('brief-metrics').textContent).not.toContain('0%');
  });

  it('lists the due count and at most two focus areas', () => {
    renderBrief();
    const priorities = screen.getByTestId('brief-priorities');
    expect(priorities.textContent).toContain('9 reviews due today');
    expect(priorities.textContent).toContain('Rights and Responsibilities');
    expect(priorities.textContent).toContain('Geography');
    expect(priorities.textContent).not.toContain('Should not render');
  });

  it('collapses priorities behind Details on mobile with conversation history', () => {
    mockViewport(false);
    renderBrief({ conversationLength: 3 });
    const details = screen.getByText('Details').closest('details')!;
    // Priorities live inside the closed disclosure, not in the visible flow.
    expect(details.open).toBe(false);
    expect(details.contains(screen.getByTestId('brief-priorities'))).toBe(true);
  });

  it('shows priorities inline on desktop', () => {
    mockViewport(true);
    renderBrief({ conversationLength: 3 });
    expect(screen.queryByText('Details')).toBeNull();
    expect(screen.getByTestId('brief-priorities')).toBeTruthy();
  });

  it('keeps the apply guard and calls the primary action', () => {
    const onApply = vi.fn(async () => true);
    renderBrief({ payload: { ...payload, actions: [action] }, onApply });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(onApply).toHaveBeenCalledWith(action);
  });

  it('renders a neutral start when the engine is off, with no invented action', () => {
    renderBrief({ payload: { ...payload, engineMode: 'off', actions: [] } });
    expect(screen.getByRole('button', { name: 'Start an Interview Simulation' })).toBeTruthy();
    expect(screen.queryByText('Why this recommendation?')).toBeNull();
  });
});
