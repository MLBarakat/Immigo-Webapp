import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { MockExamReview } from '../../../../services/apiClient';
import { ReportOutcomes } from '../ReportOutcomes';
import { ReportScorecard } from '../ReportScorecard';
import { ReportSummary } from '../ReportSummary';

afterEach(cleanup);

const review: MockExamReview = {
  report: '',
  feedback: {
    summary: 'Summary.',
    strengths: [],
    suggestions: [],
    recommendedMode: 'practice',
    recommendationReason: '',
  },
  scorecard: {
    testVersion: '2020',
    civics: {
      correct: 10,
      incorrect: 2,
      total: 12,
      accuracyPercent: 83,
      passAt: 12,
      thresholdReached: false,
    },
    english: { included: false },
    history: [
      {
        completedAt: '2026-11-20T15:00:00.000Z',
        correct: 7,
        asked: 16,
        passed: false,
        isCurrent: true,
      },
      {
        completedAt: '2026-12-02T15:00:00.000Z',
        correct: 12,
        asked: 17,
        passed: true,
        isCurrent: false,
      },
    ],
  },
  questionOutcomes: [
    {
      question: 'What is the supreme law of the land?',
      verdict: 'incorrect',
      acceptableAnswers: ['The Constitution'],
      focusCategoryId: 'principles-of-american-government',
      youSaid: null,
    },
  ],
  suggestedFocus: [],
  missedFocusAreas: [
    {
      categoryId: 'american-history',
      title: 'American History',
      missed: 1,
      partial: 1,
      asked: 4,
    },
  ],
};

describe('Interview report details (PR-C fixes)', () => {
  it('formats history dates and names every result Passed or Not passed', () => {
    render(<ReportScorecard review={review} />);
    expect(screen.getByText('Nov 20')).toBeDefined();
    expect(screen.getByText('Dec 2')).toBeDefined();
    expect(screen.getAllByText('Not passed').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Passed').length).toBeGreaterThan(0);
  });

  it('draws missed-focus bars with an accessible label', () => {
    render(<ReportScorecard review={review} />);
    expect(screen.getByText('American History')).toBeDefined();
    expect(screen.getByRole('img', { name: '1 missed of 4' })).toBeDefined();
  });

  it('labels each question with its focus area and omits the unavailable line', () => {
    render(
      <ReportOutcomes
        outcomes={review.questionOutcomes}
        focusTitles={{ 'principles-of-american-government': 'Principles of American Government' }}
      />,
    );
    // The question panel starts collapsed.
    screen.getByText('Question-by-question').click();
    expect(screen.getByText('Principles of American Government')).toBeDefined();
    expect(screen.queryByText(/Your answer isn't available/)).toBeNull();
  });

  it('shows the question bank and the duration as two separate, readable pills', () => {
    const withDuration: MockExamReview = {
      ...review,
      scorecard: { ...review.scorecard, durationMinutes: 14 },
    };
    render(<ReportSummary review={withDuration} />);
    expect(screen.getByTestId('report-question-bank').textContent).toBe('Question bank: 2020');
    const duration = screen.getByTestId('report-duration');
    expect(duration.textContent).toBe('14 min');
    // A missing translation would print the raw key.
    expect(duration.textContent).not.toContain('examReview');
  });

  it('omits the duration pill when the exam has no duration', () => {
    render(<ReportSummary review={{ ...review, scorecard: { ...review.scorecard, durationMinutes: null } }} />);
    expect(screen.getByTestId('report-question-bank')).toBeDefined();
    expect(screen.queryByTestId('report-duration')).toBeNull();
  });
});
