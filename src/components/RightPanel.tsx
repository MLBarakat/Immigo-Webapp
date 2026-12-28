import { getLocalizedFocusCategories } from '../utils/focusCategoryLabels';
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
import { CardSkeleton } from './cards/CardSkeleton';
import { ReasonChips } from './cards/ReasonChips';
import { safeReasonParams } from '../utils/reasonParams';
import { buildRecommendationSettingsPatch } from '../utils/recommendationApply';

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
  /** "Begin" beside a Learning Mode: go to the chat and start that mode. */
  onBeginMode?: (mode: SimulationMode) => void | boolean | Promise<void | boolean>;
  /** The mode whose activity is running right now, if any. */
  runningMode?: SimulationMode | null;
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
  /** True while the first plan request is in flight, so the next-step area keeps its place. */
  recommendationLoading?: boolean;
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
  onBeginMode,
  runningMode = null,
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
  recommendationLoading = false,
  learnerProfile = null,
  onUpdateLearnerProfile,
  isMobile = false,
}: RightPanelProps) {
  const helpRecommendedNextStep = usePanelHelp('recommendedNextStep');
  const helpModes = usePanelHelp('learningModes');
  const helpProfile = usePanelHelp('learningProfile');
  const helpGoals = usePanelHelp('learningGoals');
  const { t, i18n } = useTranslation('conversation');
  const { t: tCommon } = useTranslation('common');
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
  const focusCategories = getLocalizedFocusCategories(testVersion);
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
  // D-02: readiness wording is never shown, even if an older server plan
  // still carries a READINESS_* reason. Filtering here keeps the panel honest
  // without changing the wire contract.
  const recommendationReasons = (primaryAction?.reasons ?? []).filter(
    (reason) => !reason.code.startsWith('READINESS_'),
  );
  // The first reason is the one-line why; the next two become chips (§9.1).
  const oneLineReason = recommendationReasons[0] ?? null;
  const reasonChips = recommendationReasons.slice(1, 3);
  const nextSet = recommendationPanel?.nextSet ?? null;
  const todayProgress = recommendationPanel?.todayProgress ?? null;
  const secondaryActions = (recommendationPanel?.secondaryActions ?? []).slice(0, 2);
  const pacingExplain = recommendationPanel?.pacing?.explain ?? null;
  const weeklyExplainTarget = pacingExplain?.weeklyTarget ?? proposedWeeklyTarget;
  const timeframeLabel = pacingExplain?.timeframe
    ? tCommon(`onboarding.goal.questions.timing.options.${pacingExplain.timeframe}`)
    : null;
  // §9.3: total daily budget ÷ the next set size. This is the one client
  // arithmetic the plan asks for; pacing itself always comes from the server.
  const todaySets = todayProgress && nextSet && nextSet.size > 0
    ? Math.max(1, Math.ceil(todayProgress.budget / nextSet.size))
    : null;

  // §9.1/§9.3: the preview and the PATCH both come from this pure helper, so
  // the "Saved when you start" rows cannot drift from what App writes.
  const previewPatch = primaryAction
    ? buildRecommendationSettingsPatch(primaryAction, {
        preferred_mode: simulationMode,
        learning_goal: learningGoal,
        include_english_simulation: includeEnglishSimulation,
        weekly_graded_answer_target: weeklyGradedAnswerTarget,
      }, testVersion)
    : {};
  const previewRows: { key: string; label: string; value: string }[] = [];
  const patchedMode = previewPatch.preferred_mode;
  if (patchedMode === 'standard' || patchedMode === 'practice' || patchedMode === 'study') {
    previewRows.push({
      key: 'preferred_mode',
      label: t('workspace.right.nextStep.modeLabel'),
      value: modeName(patchedMode),
    });
  }
  if ('learning_goal' in previewPatch) {
    previewRows.push({
      key: 'learning_goal',
      label: t('workspace.right.nextStep.focusLabel'),
      value: focusNames && focusNames.length > 0
        ? focusNames.join(' · ')
        : t('workspace.right.allFocusAreas'),
    });
  }
  if (typeof previewPatch.weekly_graded_answer_target === 'number') {
    previewRows.push({
      key: 'weekly_graded_answer_target',
      label: t('workspace.right.nextStep.weeklyTargetLabel'),
      value: t('workspace.right.nextStep.questionsPerWeek', {
        count: previewPatch.weekly_graded_answer_target,
      }),
    });
  }
  const previewPatchKeys = Object.keys(previewPatch).sort().join(',');
  const oneLineReasonText = oneLineReason
    && i18n.exists(`recommendation.reason.${oneLineReason.code}`, { ns: 'conversation' })
    ? t(`recommendation.reason.${oneLineReason.code}`, safeReasonParams(oneLineReason.params))
    : null;
  const shortModeName = (mode: SimulationMode): string => {
    if (mode === 'practice') return t('workspace.cards.choosePractice');
    if (mode === 'study') return t('workspace.cards.chooseStudy');
    return t('workspace.cards.chooseInterview');
  };
  const primaryCta = primaryAction?.actionType === 'start_mode'
    ? primaryMode === 'study'
      ? t('workspace.right.nextStep.startStudy')
      : primaryMode === 'standard'
        ? t('workspace.right.nextStep.startStandard')
        : t('workspace.right.nextStep.startPractice')
    : t(primaryAction?.ctaKey ?? 'workspace.cards.continue');
  const secondaryLabel = (action: RecommendationMessageAction): string => {
    const key = action.titleKey ?? action.ctaKey;
    return key ? t(key) : t('workspace.cards.continue');
  };
  const recommendationErrorText = recommendationError === 'save_failed'
    ? t('workspace.right.learningGoalsSaveFailed')
    : recommendationError === 'stale'
      ? t('workspace.right.recommendationStale')
      : t('workspace.cards.setSizing.startFailed');

  const runRecommendation = async (action: RecommendationMessageAction) => {
    if (!onAcceptRecommendedAction || inFlightRef.current) return;
    inFlightRef.current = true;
    setRecommendationBusy(true);
    setRecommendationError(null);
    try {
      const result = await onAcceptRecommendedAction(action);
      if (result !== 'started') setRecommendationError(result);
    } catch {
      setRecommendationError('start_failed');
    } finally {
      inFlightRef.current = false;
      setRecommendationBusy(false);
    }
  };

  const acceptRecommendation = async () => {
    if (!primaryAction) return;
    await runRecommendation(primaryAction);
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

  const handleBeginMode = (mode: SimulationMode) => {
    if (isModeUnavailable) return;
    setModeChangeError(false);
    // A paused Standard Interview keeps its Resume / Start new choice; a mode
    // that is already running just brings the chat forward.
    if (mode === 'standard' && hasUnfinishedStandardInterview && runningMode !== 'standard') {
      setModeDecisionError(false);
      setModeDecision({ type: 'resume' });
      return;
    }
    void onBeginMode?.(mode);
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
        <button type="button"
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
          <button type="button"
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
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-3 scroll-pt-12"
      >
        <PanelStack>
        {/* ── W-5: Recommended next step (engine on only). D-02 forbids any
            readiness label, probability, band or projection here. ── */}
        {recommendationLoading && !recommendationPanel && (
          <CardSkeleton testId="recommendation-skeleton" minHeight="h-44" label={tCommon('onboarding.mode.loading')} />
        )}
        {engineMode === 'on' && recommendationPanel && primaryAction && (
          <PanelSection layoutKey="right.recommendedNextStep" title={t('workspace.right.recommendedNextStep')} iconKey="right.recommendedNextStep" help={helpRecommendedNextStep}>
            <div data-testid="recommended-next-step" className="flex flex-col gap-2">
              {recommendationPanel.degraded && (
                <p className="text-[10px] text-immigo-gray-500 dark:text-gray-400">{t('workspace.cards.degraded')}</p>
              )}
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-art-blue-700 dark:text-art-blue-200">
                  <span aria-hidden="true">✦</span> {t('workspace.right.nextStep.kicker')}
                </p>
                <p className="mt-0.5 text-sm font-bold leading-snug text-deep-navy dark:text-gray-100">
                  {t(primaryAction.titleKey ?? 'workspace.right.recommendedNextStep')}
                </p>
              </div>
              <div data-testid="recommendation-chips" className="flex flex-wrap gap-1.5">
                {primaryMode && (
                  <span data-testid="recommendation-mode" className="rounded-full bg-art-blue-50 px-2 py-0.5 text-[10px] font-semibold text-art-blue-700 dark:bg-art-blue-900/30 dark:text-art-blue-200">
                    {shortModeName(primaryMode)}
                  </span>
                )}
                {focusNames?.map((name) => (
                  <span key={name} data-testid="recommendation-focus-chip" className="rounded-full bg-immigo-gray-100 px-2 py-0.5 text-[10px] font-semibold text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200">
                    {name}
                  </span>
                ))}
                {nextSet && (
                  <span data-testid="recommendation-time" className="rounded-full bg-immigo-gray-100 px-2 py-0.5 text-[10px] font-semibold text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200">
                    {t('workspace.right.nextStep.minutes', { count: nextSet.estMinutes })}
                  </span>
                )}
              </div>
              {oneLineReasonText && (
                <p data-testid="recommendation-reason" className="text-[11px] leading-snug text-immigo-gray-600 dark:text-gray-300">
                  {oneLineReasonText}
                </p>
              )}
              <div
                data-testid="recommendation-preview"
                data-preview-keys={previewPatchKeys}
                className="rounded-lg border border-immigo-gray-200 bg-immigo-gray-50/60 p-2.5 dark:border-gray-700 dark:bg-gray-900/40"
              >
                <p className="text-[10px] font-semibold uppercase tracking-wide text-immigo-gray-600 dark:text-gray-400">
                  {t('workspace.right.nextStep.savedWhenStart')}
                </p>
                {previewRows.length > 0 ? (
                  <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11px]">
                    {previewRows.map((row) => (
                      <div key={row.key} className="contents" data-setting={row.key}>
                        <dt className="font-semibold text-immigo-gray-600 dark:text-gray-300">{row.label}</dt>
                        <dd className="min-w-0 text-deep-navy dark:text-gray-100">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="mt-1 text-[11px] text-immigo-gray-600 dark:text-gray-300">
                    {t('workspace.right.nextStep.noChanges')}
                  </p>
                )}
                {nextSet && (
                  <div data-preview-source="nextSet" data-setting="set_size" className="mt-1 flex items-baseline justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-immigo-gray-600 dark:text-gray-300">
                      {t('workspace.right.nextStep.setSizeLabel')}
                    </span>
                    <span className="text-deep-navy dark:text-gray-100">
                      {t('workspace.right.nextStep.setSizeValue', { count: nextSet.size })}
                    </span>
                  </div>
                )}
              </div>
              {reasonChips.length > 0 && <ReasonChips reasons={reasonChips} />}
              <button
                type="button"
                data-testid="recommendation-primary-cta"
                disabled={recommendationBusy || !onAcceptRecommendedAction}
                onClick={() => { void acceptRecommendation(); }}
                className="mt-1 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-art-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-art-blue-700 disabled:opacity-60"
              >
                {recommendationBusy && (
                  <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                )}
                {recommendationBusy ? t('workspace.right.nextStep.starting') : primaryCta}
              </button>
              {recommendationError && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-art-red-700 dark:text-art-red-300">
                  <span>{recommendationErrorText}</span>
                  <button
                    type="button"
                    onClick={() => { void acceptRecommendation(); }}
                    className="min-h-11 rounded-md px-2 font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500"
                  >
                    {t('workspace.right.profileRetry')}
                  </button>
                </div>
              )}
              {secondaryActions.length > 0 && (
                <div className="mt-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-immigo-gray-600 dark:text-gray-400">
                    {t('workspace.right.nextStep.or')}
                  </p>
                  <ul className="mt-1 flex flex-col gap-1">
                    {secondaryActions.map((action, index) => (
                      <li key={`${action.actionId}-${index}`}>
                        <button
                          type="button"
                          data-testid="recommendation-secondary"
                          disabled={recommendationBusy || !onAcceptRecommendedAction}
                          onClick={() => { void runRecommendation(action); }}
                          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-immigo-gray-200 px-2.5 py-2 text-start text-[11px] font-semibold text-deep-navy hover:bg-immigo-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500 disabled:opacity-60 dark:border-gray-700 dark:text-gray-100 dark:hover:bg-gray-700"
                        >
                          <span className="min-w-0">{secondaryLabel(action)}</span>
                          {isRtl ? <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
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

          <PanelSubsection layoutKey="right.learnHow" title={t('workspace.right.learnHowTitle')} iconKey="right.learnHow">
            <fieldset disabled={isModeUnavailable}>
              <legend className="sr-only">{t('workspace.right.modeLegend')}</legend>
              <div className="flex flex-col gap-1.5">
                {MODE_IDS.map(modeId => {
                  const isSelected = simulationMode === modeId;
                  const mode = t(`workspace.right.${modeId}`, { returnObjects: true }) as { label: string; description: string };
                  return (
                    <div key={modeId} className="flex items-stretch gap-1.5" data-testid={`learning-mode-row-${modeId}`}>
                    <label
                      className={`relative flex min-w-0 flex-1 cursor-pointer items-start gap-2 rounded-xl border-2 p-2 transition-all duration-150 ${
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
                    {onBeginMode && (
                      <button
                        type="button"
                        data-testid={`begin-mode-${modeId}`}
                        aria-label={t('workspace.right.beginAria', { mode: mode.label })}
                        onClick={() => handleBeginMode(modeId)}
                        className="inline-flex min-h-10 shrink-0 items-center justify-center self-center rounded-lg bg-art-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-art-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {t('workspace.right.begin')}
                      </button>
                    )}
                    </div>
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
                    <label key={version} className={`relative cursor-pointer rounded-md border px-2 py-1.5 text-center text-[11px] ${testVersion === version ? 'border-art-blue-600 bg-art-blue-50 font-semibold text-art-blue-700' : 'border-immigo-gray-200 text-immigo-gray-600'}`}>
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
              {engineMode === 'on' && weeklyExplainTarget !== null && (
                <div data-testid="weekly-goal-education" className="mb-2 space-y-1">
                  <p className="text-[11px] font-semibold text-deep-navy dark:text-gray-100">
                    {t('workspace.right.weeklyExplain.suggestedValue', { count: weeklyExplainTarget })}
                  </p>
                  {pacingExplain ? (
                    <p data-testid="weekly-goal-why" className="text-[10.5px] leading-snug text-immigo-gray-600 dark:text-gray-300">
                      {pacingExplain.usedDefault || pacingExplain.dailyTarget === null
                        ? t('workspace.right.weeklyExplain.whyDefault', {
                            count: pacingExplain.weeklyTarget,
                          })
                        : t('workspace.right.weeklyExplain.why', {
                            daily: pacingExplain.dailyTarget,
                            days: 5,
                            workload: pacingExplain.workload,
                          })}
                    </p>
                  ) : (
                    <p className="text-[10.5px] leading-snug text-immigo-gray-600 dark:text-gray-300">
                      {t('workspace.right.weeklyGoalRecommended', { count: weeklyExplainTarget })}
                    </p>
                  )}
                  {todayProgress && (
                    <p data-testid="weekly-goal-today" className="text-[10.5px] leading-snug text-immigo-gray-600 dark:text-gray-300">
                      {todaySets !== null && todaySets > 0
                        ? t('workspace.right.weeklyExplain.todaySets', {
                            count: todaySets,
                            answered: todayProgress.answeredToday,
                            budget: todayProgress.budget,
                          })
                        : t('workspace.cards.setSizing.todayProgress', {
                            answered: todayProgress.answeredToday,
                            budget: todayProgress.budget,
                          })}
                    </p>
                  )}
                  {pacingExplain && (
                    <details data-testid="weekly-goal-how" className="mt-1">
                      <summary className="cursor-pointer text-[10.5px] font-semibold text-immigo-gray-600 underline underline-offset-2 dark:text-gray-300">
                        {t('workspace.right.weeklyExplain.how')}
                      </summary>
                      <ol className="mt-1.5 space-y-1.5">
                        <li className="flex items-start gap-2">
                          <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-art-blue-100 text-[9px] font-bold text-art-blue-700 dark:bg-art-blue-900/40 dark:text-art-blue-200">1</span>
                          <div className="min-w-0">
                            <p className="text-[10.5px] font-semibold text-deep-navy dark:text-gray-100">{t('workspace.right.weeklyExplain.step1')}</p>
                            <p className="text-[10.5px] leading-snug text-immigo-gray-600 dark:text-gray-300">
                              {t('workspace.right.weeklyExplain.step1Body', {
                                unseen: pacingExplain.unseen,
                                weak: pacingExplain.weak,
                                due: pacingExplain.due,
                                workload: pacingExplain.workload,
                              })}
                            </p>
                          </div>
                        </li>
                        <li className="flex items-start gap-2">
                          <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-art-blue-100 text-[9px] font-bold text-art-blue-700 dark:bg-art-blue-900/40 dark:text-art-blue-200">2</span>
                          <div className="min-w-0">
                            <p className="text-[10.5px] font-semibold text-deep-navy dark:text-gray-100">{t('workspace.right.weeklyExplain.step2')}</p>
                            <p className="text-[10.5px] leading-snug text-immigo-gray-600 dark:text-gray-300">
                              {timeframeLabel && pacingExplain.studyDays !== null
                                ? t('workspace.right.weeklyExplain.step2Body', {
                                    window: timeframeLabel,
                                    days: pacingExplain.studyDays,
                                  })
                                : t('workspace.right.weeklyExplain.step2Default')}
                            </p>
                          </div>
                        </li>
                        {pacingExplain.dailyTarget !== null && pacingExplain.studyDays !== null && (
                          <li className="flex items-start gap-2">
                            <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-art-blue-100 text-[9px] font-bold text-art-blue-700 dark:bg-art-blue-900/40 dark:text-art-blue-200">3</span>
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-semibold text-deep-navy dark:text-gray-100">{t('workspace.right.weeklyExplain.step3')}</p>
                              <p className="text-[10.5px] leading-snug text-immigo-gray-600 dark:text-gray-300">
                                {t('workspace.right.weeklyExplain.step3Body', {
                                  workload: pacingExplain.workload,
                                  days: pacingExplain.studyDays,
                                  daily: pacingExplain.dailyTarget,
                                  weekly: pacingExplain.weeklyTarget,
                                })}
                              </p>
                            </div>
                          </li>
                        )}
                      </ol>
                      <p className="mt-1.5 text-[10px] leading-snug text-immigo-gray-500 dark:text-gray-400">
                        {t('workspace.right.weeklyExplain.footnote')}
                      </p>
                    </details>
                  )}
                </div>
              )}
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
                  <button type="button"
                    onClick={handleClearConfirm}
                    className="flex-1 rounded-lg bg-art-red-600 py-1.5 text-xs font-bold text-star-white transition-colors hover:bg-art-red-700"
                  >
                    {t('workspace.right.confirmClear')}
                  </button>
                  <button type="button"
                    onClick={cancelClear}
                    className="flex-1 rounded-lg border border-immigo-gray-300 py-1.5 text-xs font-bold text-immigo-gray-600 transition-colors hover:bg-immigo-gray-100"
                  >
                    {t('workspace.right.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <button type="button"
                ref={clearButtonRef}
                onClick={handleClearRequest}
                disabled={conversationLength === 0 || isRequestInFlight}
                className="flex w-full items-center gap-3 rounded-xl border-2 border-art-red-300 px-3 py-2 text-sm font-semibold text-art-red-600 transition-all duration-150 hover:bg-art-red-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4 flex-shrink-0" />
                {t('workspace.right.clear')}
              </button>
            )}

            <button type="button"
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
