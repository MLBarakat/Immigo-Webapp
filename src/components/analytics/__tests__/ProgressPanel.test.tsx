import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { analytics } from '../../../analytics';
import { ProgressPanel } from '../ProgressPanel';
import {
  activeFacts,
  activePlan,
  activeWeeklyStats,
  earlyFacts,
  earlyPlan,
  earlyWeeklyStats,
  newFacts,
  newPlan,
  newWeeklyStats,
} from '../../../../tests/fixtures/reportFacts';
import type { ReportFactsV1 } from '../../../types/reportFacts';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderPanel(overrides: Partial<Parameters<typeof ProgressPanel>[0]> = {}) {
  return render(
    <ProgressPanel
      plan={activePlan}
      facts={activeFacts}
      weeklyStats={activeWeeklyStats}
      weeklyTarget={60}
      accountDate="2026-12-08"
      onReviewNow={vi.fn()}
      {...overrides}
    />,
  );
}

function activityCells() {
  return screen
    .getByTestId('activity-calendar-grid')
    .querySelectorAll('[role="img"]');
}

describe('ProgressPanel (T3.1, T3.3, T3.4, T3.5, PR-D L-3/L-4)', () => {
  it('renders every block for an active learner in mockup order', () => {
    const { container } = renderPanel();
    const panel = screen.getByTestId('progress-panel');
    const text = panel.textContent ?? '';

    // Summary tiles.
    expect(within(panel).getByText('4/5')).toBeDefined();
    expect(within(panel).getByText('simulations passed')).toBeDefined();
    expect(within(panel).getByText('34')).toBeDefined();
    expect(within(panel).getByText('+8')).toBeDefined();
    expect(within(panel).getByText('questions Strong')).toBeDefined();
    expect(within(panel).getAllByText('due today').length).toBeGreaterThan(0);

    // Interview simulations.
    expect(text).toContain('You passed 4 of your last 5');
    expect(text).toContain('Last: 9 of 10 correct · pass mark 6');
    expect(text).toContain('Most missed in simulations');
    expect(text).toContain('Geography · 4 of 9');
    expect(within(panel).getByTestId('score-bars')).toBeDefined();

    // Reviews.
    expect(text).toContain('Review now');
    expect(text).toContain('3 need review again — you knew them, then missed them');
    expect(text).toContain('Scheduled check-ins for the next 7 days.');

    // Weekly goal.
    expect(text).toContain('18 to go this week');
    expect(text).toContain('4 days left · questions answered');
    expect(within(panel).getByTestId('week-goal-bars')).toBeDefined();

    // Bank journey.
    expect(text).toContain('+8 Strong since last week');
    expect(text).toContain('61 of 128 questions started · 2 to review again');
    expect(within(panel).getByTestId('stacked-weeks')).toBeDefined();

    // First try.
    expect(text).toContain('21 of 34');
    expect(text).toContain('62% · last 30 days');
    expect(text).not.toContain('Early estimate');
    expect(within(panel).getByTestId('trend-line')).toBeDefined();

    // Activity: the active-day count is server-owned, the streak is derived
    // from the same 14 day rows, and the strip has exactly 14 cells.
    expect(text).toContain('Active 11 of 14 days');
    expect(screen.getByTestId('activity-streak').textContent).toContain('14-day streak');
    expect(activityCells()).toHaveLength(14);

    // The removed controls are gone.
    expect(text).not.toContain('Start Interview Simulation');
    expect(text).not.toContain("Open today's full report");
    expect(text).not.toContain('By area');
    expect(text).not.toContain('Breaks are normal');

    const blocks = Array.from(container.querySelectorAll('[data-progress-block]')).map(
      (element) => element.getAttribute('data-progress-block'),
    );
    expect(blocks).toEqual(['simulations', 'reviews', 'goal', 'journey', 'firstTry', 'activity']);
  });

  it('renders the new-learner empty states without zero percentages', () => {
    const { container } = renderPanel({
      plan: newPlan,
      facts: newFacts,
      weeklyStats: newWeeklyStats,
      weeklyTarget: 40,
    });
    const text = container.textContent ?? '';

    expect(text).toContain('—');
    expect(text).toContain('No simulation yet');
    expect(text).not.toContain('Start Interview Simulation');
    expect(text).toContain('No reviews scheduled yet');
    expect(text).not.toContain('Review now');
    expect(text).toContain('40 to go this week');
    expect(text).toContain('6 days left · questions answered');
    expect(text).toContain('Your journey starts with the first answer');
    expect(text).toContain('Not measured yet');
    expect(text).toContain('0 of 10 answers');
    expect(text).toContain('Active 0 of 14 days');
    expect(screen.queryByTestId('activity-streak')).toBeNull();
    expect(text).not.toMatch(/\b0%/);
    expect(text).not.toContain("Open today's full report");
  });

  it('renders the week-1 state with an early estimate and a single simulation', () => {
    const { container } = renderPanel({
      plan: earlyPlan,
      facts: earlyFacts,
      weeklyStats: earlyWeeklyStats,
      weeklyTarget: 40,
    });
    const text = container.textContent ?? '';

    expect(text).toContain('First simulation done');
    expect(text).toContain('Last: 5 of 10 correct · pass mark 6');
    expect(text).toContain('“Most missed” appears after 2 simulations.');
    expect(text).not.toContain('need review again');
    expect(text).toContain('22 to go this week');
    expect(text).toContain('4 days left · questions answered');
    expect(text).toContain('+5 Strong since last week');
    expect(text).toContain('22 of 128 questions started');
    expect(text).toContain('8 of 14');
    expect(text).toContain('57% · last 30 days');
    expect(text).toContain('Early estimate');
    expect(text).not.toContain('At 30 answers');
    expect(text).toContain('Active 4 of 14 days');
    expect(screen.getByTestId('activity-streak').textContent).toContain('4-day streak');
    expect(screen.queryByTestId('trend-line')).toBeNull();
  });

  it('renders 0, 1 and 14 active days without recomputing the server count', () => {
    const oneActive = activeFacts.last14Days.map((day, index) => ({
      ...day,
      correct: index === 13 ? 3 : 0,
      partial: 0,
      incorrect: 0,
    }));
    const fourteenActive = activeFacts.last14Days.map((day) => ({
      ...day,
      correct: 2,
      partial: 0,
      incorrect: 0,
    }));

    const { unmount } = renderPanel({
      plan: {
        ...activePlan,
        reporting: {
          ...activePlan.reporting!,
          activity: { ...activePlan.reporting!.activity, activeDaysLast14: 1 },
        },
      },
      facts: { ...activeFacts, last14Days: oneActive },
    });
    expect(screen.getByTestId('progress-panel').textContent).toContain('Active 1 of 14 days');
    expect(screen.getByTestId('activity-streak').textContent).toContain('1-day streak');
    unmount();

    renderPanel({
      plan: {
        ...activePlan,
        reporting: {
          ...activePlan.reporting!,
          activity: { ...activePlan.reporting!.activity, activeDaysLast14: 14 },
        },
      },
      facts: { ...activeFacts, last14Days: fourteenActive },
    });
    expect(screen.getByTestId('progress-panel').textContent).toContain('Active 14 of 14 days');
    expect(screen.getByTestId('activity-streak').textContent).toContain('14-day streak');
  });

  it('falls back to a plain message when last14Days is missing', () => {
    const { last14Days: _omitted, ...factsWithoutDays } = activeFacts;
    renderPanel({ facts: factsWithoutDays as ReportFactsV1 });

    expect(screen.getByTestId('activity-empty').textContent).toBe(
      'Practice a few questions to start your activity calendar.',
    );
    expect(screen.queryByTestId('activity-calendar-grid')).toBeNull();
    expect(screen.queryByTestId('activity-streak')).toBeNull();
  });

  it('shows the limited-data line when the plan is degraded', () => {
    renderPanel({ plan: { ...activePlan, degraded: true } });
    expect(screen.getByTestId('progress-degraded').textContent).toBe('Based on limited data.');
  });

  it('returns nothing when there is no reporting block', () => {
    const { container } = renderPanel({ plan: null });
    expect(container.firstChild).toBeNull();
  });

  it('scrolls to and focuses the matching block when a tile is clicked', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    renderPanel();
    fireEvent.click(screen.getByTestId('progress-tile-simulations'));
    expect(scrollIntoView).toHaveBeenCalledOnce();
    expect(document.activeElement?.getAttribute('data-progress-block')).toBe('simulations');

    fireEvent.click(screen.getByTestId('progress-tile-journey'));
    expect(document.activeElement?.getAttribute('data-progress-block')).toBe('journey');
  });

  it('applies the first-try thresholds at 9, 10, 29 and 30 eligible answers', () => {
    const cases = [
      { eligible: 9, clean: 5, measured: false, early: false },
      { eligible: 10, clean: 6, measured: true, early: true },
      { eligible: 29, clean: 18, measured: true, early: true },
      { eligible: 30, clean: 19, measured: true, early: false },
    ];

    for (const entry of cases) {
      const facts: ReportFactsV1 = {
        ...activeFacts,
        firstTry30d: {
          eligible: entry.eligible,
          clean: entry.clean,
          weekly: [{ weekStart: '2026-12-08', eligible: entry.eligible, clean: entry.clean }],
        },
      };
      const plan = {
        ...activePlan,
        reporting: {
          ...activePlan.reporting!,
          firstTry30d: facts.firstTry30d!,
        },
      };
      const { unmount } = renderPanel({ facts, plan });
      const panel = screen.getByTestId('progress-panel');
      const text = panel.textContent ?? '';

      if (entry.measured) {
        expect(text).toContain(`${entry.clean} of ${entry.eligible}`);
      } else {
        expect(text).toContain('Not measured yet');
        expect(text).toContain('9 of 10 answers');
      }
      expect(text.includes('Early estimate')).toBe(entry.early);
      unmount();
    }
  });

  it('never shows most-missed chips for a single simulation and always labels pass/fail', () => {
    renderPanel({
      plan: earlyPlan,
      facts: earlyFacts,
      weeklyStats: earlyWeeklyStats,
      weeklyTarget: 40,
    });

    const sims = screen.getByTestId('score-bars');
    expect(sims.querySelectorAll('[data-score-bar]')).toHaveLength(1);
    expect(sims.textContent).toContain('Not passed');
    expect(screen.getByTestId('progress-panel').textContent).not.toContain('Most missed in simulations');
  });

  it('has no hard-coded English day labels in the activity table', () => {
    renderPanel();
    const tableButton = within(screen.getByTestId('activity-calendar')).getByRole('button', {
      name: 'Show as table',
    });
    fireEvent.click(tableButton);
    const table = screen.getByTestId('activity-calendar').querySelector('table');
    expect(table).toBeTruthy();
    expect(table?.textContent).not.toContain('Today');
    expect(table?.textContent).not.toContain('days ago');
    expect(table?.textContent).not.toContain('Yes');
    expect(table?.textContent).not.toContain('No');
  });

  it('tracks progress_viewed and progress_block_opened with only allowed fields', () => {
    const track = vi.spyOn(analytics, 'track');
    renderPanel();

    expect(track).toHaveBeenCalledWith('progress_viewed', {
      design_version: 1,
      account_date: '2026-12-08',
    });

    fireEvent.click(screen.getByTestId('progress-tile-reviews'));
    expect(track).toHaveBeenCalledWith('progress_block_opened', {
      block_id: 'reviews',
      design_version: 1,
      account_date: '2026-12-08',
    });
  });
});
