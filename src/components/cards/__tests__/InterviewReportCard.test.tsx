import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InterviewReportCard } from '../InterviewReportCard';
import type { MockExamReview, MockExamReviewDecision } from '../../../services/apiClient';

const review: MockExamReview = {
  report: '# Detailed interview report',
  feedback: {
    summary: 'You handled the civics questions well.',
    strengths: ['Good recall of the three branches'],
    suggestions: ['Review the Bill of Rights'],
    recommendedMode: 'practice',
    recommendationReason: 'Practice will reinforce the weaker areas.',
  },
  scorecard: {
    testVersion: '2020',
    civics: {
      correct: 8,
      incorrect: 2,
      total: 10,
      accuracyPercent: 80,
      passAt: 12,
      thresholdReached: false,
    },
    english: { included: true, readingOutcome: 'passed', writingOutcome: 'not_passed' },
  },
  questionOutcomes: [
    { question: 'What are the two parts of the U.S. Congress?', verdict: 'correct', acceptableAnswers: null },
    { question: 'What is the supreme law of the land?', verdict: 'incorrect', acceptableAnswers: ['The Constitution'] },
  ],
  suggestedFocus: [
    { id: 'rights-and-responsibilities', label: 'Rights and Responsibilities' },
    { id: 'symbols', label: 'Symbols' },
  ],
};

const makeDecision = (
  choice: MockExamReviewDecision['choice'],
  note: string | null,
): MockExamReviewDecision => ({
  choice,
  note,
  decidedAt: '2026-11-04T12:00:00.000Z',
});

const makeProps = () => ({
  examId: 'exam-1',
  onClose: vi.fn(),
  isLoading: false,
  review,
  error: null as string | null,
  decision: null as MockExamReviewDecision | null,
  decisionSaving: false,
  decisionError: null as string | null,
  onSaveDecision: vi.fn(async (
    choice: MockExamReviewDecision['choice'],
    note: string | null,
  ) => makeDecision(choice, note)),
  onContinueDecision: vi.fn(async () => true),
  onRetry: vi.fn(),
});

function chooseFocus(name: string) {
  fireEvent.focus(screen.getByRole('combobox'));
  const option = screen.getByRole('option', { name });
  const button = option.querySelector('button');
  if (!button) throw new Error(`Option "${name}" has no button`);
  fireEvent.click(button);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('InterviewReportCard', () => {
  it('renders the structured interview report with recorded score and question outcomes', () => {
    render(<InterviewReportCard {...makeProps()} />);

    expect(screen.getByRole('heading', { name: 'Interview Report' })).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Overview' })).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Score breakdown' })).toBeDefined();
    const questionReview = screen.getByText('Question-by-question');
    expect(questionReview).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Strengths and focus areas' })).toBeDefined();
    expect(screen.getByText('80%')).toBeDefined();
    expect(screen.getByText('8 / 10')).toBeDefined();
    expect(screen.getByText('You did not reach the passing threshold this time (12 correct answers needed).')).toBeDefined();
    expect(screen.getByText('Passing threshold: 12 correct answers')).toBeDefined();
    expect(screen.queryByText(/failed/i)).toBeNull();
    expect(screen.getByText('Reading practice: passed')).toBeDefined();
    expect(screen.getByText('Writing practice: needs review')).toBeDefined();
    fireEvent.click(questionReview);
    expect(screen.getByText('What are the two parts of the U.S. Congress?')).toBeDefined();
    expect(screen.getByText('The Constitution')).toBeDefined();
    expect(screen.getByText('Good recall of the three branches')).toBeDefined();
  });

  it('labels a partial verdict as counted incorrect', () => {
    render(
      <InterviewReportCard
        {...makeProps()}
        review={{
          ...review,
          questionOutcomes: [
            { question: 'What is the supreme law of the land?', verdict: 'partial', acceptableAnswers: null },
          ],
        }}
      />,
    );

    fireEvent.click(screen.getByText('Question-by-question'));
    expect(screen.getByText('Partially correct')).toBeDefined();
    expect(screen.getByText('Partly correct — counted as incorrect')).toBeDefined();
  });

  it('renders sections in Overview, Score breakdown, Question by question, Strengths, Next steps order', () => {
    render(<InterviewReportCard {...makeProps()} />);
    const container = screen.getByTestId('interview-report-card');
    const expected = ['Overview', 'Score breakdown', 'Question-by-question', 'Strengths and focus areas', 'Choose the next step'];
    const els = Array.from(container.querySelectorAll('*'))
      .filter(el => expected.includes(el.textContent));
    expect(els.map(el => el.textContent)).toEqual(expected);
  });

  it('falls back to the report when the structured summary is empty', () => {
    render(
      <InterviewReportCard
        {...makeProps()}
        review={{
          ...review,
          feedback: { ...review.feedback, summary: '   ' },
        }}
      />,
    );

    expect(screen.getByText('# Detailed interview report')).toBeDefined();
  });

  it('highlights the engine recommended choice without applying its focus automatically', () => {
    const recommendedReview: MockExamReview = {
      ...review,
      feedback: { ...review.feedback, recommendedChoice: 'study' },
    };
    render(<InterviewReportCard {...makeProps()} review={recommendedReview} showNextStep />);

    expect(screen.getByText('Recommended for you')).toBeDefined();
    const studyCard = screen.getByRole('button', { name: /Study a focus/ });
    expect(studyCard.textContent).toContain('Recommended for you');
    // The pill highlights only; focus selection stays a separate learner action.
    expect(screen.queryByRole('combobox')).toBeNull();
    fireEvent.click(studyCard);
    expect(screen.getByRole('combobox')).toBeDefined();
  });

  it('states when the passing threshold was reached', () => {
    const passedReview: MockExamReview = {
      ...review,
      scorecard: {
        ...review.scorecard,
        civics: {
          correct: 12,
          incorrect: 0,
          total: 12,
          accuracyPercent: 100,
          passAt: 12,
          thresholdReached: true,
        },
      },
    };
    render(<InterviewReportCard {...makeProps()} review={passedReview} />);

    expect(screen.getByText('You reached the passing threshold (12 correct answers).')).toBeDefined();
    expect(screen.getByText('Passing threshold: 12 correct answers')).toBeDefined();
    expect(screen.queryByText(/failed/i)).toBeNull();
  });

  it('says English was not administered when a civics fail skipped it', () => {
    const notAdministeredReview: MockExamReview = {
      ...review,
      scorecard: {
        ...review.scorecard,
        civics: {
          correct: 5,
          incorrect: 5,
          total: 10,
          accuracyPercent: 50,
          passAt: 12,
          thresholdReached: false,
        },
        english: { included: true, readingOutcome: null, writingOutcome: null },
      },
    };
    render(<InterviewReportCard {...makeProps()} review={notAdministeredReview} />);

    expect(screen.getByText('Reading practice: not administered')).toBeDefined();
    expect(screen.getByText('Writing practice: not administered')).toBeDefined();
  });

  it('offers the suggested focus without applying it until the learner asks', () => {
    const props = makeProps();
    render(<InterviewReportCard {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /Practice a focus/ }));

    expect(screen.getByText('Suggested focus')).toBeDefined();
    expect(screen.getByText('Rights and Responsibilities')).toBeDefined();
    expect(screen.getByRole('combobox')).toBeDefined();
    expect(props.onSaveDecision).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Use this focus' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    return waitFor(() => {
      expect(props.onSaveDecision).toHaveBeenCalledWith(
        'practice',
        'Rights and Responsibilities; Symbols',
      );
    });
  });

  it('defaults to All focus areas so the report has a complete goal', async () => {
    const props = makeProps();
    render(<InterviewReportCard {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /Study a focus/ }));
    expect(screen.getByText('All focus areas')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(props.onSaveDecision).toHaveBeenCalledWith('study', 'All focus areas');
    });
  });

  it('limits focus choices to three and saves the selected categories', async () => {
    const props = makeProps();
    render(<InterviewReportCard {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /Study a focus/ }));
    const categories = [
      'Principles of American Government',
      'System of Government',
      'Rights and Responsibilities',
      'Colonial Period and Independence',
    ];
    chooseFocus(categories[0]);
    chooseFocus(categories[1]);
    chooseFocus(categories[2]);
    fireEvent.focus(screen.getByRole('combobox'));
    expect(screen.getByText('3 of 3 selected')).toBeDefined();
    const blocked = screen.getByRole('option', { name: categories[3] }).querySelector('button');
    expect(blocked?.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(props.onSaveDecision).toHaveBeenCalledWith(
        'study',
        `${categories[0]}; ${categories[1]}; ${categories[2]}`,
      );
    });
  });

  it('returns to the choice cards with Back and discards unsaved focus edits', () => {
    const props = makeProps();
    render(<InterviewReportCard {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /Practice a focus/ }));
    chooseFocus('Symbols');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('button', { name: /Practice a focus/ })).toBeDefined();
    expect(props.onSaveDecision).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Practice a focus/ }));
    expect(screen.getByText('All focus areas')).toBeDefined();
  });

  it('does not offer question review or the detailed report from the scorecard', () => {
    render(<InterviewReportCard {...makeProps()} />);

    expect(screen.queryByRole('button', { name: /Review question-by-question/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open question review' })).toBeNull();
    expect(screen.queryByText('View the detailed report')).toBeNull();
    expect(screen.getByText('Question-by-question')).toBeDefined();
  });

  it('does not save a decision when the report is dismissed', () => {
    const props = makeProps();
    render(<InterviewReportCard {...props} />);

    fireEvent.click(screen.getByRole('button', { name: 'Close report' }));

    expect(props.onClose).toHaveBeenCalledOnce();
    expect(props.onSaveDecision).not.toHaveBeenCalled();
  });

  it('continues with the decision returned by Save before closing the report', async () => {
    const props = makeProps();
    const savedDecision = makeDecision('new_interview', null);
    props.onSaveDecision.mockResolvedValue(savedDecision);
    render(<InterviewReportCard {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /Begin another Interview Simulation/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(props.onContinueDecision).toHaveBeenCalledWith(savedDecision);
      expect(props.onClose).toHaveBeenCalledOnce();
    });
  });

  it('closes the report when a failed continuation succeeds on retry', async () => {
    const props = makeProps();
    const savedDecision = makeDecision('new_interview', null);
    props.onSaveDecision.mockResolvedValue(savedDecision);
    props.onContinueDecision = vi.fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    render(<InterviewReportCard {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /Begin another Interview Simulation/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(props.onClose).not.toHaveBeenCalled();

    fireEvent.click(retry);

    await waitFor(() => {
      expect(props.onContinueDecision).toHaveBeenCalledTimes(2);
      expect(props.onClose).toHaveBeenCalledOnce();
    });
  });

  it('offers Save and Back before committing finish-for-now', () => {
    render(<InterviewReportCard {...makeProps()} />);

    fireEvent.click(screen.getByRole('button', { name: /Save this as your next step and close the report/ }));

    expect(screen.getByRole('button', { name: 'Save' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Back' })).toBeDefined();
  });

  it('closes the report after finish-for-now is saved without continuing a session', async () => {
    const props = makeProps();
    render(<InterviewReportCard {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /Save this as your next step and close the report/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(props.onClose).toHaveBeenCalledOnce();
    });
    expect(props.onContinueDecision).not.toHaveBeenCalled();
  });

  it('hides the next-step section after the learner proceeds without saving a choice', () => {
    render(<InterviewReportCard {...makeProps()} showNextStep={false} />);

    expect(screen.queryByRole('heading', { name: /choose your next step/i })).toBeNull();
  });

  it('shows an existing decision without offering another immutable choice', () => {
    const props = makeProps();
    render(<InterviewReportCard {...props} decision={makeDecision('finish_for_now', null)} />);

    expect(screen.getByText(/You chose to finish for now/)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Practice a focus/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Study a focus/ })).toBeNull();
  });

  it('T17: focus moves to heading on open; Escape closes; focus returns to opener; close button present', () => {
    const opener = document.createElement('button');
    opener.textContent = 'Open report';
    document.body.appendChild(opener);
    opener.focus();

    const onClose = vi.fn();
    render(
      <InterviewReportCard {...makeProps()} onClose={onClose} />,
    );

    // Close button (lucide X) present and reachable
    const closeBtn = screen.getByRole('button', { name: 'Close report' });
    expect(closeBtn).toBeDefined();

    // Heading receives focus on open
    const heading = screen.getByRole('heading', { name: 'Interview Report' });
    expect(document.activeElement).toBe(heading);

    // Escape closes and returns focus to opener
    const sheet = screen.getByTestId('interview-report-card');
    fireEvent.keyDown(sheet, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(opener);

    document.body.removeChild(opener);
  });
});
