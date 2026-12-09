import { cleanup, render, screen, fireEvent } from '@testing-library/react';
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

const basePayload: DailyBriefPayload = {
  snapshotId: 'snap-1',
  engineMode: 'on',
  actions: [],
  degraded: false,
};

function renderBrief(payload: DailyBriefPayload, props: Partial<{
  conversationLength: number;
  onOpenReport: (report: { id: string; date: string }) => void;
}> = {}) {
  return render(
    <DailyBriefCard
      payload={payload}
      accountDate="2026-12-05"
      onApply={vi.fn().mockResolvedValue(true)}
      onStartStandard={vi.fn().mockResolvedValue(true)}
      onDismiss={vi.fn()}
      conversationLength={props.conversationLength ?? 0}
      onOpenReport={props.onOpenReport}
    />,
  );
}

describe('DailyBriefCard supporting sections', () => {
  it('never labels coverage as mastery', () => {
    renderBrief({ ...basePayload, seen: 61, poolSize: 128, dueCount: 9 });
    expect(screen.queryByText(/mastery/i)).toBeNull();
    expect(screen.getByTestId('brief-metrics').textContent).toContain('61 / 128');
  });

  it('shows no priority rows when there is no evidence and nothing is due', () => {
    renderBrief({ ...basePayload, dueCount: 0, focusToday: [] });
    expect(screen.getByTestId('brief-priorities').textContent).toContain('Answer a few questions');
  });

  it("shows Yesterday's report only when a prior report exists and opens it", () => {
    const onOpenReport = vi.fn();
    const yesterday = { id: 'report-1', date: '2026-12-04' };
    renderBrief({ ...basePayload, yesterdayReport: yesterday }, { onOpenReport });
    fireEvent.click(screen.getByText(/Yesterday's report/i));
    expect(onOpenReport).toHaveBeenCalledWith(yesterday);
  });

  it("hides Yesterday's report when there is no prior report", () => {
    renderBrief({ ...basePayload }, { onOpenReport: vi.fn() });
    expect(screen.queryByText(/Yesterday's report/i)).toBeNull();
  });

  it('shows degraded copy when the plan is degraded', () => {
    renderBrief({ ...basePayload, degraded: true });
    expect(screen.getByText('Based on limited data.')).toBeTruthy();
  });
});
