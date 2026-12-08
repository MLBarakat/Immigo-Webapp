import { ReactElement } from 'react';

export function ProfileQuestion({
  answers,
  onAnswer,
  openQuestion,
  setOpenQuestion,
  variant = 'onboarding',
}: {
  answers: import('./optionConfig').LearningGoalAnswers;
  onAnswer: (question: string, value: string) => void;
  openQuestion: import('./optionConfig').RequiredQuestionId | import('./optionConfig').OptionalQuestionId | null;
  setOpenQuestion: (question: import('./optionConfig').RequiredQuestionId | import('./optionConfig').OptionalQuestionId | null) => void;
  variant?: 'onboarding' | 'panel';
}): ReactElement {
  return (
    <div>
      Profile Question: {variant}
    </div>
  );
}