// @vitest-environment jsdom
// F-17 PR-G1: protects the unwired Learning Goal question component.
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
  onContinue?: () => void;
}

function Harness({ initialAnswers = {}, onAnswer, onContinue }: HarnessProps) {
  const [answers, setAnswers] = useState<LearningGoalAnswers>(initialAnswers);
  return (
    <LearningGoalStep
      answers={answers}
      onAnswer={(question, value) => {
        setAnswers((previous) => ({ ...previous, [question]: value }) as LearningGoalAnswers);
        onAnswer?.(question, value);
      }}
      onContinue={onContinue}
    />
  );
}

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('en-US');
});

describe('LearningGoalStep (PR-G1)', () => {
  it('opens one required question at a time and lets the learner change an answer', () => {
    render(<Harness />);

    expect(screen.getByRole('heading', { name: "What's your main goal?" })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Pass my upcoming interview' }));

    expect(screen.getByRole('heading', { name: 'When is your interview?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change Main goal' }));

    expect(screen.getByRole('heading', { name: "What's your main goal?" })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'When is your interview?' })).toBeNull();
  });

  it('gates Continue on the four required answers', () => {
    const onContinue = vi.fn();
    render(<Harness onContinue={onContinue} />);

    const continueButton = screen.getByRole('button', { name: 'Continue' });
    expect((continueButton as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('radio', { name: 'Pass my upcoming interview' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Within a month' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Almost none yet' }));
    fireEvent.click(screen.getByRole('radio', { name: "I'm just starting" }));

    expect((continueButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(continueButton);
    expect(onContinue).toHaveBeenCalledOnce();
  });

  it('shows the regulated filing insight without rendering its source key', () => {
    render(<Harness />);
    fireEvent.click(screen.getByTestId('optional-filing'));
    fireEvent.click(screen.getByRole('radio', { name: 'Before Oct 20, 2025' }));

    const insight = screen.getByRole('status');
    expect(insight.textContent).toContain('2008 civics test');
    expect(insight.textContent).toContain('Check your USCIS notices for your situation.');
    expect(insight.textContent).not.toContain('https://');
  });

  it('keeps exception badges in LTR digits under Arabic RTL', async () => {
    await i18n.changeLanguage('ar-SA');
    render(<Harness />);
    fireEvent.click(screen.getByTestId('optional-exception'));
    fireEvent.click(screen.getByRole('radio', { name: /65\/20/ }));

    expect(screen.getByText('65/20', { selector: 'span[dir="ltr"]' }).getAttribute('dir')).toBe('ltr');
    expect(screen.getByRole('status')).toBeTruthy();
  });
});
