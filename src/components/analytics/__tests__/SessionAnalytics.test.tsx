import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { computeSessionEvaluation } from '../../../services/sessionEvaluationService';
import { SessionAnalytics, type SessionAnalyticsLabels } from '../SessionAnalytics';

afterEach(cleanup);

const labels: SessionAnalyticsLabels = {
  answerAccuracy: 'Answer Accuracy',
  answerCompleteness: 'Answer Completeness',
  englishPractice: 'English practice',
  readingAloud: 'Reading aloud',
  writing: 'Writing',
  notMeasured: 'Not measured',
  attempts: 'attempts',
  provisional: 'Provisional',
  early: 'Early',
  unclear: 'unclear',
  englishHint: 'Practice hint',
  updated: 'Updated',
  todayAnswers: "Today's answers",
  correct: 'correct',
  partial: 'partial',
  incorrect: 'incorrect',
};

describe("Today's Analysis (T1.6)", () => {
  it('has no bank bar and no ungraded text', () => {
    render(
      <SessionAnalytics
        evaluation={computeSessionEvaluation([], [], '2020')}
        labels={labels}
        updatedTime="10:00 AM"
      />,
    );

    expect(screen.queryByTestId('bank-progress-bar')).toBeNull();
    expect(screen.queryByText(/ungraded/i)).toBeNull();
    expect(screen.queryByText(/Bank size unavailable/i)).toBeNull();
  });

  it('shows today\'s answers as attempt counts, not per unique item', () => {
    const evaluation = computeSessionEvaluation([
      { item_id: 'q1', test_version: '2020', verdict: 'correct', created_at: '2026-12-09T10:00:00Z' },
      { item_id: 'q1', test_version: '2020', verdict: 'incorrect', created_at: '2026-12-09T10:01:00Z' },
      { item_id: 'q2', test_version: '2020', verdict: 'partial', created_at: '2026-12-09T10:02:00Z' },
      { item_id: 'q3', test_version: '2020', verdict: 'correct', created_at: '2026-12-09T10:03:00Z' },
    ], [], '2020');

    render(<SessionAnalytics evaluation={evaluation} labels={labels} updatedTime="10:00 AM" />);

    expect(screen.getByTestId('today-answers').textContent).toContain('2 correct · 1 partial · 1 incorrect');
    // The bar uses the same attempt-level counts.
    expect(screen.getByTestId('today-answers-bar')).toBeTruthy();
    expect(screen.getByLabelText('correct: 2')).toBeTruthy();
    expect(screen.getByLabelText('partial: 1')).toBeTruthy();
    expect(screen.getByLabelText('incorrect: 1')).toBeTruthy();
  });

  it('renders Not measured yet at zero answers, never 0%', () => {
    render(
      <SessionAnalytics
        evaluation={computeSessionEvaluation([], [], '2020')}
        labels={labels}
        updatedTime="10:00 AM"
      />,
    );

    expect(screen.getByTestId('today-answers').textContent).toContain('Not measured');
    expect(screen.queryByTestId('today-answers-bar')).toBeNull();
    expect(screen.queryByText('0%')).toBeNull();
  });

  it('keeps English uncertainty separate from the incorrect count', () => {
    const evaluation = computeSessionEvaluation([], [
      { section: 'reading', verdict: 'correct' },
      { section: 'reading', verdict: 'uncertain' },
    ], '2020');

    render(<SessionAnalytics evaluation={evaluation} labels={labels} updatedTime="10:00 AM" />);

    expect(screen.getByText('100%')).not.toBeNull();
    expect(screen.getByText('Early · 1 unclear')).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/\bn = \d/);
  });
});
