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

describe('DailyBriefCard C2 sections', () => {
  it('renders Where you stand with strong, seen/pool and due reviews', () => {
    renderBrief({
      ...basePayload,
      strong: 34,
      seen: 61,
      poolSize: 128,
      dueCount: 9,
    });
    expect(screen.getByText(/Where you stand/i)).toBeDefined();
    expect(screen.getByText(/34 strong/i)).toBeDefined();
    expect(screen.getByText(/61 seen \/ 128 pool/i)).toBeDefined();
    expect(screen.getByText(/9 questions due for review/i)).toBeDefined();
  });

  it('never labels coverage as mastery', () => {
    renderBrief({ ...basePayload, strong: 34, seen: 61, poolSize: 128, dueCount: 9 });
    expect(screen.queryByText(/mastery/i)).toBeNull();
    expect(screen.getByText(/seen/i)).toBeDefined();
  });

  it('renders Focus today with up to two weakest categories that have evidence', () => {
    renderBrief({
      ...basePayload,
      strong: 5,
      seen: 10,
      poolSize: 128,
      dueCount: 0,
      focusToday: [
        {
          categoryId: 'weak-1',
          title: 'American History',
          poolSize: 30,
          seen: 4,
          statusCounts: { unseen: 26, lapsed: 1, mastered: 0, solid: 1, shaky: 2, learning: 0 },
          dueCount: 1,
        },
        {
          categoryId: 'weak-2',
          title: 'Integrated Civics',
          poolSize: 20,
          seen: 3,
          statusCounts: { unseen: 17, lapsed: 0, mastered: 1, solid: 0, shaky: 1, learning: 1 },
          dueCount: 0,
        },
      ],
    });
    expect(screen.getByText(/Focus today/i)).toBeDefined();
    expect(screen.getByText('American History')).toBeDefined();
    expect(screen.getByText('Integrated Civics')).toBeDefined();
  });

  it('renders no Focus today section when there is no evidence', () => {
    renderBrief({ ...basePayload, strong: 0, seen: 0, poolSize: 128, dueCount: 0, focusToday: [] });
    expect(screen.queryByText(/Focus today/i)).toBeNull();
  });

  it('shows Yesterday\'s report only when a prior report exists and opens it', () => {
    const onOpenReport = vi.fn();
    const yesterday = { id: 'report-1', date: '2026-12-04' };
    renderBrief({ ...basePayload, yesterdayReport: yesterday }, { onOpenReport });
    const link = screen.getByText(/Yesterday's report/i);
    expect(link).toBeDefined();
    fireEvent.click(link);
    expect(onOpenReport).toHaveBeenCalledWith(yesterday);
  });

  it('hides Yesterday\'s report when there is no prior report', () => {
    renderBrief({ ...basePayload }, { onOpenReport: vi.fn() });
    expect(screen.queryByText(/Yesterday's report/i)).toBeNull();
  });

  it('renders This week graded vs target', () => {
    renderBrief({
      ...basePayload,
      weeklyProgress: { answered: 12, correct: 8, incorrect: 3, partial: 1, accuracyPct: 67, missedItemIds: [] },
      weeklyTarget: 20,
    });
    expect(screen.getByText(/This week/i)).toBeDefined();
    expect(screen.getByText(/12 graded \/ 20 target/i)).toBeDefined();
  });

  it('engine-off without coachNote renders no standing or week sections', () => {
    renderBrief({ ...basePayload, engineMode: 'off', coachNote: undefined });
    expect(screen.queryByText(/Where you stand/i)).toBeNull();
    expect(screen.queryByText(/This week/i)).toBeNull();
  });
});
