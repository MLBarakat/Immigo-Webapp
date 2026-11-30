import { useId, useState, type KeyboardEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { OnboardingIcon, type OnboardingIconId } from './icons';
import {
  OPTIONAL_QUESTIONS,
  REQUIRED_QUESTIONS,
  countRequiredAnswers,
  type LearningGoalAnswers,
  type OptionalQuestionId,
  type RequiredQuestionId,
} from './optionConfig';

// F-17 PR-G1: the Learning Goal question component. It is deliberately not
// wired to persistence or the wizard; the caller owns answers and callbacks.

type AnswerQuestionId = RequiredQuestionId | OptionalQuestionId;

interface DisplayOption {
  value: string;
  labelKey: string;
  icon: OnboardingIconId;
  badge?: string;
  insightKey?: string;
}

export interface LearningGoalStepProps {
  answers: LearningGoalAnswers;
  onAnswer: (question: AnswerQuestionId, value: string) => void;
  onContinue?: () => void;
  /** PR-G2 wiring keeps the primary action in the pinned wizard footer. */
  showContinue?: boolean;
}

function toDisplayOptions(options: readonly DisplayOption[]): readonly DisplayOption[] {
  return options;
}

function findOption(options: readonly DisplayOption[], value: string | undefined): DisplayOption | undefined {
  return value === undefined ? undefined : options.find((option) => option.value === value);
}

function firstUnanswered(answers: LearningGoalAnswers): RequiredQuestionId | null {
  return REQUIRED_QUESTIONS.find((question) => answers[question.id] === undefined)?.id ?? null;
}

export function LearningGoalStep({ answers, onAnswer, onContinue, showContinue = true }: LearningGoalStepProps): ReactElement {
  const { t, i18n } = useTranslation();
  const optionalTitleId = useId();
  const isRtl = i18n.language === 'ar-SA';
  const [openRequired, setOpenRequired] = useState<RequiredQuestionId | null>(() => firstUnanswered(answers));
  const [openOptional, setOpenOptional] = useState<OptionalQuestionId | null>(null);

  const answeredCount = countRequiredAnswers(answers);
  const complete = answeredCount === REQUIRED_QUESTIONS.length;

  function chooseRequired(questionId: RequiredQuestionId, option: DisplayOption): void {
    onAnswer(questionId, option.value);
    const nextAnswers: LearningGoalAnswers = { ...answers, [questionId]: option.value };
    setOpenRequired(firstUnanswered(nextAnswers));
  }

  function chooseOptional(questionId: OptionalQuestionId, option: DisplayOption): void {
    onAnswer(questionId, option.value);
  }

  function handleRadioKeys(event: KeyboardEvent<HTMLDivElement>): void {
    const forward = event.key === 'ArrowDown' || (event.key === 'ArrowRight' && !isRtl)
      || (event.key === 'ArrowLeft' && isRtl);
    const backward = event.key === 'ArrowUp' || (event.key === 'ArrowLeft' && !isRtl)
      || (event.key === 'ArrowRight' && isRtl);
    if (!forward && !backward) return;
    event.preventDefault();
    const radios = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
    if (radios.length === 0) return;
    const current = radios.findIndex((radio) => radio === document.activeElement);
    const step = backward ? -1 : 1;
    radios[(current + step + radios.length) % radios.length]?.focus();
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-balance">{t('onboarding.goal.header')}</h1>
        <p className="mt-1 text-base text-immigo-gray-700 dark:text-gray-300">{t('onboarding.goal.intro')}</p>
        <div
          role="progressbar"
          aria-label={t('onboarding.goal.progress', { answered: answeredCount, total: REQUIRED_QUESTIONS.length })}
          aria-valuemin={0}
          aria-valuemax={REQUIRED_QUESTIONS.length}
          aria-valuenow={answeredCount}
          className="mt-4 flex gap-1"
        >
          {REQUIRED_QUESTIONS.map((question) => (
            <span
              key={question.id}
              className={`h-1.5 flex-1 rounded-full ${answers[question.id] !== undefined ? 'bg-green-700' : 'bg-immigo-gray-200 dark:bg-gray-700'}`}
            />
          ))}
        </div>
        <p className="mt-2 text-sm text-immigo-gray-600 dark:text-gray-400">
          {t('onboarding.goal.progress', { answered: answeredCount, total: REQUIRED_QUESTIONS.length })}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {REQUIRED_QUESTIONS.map((question, index) => {
          const options = toDisplayOptions(question.options);
          const selected = findOption(options, answers[question.id]);
          const expanded = openRequired === question.id;

          if (expanded) {
            return (
              <section key={question.id} className="rounded-xl border border-immigo-gray-200 p-4 dark:border-gray-700">
                <h2 className="text-lg font-semibold">{t(question.textKey)}</h2>
                <div
                  role="radiogroup"
                  aria-label={t(question.textKey)}
                  onKeyDown={handleRadioKeys}
                  className="mt-3 grid grid-cols-2 gap-2"
                >
                  {options.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected?.value === option.value}
                      tabIndex={selected?.value === option.value || (selected === undefined && option === options[0]) ? 0 : -1}
                      onClick={() => chooseRequired(question.id, option)}
                      className="flex min-h-16 items-center gap-2 rounded-lg border border-immigo-gray-200 p-3 text-start hover:border-green-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700 dark:border-gray-700"
                    >
                      <OnboardingIcon icon={option.icon} className="h-5 w-5 shrink-0" />
                      <span>{t(option.labelKey)}</span>
                    </button>
                  ))}
                </div>
              </section>
            );
          }

          if (selected) {
            return (
              <button
                key={question.id}
                type="button"
                onClick={() => setOpenRequired(question.id)}
                aria-label={`${t('onboarding.goal.change')} ${t(question.shortKey)}`}
                className="flex min-h-14 items-center gap-3 rounded-lg border border-immigo-gray-200 p-3 text-start dark:border-gray-700"
              >
                <OnboardingIcon icon={selected.icon} className="h-5 w-5 shrink-0" />
                <span className="font-medium">{t(question.shortKey)}</span>
                <span className="text-immigo-gray-600 dark:text-gray-400">{t(selected.labelKey)}</span>
                <span className="ms-auto text-art-blue-700 underline dark:text-art-blue-300">
                  {t('onboarding.goal.change')}
                </span>
              </button>
            );
          }

          return (
            <button
              key={question.id}
              type="button"
              onClick={() => setOpenRequired(question.id)}
              className="flex min-h-14 items-center gap-3 rounded-lg border border-dashed border-immigo-gray-300 p-3 text-start dark:border-gray-600"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-immigo-gray-100 text-sm dark:bg-gray-800">
                {index + 1}
              </span>
              <span className="font-medium">{t(question.shortKey)}</span>
            </button>
          );
        })}
      </div>

      <section aria-labelledby={optionalTitleId} className="rounded-xl border border-immigo-gray-200 p-4 dark:border-gray-700">
        <span className="rounded-full bg-immigo-gray-100 px-2 py-0.5 text-xs font-semibold dark:bg-gray-800">
          {t('onboarding.goal.optional.badge')}
        </span>
        <h2 id={optionalTitleId} className="mt-2 text-lg font-semibold">
          {t('onboarding.goal.optional.title')}
        </h2>
        <p className="mt-1 text-sm text-immigo-gray-600 dark:text-gray-400">
          {t('onboarding.goal.optional.subtitle')}
        </p>

        <div className="mt-3 flex flex-col gap-3">
          {OPTIONAL_QUESTIONS.map((question) => {
            const options = toDisplayOptions(question.options);
            const selected = findOption(options, answers[question.id]);
            const expanded = openOptional === question.id;
            return (
              <div key={question.id}>
                <button
                  type="button"
                  data-testid={`optional-${question.id}`}
                  aria-expanded={expanded}
                  onClick={() => setOpenOptional(expanded ? null : question.id)}
                  className="flex min-h-11 w-full items-center gap-2 text-start"
                >
                  <OnboardingIcon icon={selected?.icon ?? 'help'} className="h-4 w-4 shrink-0" />
                  <span className="font-medium">{t(question.shortKey)}</span>
                  {selected && (
                    <span className="text-immigo-gray-600 dark:text-gray-400">{t(selected.labelKey)}</span>
                  )}
                </button>

                {expanded && (
                  <div
                    role="radiogroup"
                    aria-label={t(question.textKey)}
                    onKeyDown={handleRadioKeys}
                    className="mt-2 flex flex-col gap-1"
                  >
                    {options.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={selected?.value === option.value}
                        tabIndex={selected?.value === option.value || (selected === undefined && option === options[0]) ? 0 : -1}
                        onClick={() => chooseOptional(question.id, option)}
                        className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-start hover:bg-immigo-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700 dark:hover:bg-gray-800"
                      >
                        <OnboardingIcon icon={option.icon} className="h-4 w-4 shrink-0" />
                        <span>{t(option.labelKey)}</span>
                        {option.badge && (
                          <span dir="ltr" className="rounded bg-immigo-gray-100 px-1 font-mono text-xs dark:bg-gray-800">
                            {option.badge}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {selected?.insightKey && (
                  <p role="status" className="mt-2 rounded-lg bg-green-50 p-3 text-sm dark:bg-green-950/40">
                    {t(selected.insightKey)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {showContinue && (
        <button
          type="button"
          disabled={!complete}
          onClick={onContinue}
          className="min-h-12 w-full rounded-xl bg-green-700 px-4 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t('onboarding.goal.continue')}
        </button>
      )}
    </div>
  );
}
