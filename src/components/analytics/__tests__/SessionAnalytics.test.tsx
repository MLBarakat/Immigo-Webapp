import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { computeSessionEvaluation } from '../../../services/sessionEvaluationService';
import { SessionAnalytics } from '../SessionAnalytics';

const labels = {
  answerAccuracy: 'Answer Accuracy', answerCompleteness: 'Answer Completeness', englishPractice: 'English practice',
  readingAloud: 'Reading aloud', writing: 'Writing', notMeasured: 'Not measured', attempts: 'attempts',
  provisional: 'Provisional', early: 'Early', unclear: 'unclear', correct: 'correct', partial: 'partial',
  incorrect: 'incorrect', ungraded: 'ungraded', graded: 'graded', bankSizeUnavailable: 'Bank size unavailable',
  evidenceCapped: 'Unique items limited to bank size', englishHint: 'Practice hint', updated: 'Updated',
};

describe('SessionAnalytics', () => {
  it('renders absent evidence as Not measured and includes the bank denominator', () => {
    render(<SessionAnalytics evaluation={computeSessionEvaluation([], [], '2020')} labels={labels} updatedTime="10:00 AM" />);

    expect(screen.getAllByText('Not measured')).toHaveLength(4);
    expect(screen.getByRole('img', { name: '0 correct · 0 partial · 0 incorrect · 0 / 128 graded · 0 attempts' })).not.toBeNull();
    expect(screen.queryByText('0%')).toBeNull();
  });

  it('shows English uncertainty separately and never includes it in the incorrect count', () => {
    const evaluation = computeSessionEvaluation([], [
      { section: 'reading', verdict: 'correct' },
      { section: 'reading', verdict: 'uncertain' },
    ], '2020');

    render(<SessionAnalytics evaluation={evaluation} labels={labels} updatedTime="10:00 AM" />);

    expect(screen.getByText('100%')).not.toBeNull();
    expect(screen.getByText('n = 2 · Early · 1 unclear')).not.toBeNull();
  });
});
