// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ActivityDots,
  DayColumns,
  GoalRing,
  ScoreBars,
  StackedWeeks,
  TrendLine,
  UnlockBar,
  WeekGoalBars,
  type ChartLabels,
} from '../ProgressCharts';

const labels: ChartLabels = { showAsTable: 'Show as table' };

const scores = [
  { key: 's1', label: 'Nov 14', correct: 5, total: 10, passed: false, tooltip: 'Nov 14: 5 of 10 correct · Not passed' },
  { key: 's2', label: 'Nov 21', correct: 7, total: 10, passed: true, tooltip: 'Nov 21: 7 of 10 correct · Passed' },
];

const columnDays = [
  {
    key: 'd1',
    label: 'Dec 7',
    segments: [
      { key: 'correct', value: 3, colorClass: 'text-status-strong' },
      { key: 'partial', value: 1, colorClass: 'text-status-learning' },
      { key: 'incorrect', value: 1, colorClass: 'text-status-review' },
    ],
    tooltip: 'Dec 7: 3 correct, 1 partial, 1 incorrect',
  },
  {
    key: 'd2',
    label: 'Dec 8',
    segments: [
      { key: 'correct', value: 4, colorClass: 'text-status-strong' },
      { key: 'partial', value: 0, colorClass: 'text-status-learning' },
      { key: 'incorrect', value: 0, colorClass: 'text-status-review' },
    ],
    tooltip: 'Dec 8: 4 correct',
  },
];

const stackedWeeks = [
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

const trendPoints = [
  { key: 'w1', label: 'Nov 24', value: 59, tooltip: 'Nov 24: 13 of 22 (59%)' },
  { key: 'w2', label: 'Dec 8', value: 62, tooltip: 'Dec 8: 21 of 34 (62%)' },
];

const activityDays = Array.from({ length: 14 }, (_, index) => ({
  key: `a${index}`,
  label: index === 13 ? 'Today' : `${13 - index} days ago`,
  active: index % 3 !== 0,
  isToday: index === 13,
  tooltip: index === 13 ? 'Today: practiced' : `${13 - index} days ago: practiced`,
}));

describe('progress chart primitives (T3.6)', () => {
  it('renders every chart and all its numbers with renderToStaticMarkup, without window', () => {
    const markup = renderToStaticMarkup(
      <div>
        <ScoreBars
          labels={labels}
          scores={scores}
          passMark={6}
          maxScore={10}
          passMarkLabel="pass 6"
          ariaLabel="Last 2 simulation scores against the pass mark of 6"
          summary="You passed 1 of your last 2"
          nLabel="n = 2"
          table={{ headings: ['Date', 'Correct', 'Result'], rows: [['Nov 14', '5 of 10', 'Not passed'], ['Nov 21', '7 of 10', 'Passed']] }}
        />
        <DayColumns
          labels={labels}
          days={columnDays}
          ariaLabel="Today's answers"
          summary="4 correct, 1 partial, 1 incorrect"
          nLabel="n = 6"
          table={{ headings: ['Date', 'Correct', 'Partial', 'Incorrect'], rows: [['Dec 8', '4', '0', '0']] }}
          legend={legend.slice(0, 3)}
        />
        <GoalRing
          labels={labels}
          value={42}
          target={60}
          centerLabel="of 60"
          ariaLabel="42 of 60 questions this week"
          summary="18 to go this week"
          nLabel="n = 42"
          table={{ headings: ['Answered', 'Goal'], rows: [['42', '60']] }}
        />
        <WeekGoalBars
          labels={labels}
          weeks={[
            { key: 'w1', label: 'Now', answered: 33, met: false, tooltip: 'This week: 33 of 60' },
            { key: 'w2', label: '−1w', answered: 60, met: true, tooltip: '1 wk ago: 60 of 60 · goal met' },
          ]}
          target={60}
          ariaLabel="Weekly goal by week"
          summary="42 of 60 this week"
          nLabel="n = 4 weeks"
          table={{ headings: ['Week', 'Answered', 'Goal'], rows: [['Now', '42', '60']] }}
        />
        <StackedWeeks
          labels={labels}
          weeks={stackedWeeks}
          legend={legend}
          ariaLabel="Question statuses by week"
          summary="+25 Strong since last week"
          nLabel="n = 128 questions"
          table={{ headings: ['Week', 'Strong', 'Learning', 'Review again', 'Not started'], rows: [['Dec 8', '34', '25', '2', '67']] }}
        />
        <TrendLine
          labels={labels}
          points={trendPoints}
          ariaLabel="First-try rate by week"
          summary="62% first try this week"
          nLabel="n = 34"
          table={{ headings: ['Week', 'First try'], rows: [['Dec 8', '62%']] }}
        />
        <ActivityDots
          labels={labels}
          days={activityDays}
          ariaLabel="Practice activity over the last 14 days"
          summary="Active on 9 of the last 14 days"
          nLabel="n = 14 days"
          table={{ headings: ['Day', 'Practiced'], rows: [['Today', 'Yes']] }}
        />
        <UnlockBar value={4} max={10} ariaLabel="4 of 10 answers" />
      </div>,
    );

    expect(markup.match(/<svg/g)?.length).toBe(5);
    expect(markup).toContain('role="img"');
    expect(markup).toContain('aria-label="Last 2 simulation scores against the pass mark of 6"');
    expect(markup).toContain('You passed 1 of your last 2');
    expect(markup).toContain('n = 2');
    expect(markup).toContain('Show as table');
    expect(markup).toContain('34');
    expect(markup).toContain('62%');
    expect(markup).toContain('Active on 9 of the last 14 days');
    expect(markup).toContain('42');
    expect(markup).toContain('18 to go this week');
    expect(markup).toContain('4 of 10 answers');
    expect(markup).toContain('dark:');
  });

  it('does not render any percentage for unmeasured data', () => {
    const markup = renderToStaticMarkup(
      <UnlockBar value={0} max={10} ariaLabel="0 of 10 answers" />,
    );
    expect(markup).toContain('0 of 10 answers');
    expect(markup).not.toContain('0%');
  });
});
