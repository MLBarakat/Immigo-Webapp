import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { RecommendationPlanResponse } from '../../services/apiClient';
import type { SimulationMode } from '../../context/conversationContextTypes';
import { OnboardingIcon } from './icons';
import {
  MODE_OPTIONS,
  OPTIONAL_QUESTIONS,
  REQUIRED_QUESTIONS,
  type LearningGoalAnswers,
} from './optionConfig';

// F-17 PR-G2: Step 3 renders only server-owned facts. The client never invents
// a reason, a recommendation label or a readiness claim when the plan is absent.

export interface LearningModeStepProps {
  plan: RecommendationPlanResponse | null;
  loading: boolean;
  loadError: string | null;
  answers: LearningGoalAnswers;
  selectedMode: SimulationMode | null;
  onSelectMode: (mode: SimulationMode) => void;
  onDismissEnglishNote?: () => void;
}

function isSimulationMode(value: unknown): value is SimulationMode {
  return value === 'standard' || value === 'practice' || value === 'study';
}

function recommendedModeFromPlan(plan: RecommendationPlanResponse | null): SimulationMode | null {
  const primary = plan?.plan.primary;
  return primary?.type === 'start_mode' && isSimulationMode(primary.params.mode)
    ? primary.params.mode
    : null;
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
  const { t } = useTranslation();
  const { t: tConversation } = useTranslation('conversation');
  const noteId = useId();
  const [dismissedNoteFor, setDismissedNoteFor] = useState<string | undefined>(undefined);
  const recommendedMode = recommendedModeFromPlan(plan);
  const reason = plan?.plan.primary.reasons?.[0];
  const hasPlan = plan !== null && !loadError;
  const exemptingAnswer = answers.exception !== undefined
    && answers.exception !== 'none';
  const englishNoteDismissed = dismissedNoteFor === answers.exception;

  const chips: string[] = [];
  for (const question of [...REQUIRED_QUESTIONS, ...OPTIONAL_QUESTIONS]) {
    const value = answers[question.id];
    if (value === undefined) continue;
    const option = question.options.find((candidate) => candidate.value === value);
    if (option) chips.push(t(option.labelKey));
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold text-balance">{t('onboarding.mode.header')}</h1>

      {exemptingAnswer && !englishNoteDismissed && (
        <div
          id={noteId}
          role="status"
          className="flex items-start justify-between gap-3 rounded-lg bg-green-50 p-3 text-sm dark:bg-green-950/40"
        >
          <span>{t('onboarding.mode.englishNote')}</span>
          <button
            type="button"
            aria-label={t('onboarding.mode.dismiss')}
            onClick={() => {
              setDismissedNoteFor(answers.exception);
              onDismissEnglishNote?.();
            }}
            className="min-h-11 min-w-11 shrink-0 rounded text-art-blue-700 underline dark:text-art-blue-300"
          >
            {t('onboarding.mode.dismiss')}
          </button>
        </div>
      )}

      {hasPlan && reason && (
        <section
          aria-label={t('onboarding.mode.basedOn')}
          className="rounded-xl border border-green-200 bg-green-50 p-4 dark:border-green-900/40 dark:bg-green-950/30"
        >
          <OnboardingIcon icon="bulb" className="mb-2 h-5 w-5 text-green-700 dark:text-green-300" />
          <p className="text-sm font-medium text-deep-navy dark:text-white">
            {tConversation(`recommendation.reason.${reason.code}`, reason.params as Record<string, string | number>)}
          </p>
          {chips.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase text-immigo-gray-600 dark:text-gray-400">
                {t('onboarding.mode.basedOn')}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {chips.map((label) => (
                  <span
                    key={label}
                    className="rounded-full bg-white px-2 py-1 text-xs text-immigo-gray-700 dark:bg-gray-800 dark:text-gray-200"
                  >
                    {label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {loading && (
        <div
          role="status"
          aria-label={t('onboarding.mode.loading')}
          className="h-20 animate-pulse rounded-xl bg-immigo-gray-100 dark:bg-gray-800"
        />
      )}

      {loadError && (
        <p role="alert" className="text-sm text-art-red-700 dark:text-art-red-300">
          {t('onboarding.mode.loadError')}
        </p>
      )}

      <div
        role="radiogroup"
        aria-label={t('onboarding.mode.header')}
        className="flex flex-col gap-3"
      >
        {MODE_OPTIONS.map((option) => {
          const mode = option.value;
          const isSelected = selectedMode === mode;
          const isRecommended = recommendedMode === mode;
          return (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectMode(mode)}
              className={`flex min-h-16 items-center gap-3 rounded-xl border p-4 text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700 ${
                isSelected
                  ? 'border-green-700 bg-green-50 shadow-[0_0_0_2px_rgba(21,128,61,0.2)] dark:bg-green-950/30'
                  : 'border-immigo-gray-200 dark:border-gray-700'
              }`}
            >
              <OnboardingIcon icon={option.icon} className="h-6 w-6 shrink-0" />
              <span className="flex-1 font-semibold">{t(option.labelKey)}</span>
              {isRecommended && hasPlan && (
                <span className="rounded-full bg-green-700 px-2 py-1 text-xs font-semibold text-white">
                  {t('onboarding.mode.recommendedPill')}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
