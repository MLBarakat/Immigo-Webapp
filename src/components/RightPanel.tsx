import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, ChevronLeft, Trash2, Download, AlertTriangle } from 'lucide-react';
import { IDENTITY_ICONS } from '../constants/iconRegistry';
import { usePanelHelp } from './help/useHelpContent';
import { PanelSection, PanelStack, PanelSubsection } from './panels';
import {
  AppStatus,
  RecommendationMessageAction,
  SimulationMode,
  TestVersion,
} from '../context/conversationContextTypes';
import type { RecommendationEngineMode } from '../services/apiClient';
import type { RecommendationPanelState } from '../utils/recommendationActions';
import type {
  AgeResidencyException,
  InterviewTimeframe,
  LearningMotivation,
  N400FilingWindow,
  SelfRatedCivics,
  SpokenEnglishLevel,
} from '../types/settings';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useDirection } from '../hooks/useDirection';
import {
  getFocusCategories,
  MAX_FOCUS_CATEGORIES,
  parseLearningGoal,
  serializeLearningGoal,
} from '../constants/focusCategories';
import { FocusAreaCombobox } from './FocusAreaCombobox';
import type { FocusAreaSelection } from './FocusAreaCombobox';
import { ProfileQuestion } from './onboarding/ProfileQuestion';
import {
  OPTIONAL_QUESTIONS,
  REQUIRED_QUESTIONS,
  type LearningGoalAnswers,
  type OnboardingOption,
} from './onboarding/optionConfig';
import { ReasonChips } from './cards/ReasonChips';

export interface LearningGoalUpdates {
  learning_goal?: string | null;
  weekly_graded_answer_target?: number | null;
}

export interface LearnerProfileUpdates {
  learning_motivation?: LearningMotivation | null;
  interview_timeframe?: InterviewTimeframe | null;
  self_rated_civics?: SelfRatedCivics | null;
  spoken_english_level?: SpokenEnglishLevel | null;
  n400_filing_window?: N400FilingWindow | null;
  age_residency_exception?: AgeResidencyException | null;
}

/** The six learner-profile fields, in display order (§5 W-8). */
const PROFILE_QUESTIONS = [...REQUIRED_QUESTIONS, ...OPTIONAL_QUESTIONS];

const PROFILE_FIELD_BY_QUESTION: Record<string, keyof LearnerProfileUpdates> = {
  goal: 'learning_motivation',
  timing: 'interview_timeframe',
  civics: 'self_rated_civics',
  english: 'spoken_english_level',
  filing: 'n400_filing_window',
  exception: 'age_residency_exception',
};

function toProfileAnswers(profile?: LearnerProfileUpdates | null): LearningGoalAnswers {
  return {
    goal: profile?.learning_motivation ?? undefined,
    timing: profile?.interview_timeframe ?? undefined,
    civics: profile?.self_rated_civics ?? undefined,
    english: profile?.spoken_english_level ?? undefined,
    filing: profile?.n400_filing_window ?? undefined,
    exception: profile?.age_residency_exception ?? undefined,
  };
}

interface RightPanelProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  simulationMode: SimulationMode;
  onSimulationModeChange: (mode: SimulationMode) => void | boolean | Promise<void | boolean>;
  hasUnfinishedStandardInterview?: boolean;
  isCheckingStandardInterview?: boolean;
  standardInterviewLookupFailed?: boolean;
  onRetryStandardInterviewLookup?: () => void;
  onResumeStandardInterview?: () => void | boolean | Promise<void | boolean>;
  onStartNewStandardInterview?: () => void | boolean | Promise<void | boolean>;
  testVersion: TestVersion;
  onTestVersionChange: (version: TestVersion) => void;
  includeEnglishSimulation: boolean;
  onIncludeEnglishSimulationChange: (include: boolean) => void;
  questionBankPreferenceError?: string | null;
  currentItemId?: string | null;
  onClearSession: () => void;
  onDownloadTranscript: () => void;
  conversationLength: number;
  appStatus: AppStatus;
  learningGoal?: string | null;
  weeklyGradedAnswerTarget?: number | null;
  onUpdateLearningGoals?: (updates: LearningGoalUpdates) => Promise<void> | void;
  /** W-5/W-9: targeted settings writes and plan refresh, owned by App. */
  userId?: string | null;
  onInitializeWeeklyGoal?: (target: number) => Promise<void> | void;
  onAcceptRecommendedAction?: (action: RecommendationMessageAction) => Promise<RecommendedAcceptResult>;
  /** F-17 PR-Ib: the server-provided mode gate; legacy UI stays untouched otherwise. */
  engineMode?: RecommendationEngineMode;
  recommendationPanel?: RecommendationPanelState | null;
  learnerProfile?: LearnerProfileUpdates | null;
  onUpdateLearnerProfile?: (updates: LearnerProfileUpdates) => Promise<void> | void;
  isMobile?: boolean;
}

export type RecommendedAcceptResult = 'started' | 'stale' | 'save_failed' | 'start_failed';

const MODE_IDS: SimulationMode[] = ['standard', 'practice', 'study'];

const ModesIcon = IDENTITY_ICONS['right.learningModes'];

export function RightPanel({
  isCollapsed,
  onToggleCollapse,
  simulationMode,
  onSimulationModeChange,
  hasUnfinishedStandardInterview = false,
  isCheckingStandardInterview = false,
  standardInterviewLookupFailed = false,
  onRetryStandardInterviewLookup,
  onResumeStandardInterview,
  onStartNewStandardInterview,
  testVersion,
  onTestVersionChange,
  includeEnglishSimulation,
  onIncludeEnglishSimulationChange,
  questionBankPreferenceError = null,
  currentItemId,
  onClearSession,
  onDownloadTranscript,
  conversationLength,
  appStatus,
  learningGoal = null,
  weeklyGradedAnswerTarget = null,
  onUpdateLearningGoals,
  userId = null,
  onInitializeWeeklyGoal,
  onAcceptRecommendedAction,
  engineMode = 'off',
  recommendationPanel = null,
  learnerProfile = null,
  onUpdateLearnerProfile,
  isMobile = false,
}: RightPanelProps) {
  const helpRecommendedNextStep = usePanelHelp('recommendedNextStep');
  const helpModes = usePanelHelp('learningModes');
  const helpProfile = usePanelHelp('learningProfile');
  const helpGoals = usePanelHelp('learningGoals');
  const { t } = useTranslation('conversation');
  const direction = useDirection();
  const modeName = (mode: SimulationMode): string => {
    const value = t(`workspace.right.${mode}`, { returnObjects: true });
    return typeof value === 'string' ? value : (value as { label: string }).label;
  };
  const isRtl = direction === 'rtl';
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const clearConfirmRef = useFocusTrap(showClearConfirm);
  const clearButtonRef = useRef<HTMLButtonElement | null>(null);
  const [modeDecision, setModeDecision] = useState<{ type: 'resume' } | null>(null);
  const [modeDecisionError, setModeDecisionError] = useState(false);
  const [isApplyingModeDecision, setIsApplyingModeDecision] = useState(false);
  const [modeChangeError, setModeChangeError] = useState(false);
  const modeDecisionRef = useFocusTrap(Boolean(modeDecision));
  // The validated plan item is the only per-question mastery source (F-17); the legacy
  // SQL mastery view is retired.
  const engineItem = engineMode === 'on' && currentItemId
    ? recommendationPanel?.items?.[currentItemId] ?? null
    : null;

  const initialGoal = parseLearningGoal(learningGoal, testVersion);
  const [selectedFocusIds, setSelectedFocusIds] = useState<string[]>(initialGoal.selectedIds);
  const [allFocusAreas, setAllFocusAreas] = useState(initialGoal.allFocusAreas);
  const [weeklyTarget, setWeeklyTarget] = useState(
    weeklyGradedAnswerTarget === null ? '' : String(weeklyGradedAnswerTarget),
  );
  const goalsSnapshotKey = `${learningGoal ?? ''}|${weeklyGradedAnswerTarget ?? ''}|${testVersion}`;
  const [syncedGoalsKey, setSyncedGoalsKey] = useState(goalsSnapshotKey);
  const [lastSavedGoalsKey, setLastSavedGoalsKey] = useState<string | null>(null);
  const goalsMounted = useRef(false);
  const [goalsSaveError, setGoalsSaveError] = useState(false);
  const focusCategories = getFocusCategories(testVersion);
  const proposedWeeklyTarget = recommendationPanel?.pacing?.proposedWeeklyTarget ?? null;

  // ── Learning profile (W-8) ──
  const learnerProfileKey = [
    learnerProfile?.learning_motivation ?? '',
    learnerProfile?.interview_timeframe ?? '',
    learnerProfile?.self_rated_civics ?? '',
    learnerProfile?.spoken_english_level ?? '',
    learnerProfile?.n400_filing_window ?? '',
    learnerProfile?.age_residency_exception ?? '',
  ].join('|');
  const [profileAnswers, setProfileAnswers] = useState<LearningGoalAnswers>(() => toProfileAnswers(learnerProfile));
  const [syncedProfileKey, setSyncedProfileKey] = useState(learnerProfileKey);
  const [openProfileQuestion, setOpenProfileQuestion] = useState<string | null>(null);
  const [savingProfileField, setSavingProfileField] = useState<string | null>(null);
  const [profileSaveError, setProfileSaveError] = useState(false);
  // A remote update refreshes collapsed answers but never overwrites an open edit.
  if (learnerProfileKey !== syncedProfileKey) {
    setSyncedProfileKey(learnerProfileKey);
    if (!openProfileQuestion) setProfileAnswers(toProfileAnswers(learnerProfile));
  }

  // Pick up goals saved elsewhere, but ignore the echo of our own save so
  // in-progress typing is never overwritten.
  if (goalsSnapshotKey !== syncedGoalsKey) {
    setSyncedGoalsKey(goalsSnapshotKey);
    if (lastSavedGoalsKey === goalsSnapshotKey) {
      setLastSavedGoalsKey(null);
    } else {
      const parsed = parseLearningGoal(learningGoal, testVersion);
      setSelectedFocusIds(parsed.selectedIds);
      setAllFocusAreas(parsed.allFocusAreas);
      setWeeklyTarget(
        weeklyGradedAnswerTarget === null ? '' : String(weeklyGradedAnswerTarget),
      );
    }
  }

  // Focus-area selection still saves automatically (W-9 removes only the copy).
  useEffect(() => {
    if (!goalsMounted.current) {
      goalsMounted.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      const goal = serializeLearningGoal(
        selectedFocusIds,
        '',
        testVersion,
        allFocusAreas,
      ).trim();
      Promise.resolve(onUpdateLearningGoals?.({ learning_goal: goal || null }))
        .then(() => {
          setLastSavedGoalsKey(`${goal}|${weeklyGradedAnswerTarget ?? ''}|${testVersion}`);
          setGoalsSaveError(false);
        })
        .catch(() => setGoalsSaveError(true));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [selectedFocusIds, allFocusAreas, testVersion, weeklyGradedAnswerTarget, onUpdateLearningGoals]);

  // W-9 default: initialize once per user only when null and the timeframe is answered.
  const weeklyGoalInitUserRef = useRef<string | null>(null);
  useEffect(() => {
    if (!onInitializeWeeklyGoal || !userId) return;
    if (weeklyGradedAnswerTarget !== null) return;
    if (!learnerProfile?.interview_timeframe) return;
    if (!proposedWeeklyTarget) return;
    if (weeklyGoalInitUserRef.current === userId) return;
    weeklyGoalInitUserRef.current = userId;
    void onInitializeWeeklyGoal(proposedWeeklyTarget);
  }, [onInitializeWeeklyGoal, userId, weeklyGradedAnswerTarget, learnerProfile?.interview_timeframe, proposedWeeklyTarget]);

  const handleFocusSelection = (selection: FocusAreaSelection) => {
    setSelectedFocusIds(selection.selectedIds);
    setAllFocusAreas(selection.allFocusAreas);
    // "All focus areas" is a complete goal on its own; choosing All clears any
    // individual selection. Free-text Other is no longer supported.
    if (selection.allFocusAreas) setSelectedFocusIds([]);
  };

  const commitWeeklyTarget = async () => {
    const trimmed = weeklyTarget.trim();
    if (trimmed === '') {
      // W-9: clearing the input restores the saved/recommended value; never saves empty.
      setWeeklyTarget(weeklyGradedAnswerTarget === null ? '' : String(weeklyGradedAnswerTarget));
      return;
    }
    const next = Number(trimmed);
    if (!Number.isInteger(next) || next < 1) {
      setWeeklyTarget(weeklyGradedAnswerTarget === null ? '' : String(weeklyGradedAnswerTarget));
      return;
    }
    if (next === weeklyGradedAnswerTarget) return;
    try {
      await onUpdateLearningGoals?.({ weekly_graded_answer_target: next });
      setGoalsSaveError(false);
    } catch {
      setGoalsSaveError(true);
    }
  };

  const chooseProfileOption = async (questionId: string, option: OnboardingOption) => {
    const field = PROFILE_FIELD_BY_QUESTION[questionId];
    if (!field || !onUpdateLearnerProfile) return;
    const next = { ...profileAnswers, [questionId as keyof LearningGoalAnswers]: option.value } as LearningGoalAnswers;
    setProfileAnswers(next);
    setSavingProfileField(field);
    setProfileSaveError(false);
    try {
      await onUpdateLearnerProfile({ [field]: option.value });
      setSavingProfileField(null);
      setOpenProfileQuestion(null);
    } catch {
      setSavingProfileField(null);
      setProfileSaveError(true);
    }
  };

  // ── Recommended next step (W-5) ──
  const [recommendationBusy, setRecommendationBusy] = useState(false);
  const [recommendationError, setRecommendationError] = useState<'save_failed' | 'start_failed' | 'stale' | null>(null);
  const inFlightRef = useRef(false);

  const primaryAction = recommendationPanel?.primaryAction ?? null;
  const rawMode = primaryAction?.params?.mode;
  const primaryMode: SimulationMode | null = rawMode === 'standard' || rawMode === 'practice' || rawMode === 'study'
    ? rawMode
    : null;
  const focusNames = (() => {
    const rawIds = primaryAction?.params?.focusCategoryIds;
    const ids = Array.isArray(rawIds) ? rawIds.filter((id): id is string => typeof id === 'string') : [];
    if (ids.length === 0) return null;
    return ids
      .map((id) => focusCategories.find((category) => category.id === id)?.label)
      .filter((label): label is string => Boolean(label));
  })();
  const recommendationReasons = (primaryAction?.reasons ?? []).slice(0, 3);
  const recommendationTarget = primaryAction?.params?.suggestedWeeklyTarget;

  const acceptRecommendation = async () => {
    if (!primaryAction || inFlightRef.current) return;
    inFlightRef.current = true;
    setRecommendationBusy(true);
    setRecommendationError(null);
    try {
      if (onAcceptRecommendedAction) {
        const result = await onAcceptRecommendedAction(primaryAction);
        if (result !== 'started') setRecommendationError(result);
      }
    } catch {
      setRecommendationError('start_failed');
    } finally {
      inFlightRef.current = false;
      setRecommendationBusy(false);
    }
  };

  const isRequestInFlight = appStatus === 'processing' || appStatus === 'speaking';
  const isModeUnavailable = isCheckingStandardInterview || standardInterviewLookupFailed;

  useEffect(() => {
    if (!modeDecision) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isApplyingModeDecision) setModeDecision(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modeDecision, isApplyingModeDecision]);

  const handleModeSelection = (mode: SimulationMode) => {
    if (mode === simulationMode || isModeUnavailable) return;
    if (hasUnfinishedStandardInterview && mode === 'standard') {
      setModeDecisionError(false);
      setModeChangeError(false);
      setModeDecision({ type: 'resume' });
      return;
    }
    setModeChangeError(false);
    void onSimulationModeChange(mode);
  };

  const applyModeDecision = async (action: () => void | boolean | Promise<void | boolean>) => {
    if (isApplyingModeDecision) return;
    setIsApplyingModeDecision(true);
    setModeDecisionError(false);
    try {
      const applied = await action();
      if (applied !== false) setModeDecision(null);
      else setModeDecisionError(true);
    } catch {
      setModeDecisionError(true);
    } finally {
      setIsApplyingModeDecision(false);
    }
  };

  const handleClearRequest = () => {
    if (conversationLength === 0) return;
    setShowClearConfirm(true);
  };

  const cancelClear = () => {
    setShowClearConfirm(false);
    clearButtonRef.current?.focus();
  };

  useEffect(() => {
    if (!showClearConfirm) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancelClear();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showClearConfirm]);

  const handleClearConfirm = () => {
    onClearSession();
    setShowClearConfirm(false);
  };
  const handleCollapsedClear = () => {
    if (conversationLength > 0 && !isRequestInFlight
      && window.confirm(t('workspace.right.clearConfirmMessage'))) {
      onClearSession();
    }
  };

  // Collapsed rail
  if (isCollapsed) {
    return (
      <aside
        className="flex flex-col items-center gap-5 py-4 bg-star-white dark:bg-gray-800 border-l border-immigo-gray-200 dark:border-gray-700 shrink-0 transition-all duration-300"
        style={{ width: '56px' }}
      >
        <button
          onClick={onToggleCollapse}
          className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-immigo-gray-100 text-immigo-gray-600 transition-colors"
          aria-label={t('workspace.right.expand')}
          title={t('workspace.right.expand')}
        >
          <ChevronRight className="w-5 h-5 rotate-180" />
        </button>
        <div className="flex flex-col items-center gap-4 mt-2">
          <button type="button" onClick={onToggleCollapse} title={t('workspace.right.simulationModes')} aria-label={t('workspace.right.openModes')} className="p-2 rounded-lg hover:bg-immigo-gray-100 text-art-blue-600">
            <ModesIcon className="w-5 h-5" aria-hidden="true" />
          </button>
          <button type="button" title={t('workspace.right.clearTitle')} onClick={handleCollapsedClear} disabled={conversationLength === 0 || isRequestInFlight} aria-label={t('workspace.right.clearTitle')} className="p-2 rounded-lg hover:bg-art-red-50 disabled:opacity-40 text-art-red-600">
            <Trash2 className="w-5 h-5" />
          </button>
          <button type="button" title={t('workspace.right.downloadTitle')} onClick={onDownloadTranscript} disabled={conversationLength === 0} aria-label={t('workspace.right.downloadTitle')} className="p-2 rounded-lg hover:bg-immigo-gray-100 disabled:opacity-40 text-immigo-gray-600">
            <Download className="w-5 h-5" />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      className="flex flex-col bg-star-white dark:bg-gray-800 border-l border-immigo-gray-200 dark:border-gray-700 overflow-hidden transition-all duration-300"
      style={isMobile
        ? { width: '100%', minWidth: 0, maxWidth: 'none' }
        : { width: '23%', minWidth: 'clamp(200px, 23vw, 420px)', maxWidth: 'none', flexBasis: '23%', flexShrink: 1 }}
    >
      {/* The mobile tab bar already names this workspace, so only desktop keeps the panel title. */}
      {!isMobile && (
        <div className={`flex items-center justify-between px-4 py-3 border-b border-immigo-gray-200 dark:border-gray-700 bg-star-white dark:bg-gray-800 sticky top-0 z-panelHeader ${isRtl ? 'flex-row-reverse' : 'flex-row'}`}>
          <button
            onClick={onToggleCollapse}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-immigo-gray-100 text-immigo-gray-500 transition-colors"
            aria-label={t('workspace.right.collapse')}
            title={t('workspace.right.collapse')}
          >
            {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
          <div className={`flex items-center gap-2 ${isRtl ? 'flex-row-reverse' : 'flex-row'}`}>
            <ModesIcon className="w-4 h-4 text-art-blue-600" aria-hidden="true" />
            <span className="text-sm font-bold text-deep-navy dark:text-gray-100 tracking-tight">{t('workspace.right.title')}</span>
          </div>
        </div>
      )}

      <div
        data-testid="panel-scroll"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-3"
      >
        <PanelStack>
        {/* ── W-5: Recommended next step (engine on only). D-02 forbids any
            readiness label, probability, band or projection here. ── */}
        {engineMode === 'on' && recommendationPanel && primaryAction && (
          <PanelSection layoutKey="right.recommendedNextStep" title={t('workspace.right.recommendedNextStep')} iconKey="right.recommendedNextStep" help={helpRecommendedNextStep}>
            <div data-testid="recommended-next-step" className="flex flex-col gap-1.5">
              {recommendationPanel.degraded && (
                <p className="text-[10px] text-immigo-gray-500 dark:text-gray-400">{t('workspace.cards.degraded')}</p>
              )}
              <p className="text-xs font-bold leading-snug text-deep-navy dark:text-gray-100">
                {t(primaryAction.titleKey ?? 'workspace.right.recommendedNextStep')}
              </p>
              {primaryMode && (
                <p className="text-[11px] text-immigo-gray-600 dark:text-gray-300">
                  {modeName(primaryMode)}
                </p>
              )}
              <p className="text-[11px] text-immigo-gray-600 dark:text-gray-300" data-testid="recommendation-focus">
                {focusNames && focusNames.length > 0 ? focusNames.join(' · ') : t('workspace.right.allFocusAreas')}
              </p>
              {typeof recommendationTarget === 'number' && (
                <p className="text-[11px] text-immigo-gray-600 dark:text-gray-300">
                  {t('workspace.right.weeklyGoalRecommended', { count: recommendationTarget })}
                </p>
              )}
              <button
                type="button"
                disabled={recommendationBusy}
                onClick={() => { void acceptRecommendation(); }}
                className="mt-1 min-h-10 w-full rounded-lg bg-art-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-art-blue-700 disabled:opacity-60"
              >
                {recommendationBusy ? t('workspace.right.profileSaving') : t(primaryAction.ctaKey ?? 'workspace.cards.continue')}
              </button>
              {recommendationError === 'start_failed' && (
                <button type="button" role="alert" onClick={() => { void acceptRecommendation(); }} className="text-start text-[11px] font-semibold text-art-red-700 underline dark:text-art-red-300">
                  {t('workspace.cards.applyFailed')} {t('workspace.right.profileRetry')}
                </button>
              )}
              {recommendationError === 'save_failed' && (
                <p role="alert" className="text-[11px] text-art-red-700 dark:text-art-red-300">
                  {t('workspace.right.learningGoalsSaveFailed')}
                </p>
              )}
              {recommendationError === 'stale' && (
                <p role="alert" className="text-[11px] text-immigo-gray-600 dark:text-gray-300">
                  {t('workspace.right.recommendationStale')}
                </p>
              )}
              {recommendationReasons.length > 0 && (
                <details className="mt-1">
                  <summary className="cursor-pointer text-[11px] font-semibold text-immigo-gray-600 dark:text-gray-300">
                    {t('workspace.right.whyRecommendation')}
                  </summary>
                  <ReasonChips reasons={recommendationReasons} />
                </details>
              )}
            </div>
          </PanelSection>
        )}

        {/* ── Learning Modes (D-3): "How do you want to learn?" + "Question Bank". ── */}
        <PanelSection
          layoutKey="right.learningModes"
          title={t('workspace.right.simulationModes')}
          iconKey="right.learningModes"
          help={helpModes}
        >
          {currentItemId && (
            <div className="rounded-lg bg-star-white/70 px-2.5 py-2 text-[11px] text-immigo-gray-600 dark:bg-gray-700/40 dark:text-gray-300">
              <div className="font-semibold text-immigo-gray-700 dark:text-gray-200">{t('workspace.right.questionMastery')}</div>
              {engineItem
                ? <span>{t(`recommendation.itemStatus.${engineItem.status}`)}</span>
                : <span>{t('workspace.right.noMasteryYet')}</span>}
            </div>
          )}

          <PanelSubsection layoutKey="right.learnHow" title={t('workspace.right.learnHowTitle')} iconKey="right.learnHow">
            <fieldset disabled={isModeUnavailable}>
              <legend className="sr-only">{t('workspace.right.modeLegend')}</legend>
              <div className="flex flex-col gap-1.5">
                {MODE_IDS.map(modeId => {
                  const isSelected = simulationMode === modeId;
                  const mode = t(`workspace.right.${modeId}`, { returnObjects: true }) as { label: string; description: string };
                  return (
                    <label
                      key={modeId}
                      className={`flex cursor-pointer items-start gap-2 rounded-xl border-2 p-2 transition-all duration-150 ${
                        isSelected
                          ? 'border-art-blue-600 bg-art-blue-50'
                          : 'border-immigo-gray-200 hover:border-art-blue-300 hover:bg-immigo-gray-50'
                      }`}
                    >
                      <div className="mt-0.5 flex-shrink-0">
                        <div className={`flex h-4 w-4 items-center justify-center rounded-full border-2 transition-colors ${
                          isSelected ? 'border-art-blue-600' : 'border-immigo-gray-400'
                        }`}>
                          {isSelected && (
                            <div className="h-2 w-2 rounded-full bg-art-blue-600" />
                          )}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className={`block text-xs font-semibold ${isSelected ? 'text-art-blue-700' : 'text-deep-navy dark:text-gray-100'}`}>
                          {mode.label}
                        </span>
                        <span className="mt-0.5 block text-xs text-immigo-gray-500 dark:text-gray-400">{mode.description}</span>
                      </div>
                      <input
                        type="radio"
                        name="simulation-mode"
                        value={modeId}
                        checked={isSelected}
                        onChange={() => handleModeSelection(modeId)}
                        className="sr-only"
                      />
                    </label>
                  );
                })}
              </div>
            </fieldset>
            {isCheckingStandardInterview && (
              <p className="mt-2 text-[11px] text-immigo-gray-500" role="status">{t('workspace.right.checkingInterview')}</p>
            )}
            {standardInterviewLookupFailed && (
              <div className="mt-2 text-[11px] text-art-red-600" role="alert">
                <p>{t('workspace.right.interviewCheckFailed')}</p>
                {onRetryStandardInterviewLookup && (
                  <button type="button" onClick={onRetryStandardInterviewLookup} className="mt-1 font-semibold underline">
                    {t('workspace.right.tryAgain')}
                  </button>
                )}
              </div>
            )}
            {modeChangeError && (
              <p className="mt-2 text-[11px] text-art-red-600" role="alert">
                {t('workspace.right.interviewActionFailed')}
              </p>
            )}
          </PanelSubsection>

          <PanelSubsection layoutKey="right.questionBank" title={t('workspace.right.testVersion')} iconKey="right.questionBank">
            <div className="space-y-2">
              <fieldset>
                <legend className="mb-1.5 text-[11px] font-semibold text-immigo-gray-600">{t('workspace.right.testVersion')}</legend>
                <div className="grid grid-cols-2 gap-1">
                  {(['2008', '2020'] as TestVersion[]).map(version => (
                    <label key={version} className={`cursor-pointer rounded-md border px-2 py-1.5 text-center text-[11px] ${testVersion === version ? 'border-art-blue-600 bg-art-blue-50 font-semibold text-art-blue-700' : 'border-immigo-gray-200 text-immigo-gray-600'}`}>
                      {version === '2008' ? t('workspace.right.version2008') : t('workspace.right.version2020')}
                      <input type="radio" name="test-version" value={version} checked={testVersion === version} onChange={() => onTestVersionChange(version)} className="sr-only" />
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-immigo-gray-700 dark:text-gray-300">
                <input type="checkbox" checked={includeEnglishSimulation} onChange={event => onIncludeEnglishSimulationChange(event.target.checked)} className="rounded border-immigo-gray-300 text-art-blue-600 focus:ring-art-blue-500" />
                <span>{t('workspace.right.includeEnglishSimulation')}</span>
              </label>
              {questionBankPreferenceError && (
                <p role="alert" className="text-xs text-art-red-700 dark:text-red-300">
                  {questionBankPreferenceError}
                </p>
              )}
            </div>
          </PanelSubsection>
        </PanelSection>

        {/* ── Learning profile (W-8): collapsed rows with one Edit at a time. ── */}
        {engineMode === 'on' && recommendationPanel && (
          <PanelSection
            layoutKey="right.learningProfile"
            title={t('workspace.right.learningProfileTitle')}
            iconKey="right.learningProfile"
            help={helpProfile}
          >
            <div className="flex flex-col gap-2" data-testid="learning-profile">
              {PROFILE_QUESTIONS.map((question, index) => {
                const field = PROFILE_FIELD_BY_QUESTION[question.id];
                const value = profileAnswers[question.id as keyof LearningGoalAnswers];
                const selected = question.options.find((option) => option.value === value);
                const isOpen = openProfileQuestion === question.id;
                return (
                  <div key={question.id} className="min-w-0">
                    {isOpen ? (
                      <div className="flex flex-col gap-1.5">
                        <ProfileQuestion
                          index={index + 1}
                          textKey={question.textKey}
                          options={question.options}
                          selectedValue={value}
                          disabled={savingProfileField === field}
                          variant="panel"
                          onSelect={(option) => { void chooseProfileOption(question.id, option); }}
                        />
                        {profileSaveError && (
                          <div className="flex items-center gap-2 text-[11px] text-art-red-700 dark:text-art-red-300" role="alert">
                            <span>{t('workspace.right.profileSaveFailed')}</span>
                            <button type="button" className="font-semibold underline" onClick={() => setProfileSaveError(false)}>
                              {t('workspace.right.profileRetry')}
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex min-h-10 items-center gap-2 rounded-lg bg-star-white/70 px-2.5 py-2 text-[11px] dark:bg-gray-700/40">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[10px] font-semibold text-immigo-gray-500 dark:text-gray-400">
                            {t(question.shortKey)}
                          </p>
                          <p className="truncate text-[11px] font-semibold text-deep-navy dark:text-gray-100">
                            {selected ? t(selected.labelKey) : t('workspace.right.profileNotSet')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileSaveError(false);
                            setOpenProfileQuestion(question.id);
                          }}
                          className="min-h-8 shrink-0 text-[11px] font-semibold text-art-blue-700 underline underline-offset-2 dark:text-art-blue-200"
                        >
                          {t('workspace.right.profileEdit')}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </PanelSection>
        )}

        {/* Interview Simulation has no focus areas, so the whole section stays hidden. */}
        {simulationMode !== 'standard' && (
          <PanelSection
            layoutKey="right.learningGoals"
            title={t('workspace.right.learningGoals')}
            iconKey="right.learningGoals"
            headingLevel={2}
            help={helpGoals}
          >
            <PanelSubsection layoutKey="right.focusAreas" title={t('workspace.right.focusAreasTitle')} iconKey="right.focusAreas">
              <p className="text-[11px] text-immigo-gray-500 dark:text-gray-400">{t('workspace.right.learningGoalsDescription')}</p>
              <FocusAreaCombobox
                categories={focusCategories}
                selectedIds={selectedFocusIds}
                allFocusAreas={allFocusAreas}
                onChange={handleFocusSelection}
                label={t('workspace.right.focusLabel')}
                allLabel={t('workspace.right.allFocusAreas')}
                searchPlaceholder={t('workspace.right.focusSearchPlaceholder')}
                noResultsLabel={t('workspace.right.focusNoResults')}
                limitLabel={count => t('workspace.right.focusLimit', { count, max: MAX_FOCUS_CATEGORIES })}
                idPrefix="right-panel-focus"
              />
              {goalsSaveError && (
                <p className="text-[10px] text-art-red-700 dark:text-art-red-300" role="alert" aria-live="polite">
                  {t('workspace.right.learningGoalsSaveFailed')}
                </p>
              )}
            </PanelSubsection>

            <PanelSubsection layoutKey="right.weeklyGoal" title={t('workspace.right.weeklyGoalTitle')} iconKey="right.weeklyGoal">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-immigo-gray-700 dark:text-gray-300">
                  {t('workspace.right.weeklyTargetLabel')}
                </span>
                <input
                  type="number"
                  aria-label={t('workspace.right.weeklyTargetLabel')}
                  min={1}
                  max={2_147_483_647}
                  step={1}
                  value={weeklyTarget}
                  onChange={event => setWeeklyTarget(event.target.value)}
                  onBlur={() => { void commitWeeklyTarget(); }}
                  placeholder={proposedWeeklyTarget ? String(proposedWeeklyTarget) : t('workspace.right.weeklyTargetPlaceholder')}
                  className="w-full rounded-lg border border-immigo-gray-300 bg-white px-2 py-1.5 text-[11px] text-deep-navy focus:border-art-blue-600 focus:outline-none focus:ring-2 focus:ring-art-blue-200 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                />
              </label>
              {engineMode === 'on' && proposedWeeklyTarget !== null && (
                <p className="text-[10.5px] text-immigo-gray-600 dark:text-gray-300">
                  {t('workspace.right.weeklyGoalRecommended', { count: proposedWeeklyTarget })}
                </p>
              )}
              {goalsSaveError && (
                <p className="text-[10px] text-art-red-700 dark:text-art-red-300" role="alert">
                  {t('workspace.right.learningGoalsSaveFailed')}
                </p>
              )}
            </PanelSubsection>
          </PanelSection>
        )}

        {/* ── Session Utilities ── */}
        <PanelSection layoutKey="right.controls" title={t('workspace.right.utilities')} iconKey="right.controls">
          <div className="space-y-2">
            {showClearConfirm ? (
              <div ref={clearConfirmRef} tabIndex={-1} role="group" aria-labelledby="clear-conversation-title" className="space-y-2 rounded-xl border-2 border-art-red-300 bg-art-red-50 p-3 outline-none">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 flex-shrink-0 text-art-red-600" />
                  <p id="clear-conversation-title" className="text-xs font-semibold text-art-red-700">{t('workspace.right.clearConfirmTitle')}</p>
                </div>
                <p className="text-[11px] text-art-red-600">{t('workspace.right.clearConfirmMessage')}</p>
                <div className="flex gap-2">
                  <button
                    onClick={handleClearConfirm}
                    className="flex-1 rounded-lg bg-art-red-600 py-1.5 text-xs font-bold text-star-white transition-colors hover:bg-art-red-700"
                  >
                    {t('workspace.right.confirmClear')}
                  </button>
                  <button
                    onClick={cancelClear}
                    className="flex-1 rounded-lg border border-immigo-gray-300 py-1.5 text-xs font-bold text-immigo-gray-600 transition-colors hover:bg-immigo-gray-100"
                  >
                    {t('workspace.right.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <button
                ref={clearButtonRef}
                onClick={handleClearRequest}
                disabled={conversationLength === 0 || isRequestInFlight}
                className="flex w-full items-center gap-3 rounded-xl border-2 border-art-red-300 px-3 py-2 text-sm font-semibold text-art-red-600 transition-all duration-150 hover:bg-art-red-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4 flex-shrink-0" />
                {t('workspace.right.clear')}
              </button>
            )}

            <button
              onClick={onDownloadTranscript}
              disabled={conversationLength === 0}
              className="flex w-full items-center gap-3 rounded-xl border-2 border-immigo-gray-200 px-3 py-2 text-sm font-semibold text-immigo-gray-700 transition-all duration-150 hover:border-immigo-gray-300 hover:bg-immigo-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-4 w-4 flex-shrink-0" />
              {t('workspace.right.downloadTranscript')}
            </button>
          </div>
        </PanelSection>
        </PanelStack>
      </div>
      {modeDecision && (
        <div className="fixed inset-0 z-modal flex items-center justify-center bg-deep-navy/50 p-4" role="presentation" onClick={() => { if (!isApplyingModeDecision) setModeDecision(null); }}>
          <section
            ref={modeDecisionRef}
            tabIndex={-1}
            dir={isRtl ? 'rtl' : 'ltr'}
            role="dialog"
            aria-modal="true"
            aria-labelledby="standard-interview-decision-title"
            className="w-full max-w-md rounded-xl bg-star-white p-5 shadow-xl outline-none"
            onClick={event => event.stopPropagation()}
          >
            <h2 id="standard-interview-decision-title" className="text-base font-bold text-deep-navy">
              {t('workspace.right.unfinishedInterviewTitle')}
            </h2>
            <p className="mt-2 text-sm text-immigo-gray-600">
              {t('workspace.right.unfinishedInterviewDescription')}
            </p>
            {modeDecisionError && (
              <p className="mt-2 text-sm text-art-red-600" role="alert">
                {t('workspace.right.interviewActionFailed')}
              </p>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" disabled={isApplyingModeDecision} onClick={() => setModeDecision(null)} className="min-h-10 rounded-lg border border-immigo-gray-300 px-3 py-2 text-sm font-semibold text-immigo-gray-700 disabled:opacity-50">
                {t('workspace.right.cancel')}
              </button>
              <button type="button" disabled={isApplyingModeDecision} onClick={() => { void applyModeDecision(() => onStartNewStandardInterview?.()); }} className="min-h-10 rounded-lg border border-immigo-gray-300 px-3 py-2 text-sm font-semibold text-immigo-gray-700 disabled:opacity-50">
                {t('workspace.right.startNewInterview')}
              </button>
              <button type="button" disabled={isApplyingModeDecision} onClick={() => { void applyModeDecision(() => onResumeStandardInterview?.()); }} className="min-h-10 rounded-lg bg-art-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-art-blue-700 disabled:opacity-50">
                {t('workspace.right.resumeInterview')}
              </button>
            </div>
          </section>
        </div>
      )}
    </aside>
  );
}
