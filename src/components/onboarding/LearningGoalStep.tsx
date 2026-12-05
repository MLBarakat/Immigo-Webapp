import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { OptionGlyph } from './OptionGlyph';
import { handleRadioGroupKeys } from './radioGroupKeys';
import {
  OPTIONAL_QUESTIONS,
  REQUIRED_QUESTIONS,
  countRequiredAnswers,
  type LearningGoalAnswers,
  type OnboardingOption,
  type OptionalQuestionId,
  type RequiredQuestionId,
} from './optionConfig';

// F-17: Step 2. One required question is open at a time; answered questions collapse into
// a summary row the learner can reopen. The caller owns answers and persistence, and the
// title and primary action live in the modal's header and footer.

type AnswerQuestionId = RequiredQuestionId | OptionalQuestionId;

export interface LearningGoalStepProps {
  answers: LearningGoalAnswers;
  onAnswer: (question: AnswerQuestionId, value: string) => void;
  /** 'onboarding' (default) keeps the guided one-question-at-a-time flow;
   *  'panel' renders the compact right-panel editor: no intro, no progress
   *  counter, and every question's selection box is immediately available. */
  variant?: 'onboarding' | 'panel';
}

function findOption(options: readonly OnboardingOption[], value: string | undefined): OnboardingOption | undefined {
  return value === undefined ? undefined : options.find((option) => option.value === value);
}

function firstUnanswered(answers: LearningGoalAnswers): RequiredQuestionId | null {
  return REQUIRED_QUESTIONS.find((question) => answers[question.id] === undefined)?.id ?? null;
}

const RADIO_DOT = 'grid h-[1.15rem] w-[1.15rem] shrink-0 place-items-center rounded-full border-2 bg-white';
const FOCUS_RING = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-art-blue-600';

function RadioDot({ selected, className = '' }: { selected: boolean; className?: string }): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={`${RADIO_DOT} ${className} ${selected ? 'border-art-blue-600 after:h-[0.55rem] after:w-[0.55rem] after:rounded-full after:bg-art-blue-600' : 'border-[#C8D0DC]'}`}
    />
  );
}

export function LearningGoalStep({ answers, onAnswer, variant = 'onboarding' }: LearningGoalStepProps): ReactElement {
  const { t, i18n } = useTranslation();
  const optionalTitleId = useId();
  const isRtl = i18n.language === 'ar-SA';
  const isPanel = variant === 'panel';
  const [openRequired, setOpenRequired] = useState<RequiredQuestionId | null>(() => firstUnanswered(answers));
  const [openOptional, setOpenOptional] = useState<OptionalQuestionId | null>(null);
  const answeredCount = countRequiredAnswers(answers);

  function chooseRequired(questionId: RequiredQuestionId, option: OnboardingOption): void {
    onAnswer(questionId, option.value);
    setOpenRequired(firstUnanswered({ ...answers, [questionId]: option.value } as LearningGoalAnswers));
  }

  const progressLabel = t('onboarding.goal.progress', { answered: answeredCount, total: REQUIRED_QUESTIONS.length });

  return (
    <div className={isPanel ? 'px-1 pt-1' : 'px-5 pt-1'}>
      {!isPanel && (
        <p className="text-[0.98rem] font-medium leading-[1.42] text-[#1F2A5C]">{t('onboarding.goal.intro')}</p>
      )}
      {!isPanel && (
        <div className="mt-3 flex items-center gap-2.5">
          <div
            role="progressbar"
            aria-label={progressLabel}
            aria-valuemin={0}
            aria-valuemax={REQUIRED_QUESTIONS.length}
            aria-valuenow={answeredCount}
            className="grid flex-1 grid-cols-4 gap-1"
          >
            {REQUIRED_QUESTIONS.map((question) => (
              <span key={question.id} className={`h-1.5 rounded-full ${answers[question.id] !== undefined ? 'bg-green-600' : 'bg-[#E3E8F0]'}`} />
            ))}
          </div>
          <span className="whitespace-nowrap text-[0.8rem] font-bold text-slate-600">{progressLabel}</span>
        </div>
      )}

      <div className="mt-3.5 flex flex-col gap-2.5">
        {REQUIRED_QUESTIONS.map((question, index) => {
          const selected = findOption(question.options, answers[question.id]);

          if (isPanel || openRequired === question.id) {
            return (
              <section key={question.id} className="rounded-2xl border-[1.5px] border-[#D6E2F5] bg-white p-3.5 shadow-[0_6px_18px_rgba(30,58,138,0.07)]">
                <div className="mb-3 flex items-center gap-2.5">
                  <span aria-hidden="true" className="grid h-[1.6rem] w-[1.6rem] shrink-0 place-items-center rounded-full bg-art-blue-800 text-[0.8rem] font-extrabold text-white">
                    {index + 1}
                  </span>
                  <h2 className="text-[1.05rem] font-extrabold leading-tight tracking-tight">{t(question.textKey)}</h2>
                </div>
                <div role="radiogroup" aria-label={t(question.textKey)} onKeyDown={(event) => handleRadioGroupKeys(event, isRtl)} className="grid grid-cols-2 gap-2.5">
                  {question.options.map((option, optionIndex) => {
                    const isSelected = selected?.value === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        tabIndex={isSelected || (selected === undefined && optionIndex === 0) ? 0 : -1}
                        onClick={() => chooseRequired(question.id, option)}
                        className={`relative flex min-h-[6.4rem] flex-col items-start gap-2 rounded-xl border p-2.5 text-start ${FOCUS_RING} ${
                          isSelected ? 'border-2 border-art-blue-600 bg-art-blue-50' : 'border-[#E5E9F0] bg-[#FBFCFE] hover:border-art-blue-300'
                        }`}
                      >
                        <RadioDot selected={isSelected} className="absolute end-2.5 top-2.5" />
                        <span className={`grid h-[2.45rem] w-[2.45rem] place-items-center rounded-xl text-art-blue-800 ${isSelected ? 'bg-white' : 'bg-[#EEF2F8]'}`}>
                          <OptionGlyph option={option} iconClassName="h-[1.6rem] w-[1.6rem]" />
                        </span>
                        <span className="pe-5 text-[0.86rem] font-bold leading-[1.28]">{t(option.labelKey)}</span>
                      </button>
                    );
                  })}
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
                className={`flex min-h-14 items-center gap-2.5 rounded-2xl border border-[#E3EAF5] bg-[#F5F8FD] p-2.5 text-start ${FOCUS_RING}`}
              >
                <span aria-hidden="true" className="grid h-[2.2rem] w-[2.2rem] shrink-0 place-items-center rounded-lg bg-white text-art-blue-800">
                  <OptionGlyph option={selected} iconClassName="h-[1.4rem] w-[1.4rem]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.72rem] font-bold text-slate-500">{t(question.shortKey)}</span>
                  <span className="block text-[0.92rem] font-bold leading-tight">{t(selected.labelKey)}</span>
                </span>
                <span aria-hidden="true" className="text-[0.8rem] font-bold text-art-blue-600 underline underline-offset-2">{t('onboarding.goal.change')}</span>
              </button>
            );
          }

          return (
            <button
              key={question.id}
              type="button"
              onClick={() => setOpenRequired(question.id)}
              className={`flex min-h-12 items-center gap-2.5 rounded-2xl border-[1.5px] border-dashed border-[#D9E0EA] p-3 text-start ${FOCUS_RING}`}
            >
              <span aria-hidden="true" className="grid h-[1.6rem] w-[1.6rem] shrink-0 place-items-center rounded-full bg-[#E8EDF4] text-[0.8rem] font-extrabold text-slate-500">
                {index + 1}
              </span>
              <span className="text-[0.95rem] font-bold text-slate-500">{t(question.shortKey)}</span>
            </button>
          );
        })}
      </div>

      <section aria-labelledby={optionalTitleId} className="mt-3.5 rounded-2xl border-[1.5px] border-[#E1E8F2] bg-white p-3.5">
        <span className="inline-block rounded bg-[#FFF4D6] px-1.5 py-0.5 text-[0.68rem] font-extrabold uppercase tracking-wider text-[#6B5300]">
          {t('onboarding.goal.optional.badge')}
        </span>
        <h2 id={optionalTitleId} className="mt-1 text-[0.95rem] font-extrabold leading-tight">{t('onboarding.goal.optional.title')}</h2>
        <p className="mt-0.5 text-[0.8rem] leading-snug text-slate-500">{t('onboarding.goal.optional.subtitle')}</p>

        <div className="mt-2.5 flex flex-col gap-2">
          {OPTIONAL_QUESTIONS.map((question) => {
            const selected = findOption(question.options, answers[question.id]);
            const expanded = openOptional === question.id;
            return (
              <div key={question.id}>
                <button
                  type="button"
                  data-testid={`optional-${question.id}`}
                  aria-expanded={expanded}
                  onClick={() => setOpenOptional(expanded ? null : question.id)}
                  className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-[#E5E9F0] bg-[#FBFCFE] px-2.5 text-start ${FOCUS_RING}`}
                >
                  {selected && (
                    <span aria-hidden="true" className="grid h-[2.1rem] shrink-0 place-items-center text-art-blue-800">
                      <OptionGlyph option={selected} iconClassName="h-[1.4rem] w-[1.4rem]" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.72rem] font-bold text-slate-500">{t(question.shortKey)}</span>
                    {selected && <span className="block text-[0.88rem] font-bold leading-tight">{t(selected.labelKey)}</span>}
                  </span>
                  <span aria-hidden="true" className="text-[0.8rem] font-bold text-art-blue-600 underline underline-offset-2">
                    {selected ? t('onboarding.goal.change') : ''}
                  </span>
                </button>

                {expanded && (
                  <div role="radiogroup" aria-label={t(question.textKey)} onKeyDown={(event) => handleRadioGroupKeys(event, isRtl)} className="mt-2 flex flex-col gap-1.5">
                    {question.options.map((option, optionIndex) => {
                      const isSelected = selected?.value === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          tabIndex={isSelected || (selected === undefined && optionIndex === 0) ? 0 : -1}
                          onClick={() => onAnswer(question.id, option.value)}
                          className={`flex min-h-12 items-center gap-2.5 rounded-xl border p-2.5 text-start ${FOCUS_RING} ${
                            isSelected ? 'border-2 border-art-blue-600 bg-art-blue-50' : 'border-[#E5E9F0] bg-[#FBFCFE] hover:border-art-blue-300'
                          }`}
                        >
                          <span className={`grid min-h-[2.1rem] min-w-[2.1rem] shrink-0 place-items-center rounded-lg text-art-blue-800 ${option.badge !== undefined ? '' : isSelected ? 'bg-white' : 'bg-[#EEF2F8]'}`}>
                            <OptionGlyph option={option} iconClassName="h-[1.4rem] w-[1.4rem]" />
                          </span>
                          <span className="flex-1 text-[0.88rem] font-bold leading-snug">{t(option.labelKey)}</span>
                          <RadioDot selected={isSelected} />
                        </button>
                      );
                    })}
                  </div>
                )}

                {selected?.insightKey && (
                  <p role="status" className="mt-2 rounded-lg border-s-4 border-green-600 bg-[#F0F8F3] px-3 py-2 text-[0.84rem] font-semibold leading-snug text-[#173A26]">
                    {t(selected.insightKey)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
