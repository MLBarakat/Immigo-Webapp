// @vitest-environment jsdom
// F-17: protects the Learning Goal question component.
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import i18n from '../../../i18n';
import { LearningGoalStep } from '../LearningGoalStep';
import type { LearningGoalAnswers } from '../optionConfig';
import type { OptionalQuestionId, RequiredQuestionId } from '../optionConfig';

type AnswerQuestionId = RequiredQuestionId | OptionalQuestionId;

interface HarnessProps {
  initialAnswers?: LearningGoalAnswers;
  onAnswer?: (question: AnswerQuestionId, value: string) => void;
}

function Harness({ initialAnswers = {}, onAnswer }: HarnessProps) {
  const [answers, setAnswers] = useState<LearningGoalAnswers>(initialAnswers);
  return (
    <LearningGoalStep
      answers={answers}
      onAnswer={(question, value) => {
        setAnswers((previous) => ({ ...previous, [question]: value }) as LearningGoalAnswers);
        onAnswer?.(question, value);
      }}
    />
  );
}

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('en-US');
});

describe('LearningGoalStep', () => {
  it('opens one required question at a time and lets the learner change an answer', () => {
    render(<Harness />);

    expect(screen.getByRole('heading', { name: "What's your main goal?" })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Pass my upcoming interview' }));

    expect(screen.getByRole('heading', { name: 'When is your interview?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change Main goal' }));

    expect(screen.getByRole('heading', { name: "What's your main goal?" })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'When is your interview?' })).toBeNull();
  });

  it('summarizes each answered question and reports every answer', () => {
    const onAnswer = vi.fn();
    render(<Harness onAnswer={onAnswer} />);

    fireEvent.click(screen.getByRole('radio', { name: 'Pass my upcoming interview' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Within a month' }));

    expect(onAnswer).toHaveBeenNthCalledWith(1, 'goal', 'pass_interview');
    expect(onAnswer).toHaveBeenNthCalledWith(2, 'timing', 'within_1_month');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('2');
    expect(screen.getByRole('button', { name: 'Change Main goal' })).toBeTruthy();
  });

  it('marks the chosen option when a question is reopened', () => {
    render(<Harness initialAnswers={{ goal: 'learn_civics' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Change Main goal' }));

    expect(screen.getByRole('radio', { name: 'Learn the civics questions' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'Pass my upcoming interview' }).getAttribute('aria-checked')).toBe('false');
  });

  it('renders the optional questions as labelled drop-down lists', () => {
    render(<Harness />);

    const filing = screen.getByLabelText('N-400 Filing Date') as HTMLSelectElement;
    const exception = screen.getByLabelText('Application Exceptions') as HTMLSelectElement;
    expect(filing.tagName).toBe('SELECT');
    expect(exception.tagName).toBe('SELECT');
    expect(filing.value).toBe('');
    expect(Array.from(filing.options).map(option => option.textContent)).toEqual([
      'Select an option',
      'Before Oct 20, 2025',
      'On or after Oct 20, 2025',
      "I haven't filed yet",
      "I'm not sure",
    ]);
    expect(Array.from(exception.options).map(option => option.value)).toEqual([
      '',
      'exception_50_20',
      'exception_55_15',
      'special_65_20',
      'none',
    ]);
  });

  it('shows the regulated filing insight without rendering its source key', () => {
    const onAnswer = vi.fn();
    render(<Harness onAnswer={onAnswer} />);
    fireEvent.change(screen.getByLabelText('N-400 Filing Date'), { target: { value: 'before_2025_10_20' } });

    expect(onAnswer).toHaveBeenCalledWith('filing', 'before_2025_10_20');
    const insight = screen.getByRole('status');
    expect(insight.textContent).toContain('2008 civics test');
    expect(insight.textContent).toContain('Check your USCIS notices for your situation.');
    expect(insight.textContent).not.toContain('https://');
  });

  it('reports an exception choice and its insight under Arabic RTL', async () => {
    await i18n.changeLanguage('ar-SA');
    const onAnswer = vi.fn();
    render(<Harness onAnswer={onAnswer} />);
    const exception = screen.getByTestId('optional-exception') as HTMLSelectElement;
    fireEvent.change(exception, { target: { value: 'special_65_20' } });

    expect(onAnswer).toHaveBeenCalledWith('exception', 'special_65_20');
    expect(exception.value).toBe('special_65_20');
    expect(screen.getByRole('status')).toBeTruthy();
  });
});
