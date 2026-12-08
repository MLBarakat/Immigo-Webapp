import { ReactElement } from 'react';
import { ProfileQuestion } from './ProfileQuestion';
import { LearningGoalAnswers } from './optionConfig';

export function LearningGoalStep({
  answers,
  onAnswer,
  variant = 'onboarding',
}: {
  answers: LearningGoalAnswers;
  onAnswer: (question: string, value: string) => void;
  variant?: 'onboarding' | 'panel';
}): ReactElement {
  return (
    <ProfileQuestion
      answers={answers}
      onAnswer={onAnswer}
      openQuestion={undefined as import('./optionConfig').RequiredQuestionId | import('./optionConfig').OptionalQuestionId | null}
      setOpenQuestion={() => {}}
      variant={variant}
    />
  );
}