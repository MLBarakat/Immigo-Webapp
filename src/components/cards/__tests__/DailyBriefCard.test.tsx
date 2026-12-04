import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../../i18n';
import { DailyBriefCard } from '../DailyBriefCard';
import type { DailyBriefPayload } from '../../../utils/cards/cardTypes';
afterEach(() => {
  cleanup();
});

beforeEach(async () => {
  await i18n.changeLanguage('en-US');
});

const payload: DailyBriefPayload = {
  snapshotId: 'snap-1',
  engineMode: 'on',
  actions: [],
  degraded: false,
};

function renderBrief(accountDate: string) {
  return render(
    <DailyBriefCard
      payload={payload}
      accountDate={accountDate}
      onApply={vi.fn().mockResolvedValue(true)}
      onStartStandard={vi.fn().mockResolvedValue(true)}
      onDismiss={vi.fn()}
    />,
  );
}

describe('DailyBriefCard eyebrow', () => {
  it('T7: formats the date per locale, never raw ISO', async () => {
    for (const lng of ['en-US', 'es-ES', 'fr-FR', 'ar-SA']) {
      await i18n.changeLanguage(lng);
      renderBrief('2026-12-03');

      const card = screen.getByTestId('daily-brief-card');
      const eyebrow = card.querySelector('p')?.textContent ?? '';

      // The raw ISO date must never appear as-is in the eyebrow
      expect(eyebrow).not.toBe('2026-12-03');
      expect(eyebrow).not.toContain('2026-12-03');

      // A formatted date string should be present
      expect(eyebrow.length).toBeGreaterThan(0);

      cleanup();
    }
  });

  it('T7: ar-SA uses ASCII (latn) digits in the formatted date', async () => {
    await i18n.changeLanguage('ar-SA');
    renderBrief('2026-12-03');

    const card = screen.getByTestId('daily-brief-card');
    const eyebrow = card.querySelector('p')?.textContent ?? '';

    // ASCII digits only, no Arabic-Indic digits
    expect(/[٠-٩]/.test(eyebrow)).toBe(false);
    expect(/\d/.test(eyebrow)).toBe(true);

    cleanup();
  });
});
