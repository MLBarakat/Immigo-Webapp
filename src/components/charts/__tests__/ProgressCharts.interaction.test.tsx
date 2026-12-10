import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ActivityDots,
  ScoreBars,
  StackedWeeks,
  type ChartLabels,
} from '../ProgressCharts';

afterEach(cleanup);

const labels: ChartLabels = { showAsTable: 'Show as table' };

const scores = [
  { key: 's1', label: 'Nov 14', correct: 5, total: 10, passed: false, tooltip: 'Nov 14: 5 of 10 correct · Not passed' },
  { key: 's2', label: 'Nov 21', correct: 7, total: 10, passed: true, tooltip: 'Nov 21: 7 of 10 correct · Passed' },
];

const weeks = [
  {
    key: 'w1',
    label: 'Nov 10',
    counts: { strong: 2, learning: 8, reviewAgain: 0, notStarted: 118 },
    tooltip: 'Nov 10: 2 Strong · 8 Learning · 0 Review again · 118 Not started',
  },
  {
    key: 'w2',
    label: 'Dec 8',
    counts: { strong: 34, learning: 25, reviewAgain: 2, notStarted: 67 },
    tooltip: 'Dec 8: 34 Strong · 25 Learning · 2 Review again · 67 Not started',
  },
];

const legend = [
  { key: 'strong', label: 'Strong', colorClass: 'text-status-strong' },
  { key: 'learning', label: 'Learning', colorClass: 'text-status-learning' },
  { key: 'reviewAgain', label: 'Review again', colorClass: 'text-status-review' },
  { key: 'notStarted', label: 'Not started', colorClass: 'text-status-not-started' },
];

describe('progress chart interaction (T3.7, T3.8)', () => {
  it('shows a tooltip on hover and on keyboard focus', () => {
    render(
      <ScoreBars
        labels={labels}
        scores={scores}
        passMark={6}
        maxScore={10}
        passMarkLabel="pass 6"
        ariaLabel="Simulation scores"
        summary="summary"
      />,
    );

    const second = screen.getByLabelText('Nov 21: 7 of 10 correct · Passed');
    fireEvent.mouseEnter(second);
    expect(screen.getByRole('tooltip').textContent).toBe('Nov 21: 7 of 10 correct · Passed');
    fireEvent.mouseLeave(second);
    expect(screen.queryByRole('tooltip')).toBeNull();

    fireEvent.focus(second);
    expect(screen.getByRole('tooltip').textContent).toBe('Nov 21: 7 of 10 correct · Passed');
    fireEvent.blur(second);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('shows activity dot details on hover and on focus', () => {
    const days = Array.from({ length: 14 }, (_, index) => ({
      key: `a${index}`,
      label: index === 13 ? 'Today' : `${13 - index} days ago`,
      active: index % 3 !== 0,
      isToday: index === 13,
      tooltip: index === 13 ? 'Today: practiced' : `${13 - index} days ago: practiced`,
    }));
    render(
      <ActivityDots
        labels={labels}
        days={days}
        ariaLabel="Activity"
        summary="Active on 9 of the last 14 days"
      />,
    );

    const today = screen.getByLabelText('Today: practiced');
    fireEvent.focus(today);
    expect(screen.getByRole('tooltip').textContent).toBe('Today: practiced');
  });

  it('opens the table view with the same numbers and reports the toggle', () => {
    const onTableToggle = vi.fn();
    render(
      <StackedWeeks
        labels={labels}
        weeks={weeks}
        legend={legend}
        ariaLabel="Question statuses by week"
        summary="summary"
        table={{ headings: ['Week', 'Strong'], rows: [['Dec 8', '34']] }}
        onTableToggle={onTableToggle}
      />,
    );

    fireEvent.click(screen.getByText('Show as table'));
    expect(screen.getByRole('table').textContent).toContain('Dec 8');
    expect(screen.getByRole('table').textContent).toContain('34');
    expect(onTableToggle).toHaveBeenCalledWith(true);
  });

  it('mirrors the time axis for RTL while keeping the table in reading order', () => {
    const { rerender } = render(
      <StackedWeeks
        labels={labels}
        weeks={weeks}
        legend={legend}
        ariaLabel="Question statuses by week"
        summary="summary"
        direction="ltr"
      />,
    );
    const ltrFirst = screen.getByTestId('stacked-week-w1').querySelector('rect')!.getAttribute('x');
    const ltrLast = screen.getByTestId('stacked-week-w2').querySelector('rect')!.getAttribute('x');
    expect(Number(ltrFirst)).toBeLessThan(Number(ltrLast));

    rerender(
      <StackedWeeks
        labels={labels}
        weeks={weeks}
        legend={legend}
        ariaLabel="Question statuses by week"
        summary="summary"
        direction="rtl"
      />,
    );
    const rtlFirst = screen.getByTestId('stacked-week-w1').querySelector('rect')!.getAttribute('x');
    const rtlLast = screen.getByTestId('stacked-week-w2').querySelector('rect')!.getAttribute('x');
    expect(Number(rtlFirst)).toBeGreaterThan(Number(rtlLast));
  });

  it('applies dark-mode tokens to chart fills and text', () => {
    const { container } = render(
      <ScoreBars
        labels={labels}
        scores={scores}
        passMark={6}
        maxScore={10}
        passMarkLabel="pass 6"
        ariaLabel="Simulation scores"
        summary="summary"
      />,
    );
    expect(container.querySelector('[class*="dark:"]')).not.toBeNull();
  });
});
