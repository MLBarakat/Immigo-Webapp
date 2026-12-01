import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { SimulationMode } from '../context/conversationContextTypes';
import { useFocusTrap } from '../hooks/useFocusTrap';
import type { RecommendationPlanResponse } from '../services/apiClient';
import { recommendedModeFromPlan } from '../utils/recommendationActions';
import { LearningGoalStep } from './onboarding/LearningGoalStep';
import { LearningModeStep } from './onboarding/LearningModeStep';
import { OnboardingButton, OnboardingShell } from './onboarding/OnboardingShell';
import {
  countRequiredAnswers,
  type LearningGoalAnswers,
  type OptionalQuestionId,
  type RequiredQuestionId,
} from './onboarding/optionConfig';
import { WelcomeBrand, WelcomeStep } from './onboarding/WelcomeStep';

// F-17: the three-step first-run flow (Welcome, Learning Goal, Learning Mode). The parent owns
// the step and all persistence; this component owns the screen, the dialog behavior (focus trap,
// Escape, scroll lock) and the learner's in-progress answers, so rapid taps never lose an answer.

export type WelcomeStep = 'welcome' | 'goal' | 'mode';

export interface WelcomeModalProps {
  step: WelcomeStep;
  /** Answers already saved for this learner; read once when the modal opens. */
  initialAnswers: LearningGoalAnswers;
  /** Server-owned plan for Step 3. The client never decides correctness or a recommendation. */
  plan: RecommendationPlanResponse | null;
  planLoading: boolean;
  planError: string | null;
  /** A save is in flight; actions are disabled. */
  saving: boolean;
  /** Saving the mode choice failed. */
  saveError: string | null;
  /** Saving the answers failed. */
  profileSaveError: string | null;
  onStart: () => void;
  /** Debounced (400 ms) whenever an answer changes. */
  onProfileAnswersChange: (answers: LearningGoalAnswers) => void;
  onGoalContinue: () => void;
  onGoalSkip: () => void;
  onModeContinue: (mode: SimulationMode) => void;
  onBack: () => void;
  /** Escape on Step 1 and "Skip for now" on Step 3. */
  onSkip: () => void;
  onRetry: () => void;
  onRetryProfileSave: () => void;
  onContinueAnyway: () => void;
}

const STEP_NUMBER: Record<WelcomeStep, 1 | 2 | 3> = { welcome: 1, goal: 2, mode: 3 };
const TOTAL_STEPS = 3;
const ANSWER_SAVE_DELAY_MS = 400;
/** Continue must not trap the learner behind a slow plan request. */
const PLAN_WAIT_MS = 1500;

type AnswerQuestionId = RequiredQuestionId | OptionalQuestionId;

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  step,
  initialAnswers,
  plan,
  planLoading,
  planError,
  saving,
  saveError,
  profileSaveError,
  onStart,
  onProfileAnswersChange,
  onGoalContinue,
  onGoalSkip,
  onModeContinue,
  onBack,
  onSkip,
  onRetry,
  onRetryProfileSave,
  onContinueAnyway,
}) => {
  const { t, i18n } = useTranslation();
  const dir = i18n.language === 'ar-SA' ? 'rtl' : 'ltr';
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = 'onboarding-title';

  const [answers, setAnswers] = useState<LearningGoalAnswers>(initialAnswers);
  const [chosenMode, setChosenMode] = useState<SimulationMode | null>(null);
  const [timedOutLoadKey, setTimedOutLoadKey] = useState<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const onProfileAnswersChangeRef = useRef(onProfileAnswersChange);

  useFocusTrap(true, dialogRef);

  useEffect(() => {
    onProfileAnswersChangeRef.current = onProfileAnswersChange;
  }, [onProfileAnswersChange]);

  useEffect(() => () => {
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
  }, []);

  // Lock body scroll while the modal is open; restore on unmount.
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  // Escape never fires while a save is pending, so a skip cannot overwrite a pending choice.
  // Step 1 skips; the later steps go back.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || saving) return;
      if (step === 'welcome') onSkip();
      else onBack();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBack, onSkip, saving, step]);

  const recommendedMode = planError === null ? recommendedModeFromPlan(plan) : null;
  const effectiveMode = chosenMode ?? recommendedMode;
  const loadKey = `${plan?.snapshotId ?? 'none'}:${planLoading}`;
  const planWaitExpired = timedOutLoadKey === loadKey;

  useEffect(() => {
    if (step !== 'mode' || !planLoading) return;
    const timer = window.setTimeout(() => setTimedOutLoadKey(loadKey), PLAN_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [loadKey, planLoading, step]);

  const goalComplete = countRequiredAnswers(answers) === 4;
  const activeSaveError = profileSaveError ?? saveError;
  const hasProfileSaveError = profileSaveError !== null;

  const handleAnswer = (question: AnswerQuestionId, value: string) => {
    const next = { ...answers, [question]: value } as LearningGoalAnswers;
    setAnswers(next);
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      onProfileAnswersChangeRef.current(next);
    }, ANSWER_SAVE_DELAY_MS);
  };

  const cancelPendingSave = () => {
    if (saveTimerRef.current === null) return;
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
  };

  const handleGoalContinue = () => {
    if (saving || !goalComplete) return;
    if (saveTimerRef.current !== null) {
      // Save the latest answers now instead of waiting out the debounce.
      cancelPendingSave();
      onProfileAnswersChange(answers);
    }
    onGoalContinue();
  };

  const handleGoalSkip = () => {
    if (saving) return;
    cancelPendingSave();
    onGoalSkip();
  };

  const handleModeContinue = () => {
    if (saving) return;
    onModeContinue(effectiveMode ?? 'standard');
  };

  const statusPanel = activeSaveError ? (
    <div role="alert" className="mx-5 mb-2 mt-3 rounded-xl border border-art-red-200 bg-art-red-50 p-3.5 text-art-red-700">
      <p className="text-[0.88rem] font-semibold">
        {hasProfileSaveError ? t('onboarding.saveError') : t('onboarding.choiceSaveError')}
      </p>
      <div className="mt-2.5 flex gap-2">
        <button
          type="button"
          onClick={hasProfileSaveError ? onRetryProfileSave : onRetry}
          disabled={saving}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-art-red-300 bg-white px-3 text-[0.8rem] font-bold text-art-red-600 hover:bg-art-red-50 disabled:opacity-50"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          {t('onboarding.retry')}
        </button>
        <button
          type="button"
          onClick={onContinueAnyway}
          className="inline-flex min-h-11 items-center rounded-lg bg-art-blue-600 px-3 text-[0.8rem] font-bold text-white hover:bg-art-blue-700"
        >
          {t('onboarding.continueAnyway')}
        </button>
      </div>
    </div>
  ) : saving ? (
    <div role="status" aria-live="polite" className="mx-5 mb-2 mt-3 flex items-center gap-2 text-[0.88rem] font-medium text-slate-600">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      <span>{t('onboarding.saving')}</span>
    </div>
  ) : null;

  const footer = (
    <>
      {step === 'welcome' && (
        <>
          <OnboardingButton variant="primary" withArrow onClick={onStart} disabled={saving}>
            {t('onboarding.welcome.start')}
          </OnboardingButton>
          <p className="text-center text-[0.85rem] font-medium leading-snug text-gray-600">{t('onboarding.welcome.footnote')}</p>
        </>
      )}
      {step === 'goal' && (
        <>
          <OnboardingButton variant="primary" withArrow onClick={handleGoalContinue} disabled={saving || !goalComplete || hasProfileSaveError}>
            {t('onboarding.goal.continue')}
          </OnboardingButton>
          <OnboardingButton variant="secondary" onClick={handleGoalSkip} disabled={saving}>
            {t('onboarding.goal.skip')}
          </OnboardingButton>
        </>
      )}
      {step === 'mode' && (
        <>
          <OnboardingButton variant="primary" withArrow onClick={handleModeContinue} disabled={saving || hasProfileSaveError || (planLoading && !planWaitExpired)}>
            {t('onboarding.mode.continue')}
          </OnboardingButton>
          <OnboardingButton variant="secondary" onClick={onSkip} disabled={saving}>
            {t('onboarding.mode.skip')}
          </OnboardingButton>
        </>
      )}
    </>
  );

  return (
    <OnboardingShell
      step={STEP_NUMBER[step]}
      totalSteps={TOTAL_STEPS}
      dialogRef={dialogRef}
      titleId={titleId}
      dir={dir}
      title={step === 'goal' ? t('onboarding.goal.header') : step === 'mode' ? t('onboarding.mode.header') : undefined}
      onBack={onBack}
      backDisabled={saving}
      brand={step === 'welcome' ? <WelcomeBrand /> : undefined}
      showHero={step === 'welcome'}
      footer={footer}
    >
      {step === 'welcome' && <WelcomeStep titleId={titleId} />}
      {step === 'goal' && <LearningGoalStep answers={answers} onAnswer={handleAnswer} />}
      {step === 'mode' && (
        <LearningModeStep
          plan={plan}
          loading={planLoading}
          loadError={planError}
          answers={answers}
          selectedMode={effectiveMode}
          onSelectMode={setChosenMode}
        />
      )}
      {statusPanel}
    </OnboardingShell>
  );
};
