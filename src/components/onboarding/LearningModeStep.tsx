import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { SimulationMode } from '../../context/conversationContextTypes';
import type { RecommendationPlanResponse } from '../../services/apiClient';
import { recommendedModeFromPlan } from '../../utils/recommendationActions';
import { OnboardingIcon } from './icons';
import { OptionGlyph } from './OptionGlyph';
import { handleRadioGroupKeys } from './radioGroupKeys';
import { safeReasonParams } from '../../utils/reasonParams';
import {
  MODE_OPTIONS,
  OPTIONAL_QUESTIONS,
  REQUIRED_QUESTIONS,
  type LearningGoalAnswers,
} from './optionConfig';

// F-17: Step 3 renders only server-owned facts. The client never invents a reason, a
// recommendation label or a readiness claim when the plan is absent; the learner can
// always pick any mode.

export interface LearningModeStepProps {
  plan: RecommendationPlanResponse | null;
  loading: boolean;
  loadError: string | null;
  answers: LearningGoalAnswers;
  selectedMode: SimulationMode | null;
  onSelectMode: (mode: SimulationMode) => void;
  onDismissEnglishNote?: () => void;
}

export function LearningModeStep({
  plan,
  loading,
  loadError,
  answers,
  selectedMode,
  onSelectMode,
  onDismissEnglishNote,
}: LearningModeStepProps): ReactElement {
  const { t, i18n } = useTranslation();
  const { t: tConversation } = useTranslation('conversation');
  const noteId = useId();
  const isRtl = i18n.language === 'ar-SA';
  const [dismissedNoteFor, setDismissedNoteFor] = useState<string | undefined>(undefined);

  const hasPlan = plan !== null && !loadError;
  const recommendedMode = hasPlan ? recommendedModeFromPlan(plan) : null;
  const reason = hasPlan ? plan.plan.primary.reasons?.[0] : undefined;
  const exemptingAnswer = answers.exception !== undefined && answers.exception !== 'none';
  const showEnglishNote = exemptingAnswer && dismissedNoteFor !== answers.exception;

  const chips: string[] = [];
  for (const question of [...REQUIRED_QUESTIONS, ...OPTIONAL_QUESTIONS]) {
    const option = question.options.find((candidate) => candidate.value === answers[question.id]);
    if (option) chips.push(t(option.labelKey));
  }

  const tabStopMode = selectedMode ?? MODE_OPTIONS[0].value;

  return (
    <div className="flex flex-col gap-3 px-5 pt-1">
      {showEnglishNote && (
        <div id={noteId} role="status" className="flex items-start justify-between gap-3 rounded-xl border-s-4 border-green-600 bg-[#F0F8F3] px-3 py-2 text-[0.84rem] font-semibold leading-snug text-[#173A26]">
          <span>{t('onboarding.mode.englishNote')}</span>
          <button
            type="button"
            aria-label={t('onboarding.mode.dismiss')}
            onClick={() => {
              setDismissedNoteFor(answers.exception);
              onDismissEnglishNote?.();
            }}
            className="min-h-11 min-w-11 shrink-0 rounded text-art-blue-600 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-art-blue-600"
          >
            {t('onboarding.mode.dismiss')}
          </button>
        </div>
      )}

      {reason && (
        <section aria-label={t('onboarding.mode.basedOn')} className="rounded-2xl border border-[#DCE6F7] bg-[#F2F6FD] p-3">
          <div className="flex items-start gap-2.5">
            <OnboardingIcon icon="bulb" className="mt-0.5 h-[1.3rem] w-[1.3rem] shrink-0 text-[#B7791F]" />
            <p className="text-[0.9rem] font-semibold leading-snug text-[#1F2A5C]">
              {tConversation(`recommendation.reason.${reason.code}`, safeReasonParams(reason.params))}
            </p>
          </div>
          {chips.length > 0 && (
            <div className="mt-2.5">
              <p className="text-[0.72rem] font-extrabold uppercase tracking-wider text-slate-500">{t('onboarding.mode.basedOn')}</p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {chips.map((label) => (
                  <li key={label} className="rounded-full border border-[#DCE3EE] bg-white px-2 py-0.5 text-[0.72rem] font-bold text-slate-700">
                    {label}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {loading && <div role="status" aria-label={t('onboarding.mode.loading')} className="h-20 animate-pulse rounded-2xl bg-[#EEF2F8]" />}
      {loadError && <p role="alert" className="text-[0.88rem] font-semibold text-art-red-700">{t('onboarding.mode.loadError')}</p>}

      <div role="radiogroup" aria-label={t('onboarding.mode.header')} onKeyDown={(event) => handleRadioGroupKeys(event, isRtl)} tabIndex={0} className="flex flex-col gap-2.5">
        {MODE_OPTIONS.map((option) => {
          const mode = option.value;
          const isSelected = selectedMode === mode;
          return (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={isSelected}
              tabIndex={mode === tabStopMode ? 0 : -1}
              onClick={() => onSelectMode(mode)}
              className={`flex items-center gap-3 rounded-2xl p-3 text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-art-blue-600 ${
                isSelected ? 'border-2 border-art-blue-600 bg-art-blue-50' : 'border-[1.5px] border-[#E7EAF0] bg-white hover:border-art-blue-300'
              }`}
            >
              <span aria-hidden="true" className={`grid h-[3.25rem] w-[3.25rem] shrink-0 place-items-center rounded-2xl text-art-blue-800 ${isSelected ? 'bg-[#F4F8FF]' : 'bg-[#F1F4F9]'}`}>
                <OptionGlyph option={option} iconClassName="h-[2.1rem] w-[2.1rem]" />
              </span>
              <span className="min-w-0 flex-1">
                {recommendedMode === mode && (
                  <span className="mb-1 inline-block rounded-lg bg-[#DCE8FB] px-2 py-0.5 text-[0.72rem] font-bold text-[#14388F]">
                    {t('onboarding.mode.recommendedPill')}
                  </span>
                )}
                <span className="block text-[1.1rem] font-extrabold leading-tight tracking-tight">{t(option.labelKey)}</span>
                <span className="mt-1 block text-[0.83rem] font-medium leading-[1.4] text-gray-700">{t(option.descriptionKey ?? '')}</span>
                {mode === 'standard' && (
                  <span className="mt-1 block text-[0.83rem] font-semibold leading-[1.4] text-art-blue-800">
                    {t('onboarding.mode.standardDetail')}
                  </span>
                )}
              </span>
              <span
                aria-hidden="true"
                className={`grid h-[1.6rem] w-[1.6rem] shrink-0 place-items-center rounded-full border-2 bg-white ${
                  isSelected ? 'border-art-blue-600 after:h-[0.8rem] after:w-[0.8rem] after:rounded-full after:bg-art-blue-600' : 'border-[#C8D0DC]'
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
