import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, ChevronLeft, Trash2, Download, SlidersHorizontal, AlertTriangle, Wrench, Target } from 'lucide-react';
import {
  AppStatus,
  RecommendationMessageAction,
  SimulationMode,
  TestVersion,
} from '../context/conversationContextTypes';
import type { RecommendationEngineMode } from '../services/apiClient';
import { fetchQuestionMastery } from '../services/liveProgressService';
import type { QuestionMastery } from '../services/liveProgressService';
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
import {
  getFocusCategories,
  MAX_FOCUS_CATEGORIES,
  parseLearningGoal,
  serializeLearningGoal,
} from '../constants/focusCategories';
import { FocusAreaCombobox } from './FocusAreaCombobox';
import type { FocusAreaSelection } from './FocusAreaCombobox';
import { LearningGoalStep } from './onboarding/LearningGoalStep';
import type { LearningGoalAnswers } from './onboarding/optionConfig';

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

function toProfileUpdates(answers: LearningGoalAnswers): LearnerProfileUpdates {
  return {
    learning_motivation: answers.goal ?? null,
    interview_timeframe: answers.timing ?? null,
    self_rated_civics: answers.civics ?? null,
    spoken_english_level: answers.english ?? null,
    n400_filing_window: answers.filing ?? null,
    age_residency_exception: answers.exception ?? null,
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
  userId?: string | null;
  currentItemId?: string | null;
  onClearSession: () => void;
  onDownloadTranscript: () => void;
  conversationLength: number;
  appStatus: AppStatus;
  learningGoal?: string | null;
  weeklyGradedAnswerTarget?: number | null;
  onUpdateLearningGoals?: (updates: LearningGoalUpdates) => Promise<void> | void;
  /** F-17 PR-Ib: the server-provided mode gate; legacy UI stays untouched otherwise. */
  engineMode?: RecommendationEngineMode;
  recommendationPanel?: RecommendationPanelState | null;
  onApplyRecommendedAction?: (action: RecommendationMessageAction) => void | Promise<void>;
  learnerProfile?: LearnerProfileUpdates | null;
  onUpdateLearnerProfile?: (updates: LearnerProfileUpdates) => Promise<void> | void;
  isMobile?: boolean;
}

const MODE_IDS: SimulationMode[] = ['standard', 'practice', 'study'];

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
  userId,
  currentItemId,
  onClearSession,
  onDownloadTranscript,
  conversationLength,
  appStatus,
  learningGoal = null,
  weeklyGradedAnswerTarget = null,
  onUpdateLearningGoals,
  engineMode = 'off',
  recommendationPanel = null,
  onApplyRecommendedAction,
  learnerProfile = null,
  onUpdateLearnerProfile,
  isMobile = false,
}: RightPanelProps) {
  const { t, i18n } = useTranslation('conversation');
  const isArabic = i18n.language === 'ar-SA';
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [modeDecision, setModeDecision] = useState<{ type: 'resume' } | null>(null);
  const [modeDecisionError, setModeDecisionError] = useState(false);
  const [isApplyingModeDecision, setIsApplyingModeDecision] = useState(false);
  const [modeChangeError, setModeChangeError] = useState(false);
  const modeDecisionRef = useFocusTrap(Boolean(modeDecision));
  const [questionMasteryResult, setQuestionMasteryResult] = useState<{
    key: string;
    value: QuestionMastery | null;
  } | null>(null);
  const questionMasteryKey = userId && currentItemId ? `${userId}:${testVersion}:${currentItemId}` : null;
  const questionMastery = questionMasteryKey && questionMasteryResult?.key === questionMasteryKey
    ? questionMasteryResult.value
    : null;
  // D-02/D-13: in on mode the validated plan item is authoritative. Off and
  // shadow keep the legacy question_mastery read untouched.
  const engineItem = engineMode === 'on' && currentItemId
    ? recommendationPanel?.items?.[currentItemId] ?? null
    : null;
  useEffect(() => {
    let active = true;
    if (!userId || !currentItemId || engineItem) return () => { active = false; };
    void fetchQuestionMastery(userId, currentItemId, testVersion).then(value => {
      if (active) setQuestionMasteryResult({ key: `${userId}:${testVersion}:${currentItemId}`, value });
    });
    return () => { active = false; };
  }, [userId, currentItemId, testVersion, engineItem]);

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
  const [profileSaveError, setProfileSaveError] = useState(false);
  if (learnerProfileKey !== syncedProfileKey) {
    setSyncedProfileKey(learnerProfileKey);
    setProfileAnswers(toProfileAnswers(learnerProfile));
    setProfileSaveError(false);
  }

  // Pick up goals saved elsewhere, but ignore the echo of our own auto-save so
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

  // Auto-save: no Save button. Debounce so multi-select settles first.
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
      const parsedTarget = weeklyTarget.trim() === '' ? null : Number(weeklyTarget);
      const updates: LearningGoalUpdates = { learning_goal: goal || null };
      if (parsedTarget !== weeklyGradedAnswerTarget) {
        updates.weekly_graded_answer_target = parsedTarget;
      }
      Promise.resolve(onUpdateLearningGoals?.(updates))
        .then(() => {
          setLastSavedGoalsKey(`${goal}|${parsedTarget ?? ''}|${testVersion}`);
          setGoalsSaveError(false);
        })
        .catch(() => setGoalsSaveError(true));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    selectedFocusIds,
    allFocusAreas,
    weeklyTarget,
    testVersion,
    weeklyGradedAnswerTarget,
    onUpdateLearningGoals,
  ]);

  const handleFocusSelection = (selection: FocusAreaSelection) => {
    setSelectedFocusIds(selection.selectedIds);
    setAllFocusAreas(selection.allFocusAreas);
    // "All focus areas" is a complete goal on its own; choosing All clears any
    // individual selection. Free-text Other is no longer supported.
    if (selection.allFocusAreas) setSelectedFocusIds([]);
  };
  const handleProfileAnswer = (question: keyof LearningGoalAnswers, value: string) => {
    setProfileSaveError(false);
    setProfileAnswers(previous => ({ ...previous, [question]: value }));
  };
  const handleProfileSave = () => {
    if (!onUpdateLearnerProfile) return;
    void Promise.resolve(onUpdateLearnerProfile(toProfileUpdates(profileAnswers)))
      .catch(() => setProfileSaveError(true));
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
            <SlidersHorizontal className="w-5 h-5" />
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
        <div className={`flex items-center justify-between px-4 py-3 border-b border-immigo-gray-200 dark:border-gray-700 bg-star-white dark:bg-gray-800 sticky top-0 z-10 ${isArabic ? 'flex-row-reverse' : 'flex-row'}`}>
          <button
            onClick={onToggleCollapse}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-immigo-gray-100 text-immigo-gray-500 transition-colors"
            aria-label={t('workspace.right.collapse')}
            title={t('workspace.right.collapse')}
          >
            {isArabic ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
          <div className={`flex items-center gap-2 ${isArabic ? 'flex-row-reverse' : 'flex-row'}`}>
            <SlidersHorizontal className="w-4 h-4 text-art-blue-600" />
            <span className="text-sm font-bold text-deep-navy dark:text-gray-100 tracking-tight">{t('workspace.right.title')}</span>
          </div>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">

        {/* ── F-17 PR-Ib: Your progress (all modes, on engine only). D-02 forbids
            any readiness label, probability, band or projection here. ── */}
        {engineMode === 'on' && recommendationPanel && (
          <section aria-labelledby="recommendation-progress-title">
            <div className={`mb-2 flex items-center gap-2 ${isArabic ? 'flex-row-reverse' : 'flex-row'}`}>
              <Target className="w-4 h-4 text-art-blue-600" />
              <h2 id="recommendation-progress-title" className="text-xs font-bold uppercase tracking-widest text-immigo-gray-600">
                {t('workspace.right.progressTitle')}
              </h2>
            </div>
            <p className="text-[11px] text-immigo-gray-700">
              {t('workspace.right.progressCoverage', {
                seen: recommendationPanel.coverage.seen,
                poolSize: recommendationPanel.coverage.poolSize,
              })}
            </p>
            <p className="text-[11px] text-immigo-gray-700">
              {t('workspace.right.progressMastered', { count: recommendationPanel.coverage.mastered })}
            </p>
            <div className="mt-2 space-y-1.5">
              {recommendationPanel.categories.map(category => {
                const label = focusCategories.find(candidate => candidate.id === category.categoryId)?.label
                  ?? category.title;
                const percent = Math.max(0, Math.min(100, Math.round(category.coverage * 100)));
                return (
                  <div key={category.categoryId}>
                    <div className="flex items-center justify-between text-[10px] text-immigo-gray-600">
                      <span>{label}</span>
                      <span>{t('workspace.right.categoryCoverage', {
                        seen: category.seen,
                        poolSize: category.poolSize,
                      })}</span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={label}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={percent}
                      className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-immigo-gray-200 dark:bg-gray-700"
                    >
                      <div className="h-full rounded-full bg-art-blue-600" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
            {recommendationPanel.primaryAction && onApplyRecommendedAction && (() => {
              const primaryAction = recommendationPanel.primaryAction;
              return (
                <button
                  type="button"
                  onClick={() => { void onApplyRecommendedAction(primaryAction); }}
                  className="mt-2 w-full rounded-lg bg-art-blue-600 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-art-blue-700"
                >
                  {primaryAction.label}
                </button>
              );
            })()}
          </section>
        )}

        {/* ── Section 1: Simulation Modes ── */}
        <section>
          <div className={`mb-2 flex items-center gap-2 ${isArabic ? 'flex-row-reverse' : 'flex-row'}`}>
            <SlidersHorizontal className="w-4 h-4 text-art-blue-600" />
            <span className="text-xs font-bold uppercase tracking-widest text-immigo-gray-600">{t('workspace.right.simulationModes')}</span>
          </div>

          <fieldset className="space-y-1.5" disabled={isModeUnavailable}>
            <legend className="sr-only">{t('workspace.right.modeLegend')}</legend>
            {MODE_IDS.map(modeId => {
              const isSelected = simulationMode === modeId;
              const mode = t(`workspace.right.${modeId}`, { returnObjects: true }) as { label: string; description: string };
              return (
                <label
                  key={modeId}
                  className={`flex items-start gap-2 p-2 rounded-xl border-2 cursor-pointer transition-all duration-150 ${
                    isSelected
                      ? 'border-art-blue-600 bg-art-blue-50'
                      : 'border-immigo-gray-200 hover:border-art-blue-300 hover:bg-immigo-gray-50'
                  }`}
                >
                  <div className="mt-0.5 flex-shrink-0">
                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-colors ${
                      isSelected ? 'border-art-blue-600' : 'border-immigo-gray-400'
                    }`}>
                      {isSelected && (
                        <div className="w-2 h-2 rounded-full bg-art-blue-600" />
                      )}
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className={`text-xs font-semibold block ${isSelected ? 'text-art-blue-700' : 'text-deep-navy'}`}>
                      {mode.label}
                    </span>
                    <span className="text-xs text-immigo-gray-500 block mt-0.5">{mode.description}</span>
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
          <div className="mt-3 space-y-2 rounded-lg border border-immigo-gray-200 p-2.5">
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
            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-immigo-gray-700">
              <input type="checkbox" checked={includeEnglishSimulation} onChange={event => onIncludeEnglishSimulationChange(event.target.checked)} className="rounded border-immigo-gray-300 text-art-blue-600 focus:ring-art-blue-500" />
              <span>{t('workspace.right.includeEnglishSimulation')}</span>
            </label>
            {questionBankPreferenceError && (
              <p role="alert" className="text-xs text-art-red-700 dark:text-red-300">
                {questionBankPreferenceError}
              </p>
            )}
          </div>
          {currentItemId && (
            <div className="mt-2 rounded-lg bg-immigo-gray-50 px-2.5 py-2 text-[11px] text-immigo-gray-600">
              <div className="font-semibold text-immigo-gray-700">{t('workspace.right.questionMastery')}</div>
              {engineItem ? (
                <span>{t(`recommendation.itemStatus.${engineItem.status}`)}</span>
              ) : questionMastery ? (
                <span>{t('workspace.right.masteryStats', { correct: questionMastery.correctCount, attempts: questionMastery.attempts, percent: questionMastery.masteryPct })}{questionMastery.mastered ? ` · ${t('workspace.right.mastered')}` : ''}</span>
              ) : <span>{t('workspace.right.noMasteryYet')}</span>}
            </div>
          )}
        </section>

        {/* ── F-17 PR-Ib: reuses the existing LearningGoalStep in edit mode. ── */}
        {engineMode === 'on' && recommendationPanel && (
          <section aria-labelledby="learning-profile-title" className="rounded-lg border border-immigo-gray-200 p-2.5">
            <div className={`mb-2 flex items-center gap-2 ${isArabic ? 'flex-row-reverse' : 'flex-row'}`}>
              <Target className="w-4 h-4 text-art-blue-600" />
              <h2 id="learning-profile-title" className="text-xs font-bold uppercase tracking-widest text-immigo-gray-600">
                {t('workspace.right.profileName')}
              </h2>
            </div>
            <p className="text-[10px] text-immigo-gray-500">{t('workspace.right.profileDescription')}</p>
            <div className="mt-2 scale-90 origin-top-left w-[111%]">
              <LearningGoalStep
                answers={profileAnswers}
                onAnswer={handleProfileAnswer}
                onContinue={handleProfileSave}
              />
            </div>
            {profileSaveError && (
              <p role="alert" className="mt-1 text-[10px] text-art-red-700">
                {t('workspace.right.profileSaveFailed')}
              </p>
            )}
          </section>
        )}

        {/* Standard Interview has no focus areas, so the whole section stays hidden. */}
        {simulationMode !== 'standard' && (
          <>
            <div className="shrink-0 border-t border-immigo-gray-200" />

            {/* ── Section 2: Learning Goals ── */}
            <section aria-labelledby="learning-goals-title">
              <div className={`mb-2 flex items-center gap-2 ${isArabic ? 'flex-row-reverse' : 'flex-row'}`}>
                <Target className="w-4 h-4 text-art-blue-600" />
                <h3 id="learning-goals-title" className="text-xs font-bold uppercase tracking-widest text-immigo-gray-600">
                  {t('workspace.right.learningGoals')}
                </h3>
              </div>
              <p className="text-[11px] text-immigo-gray-500">{t('workspace.right.learningGoalsDescription')}</p>

              <div className="mt-2">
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
              </div>

              {engineMode === 'on' && recommendationPanel && (
                <p className="mt-2 text-[10px] text-immigo-gray-600" aria-live="polite">
                  {t('workspace.right.suggestedWeeklyTarget', {
                    count: recommendationPanel.pacing.proposedWeeklyTarget,
                  })}
                </p>
              )}
              <label className="mt-2 block space-y-1">
                <span className="text-[11px] font-semibold text-immigo-gray-700">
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
                  placeholder={t('workspace.right.weeklyTargetPlaceholder')}
                  className="w-full rounded-lg border border-immigo-gray-300 bg-white px-2 py-1.5 text-[11px] text-deep-navy focus:border-art-blue-600 focus:outline-none focus:ring-2 focus:ring-art-blue-200 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                />
              </label>
              <p className="mt-1 text-[10px] text-immigo-gray-500" aria-live="polite">
                {goalsSaveError
                  ? t('workspace.right.learningGoalsSaveFailed')
                  : t('workspace.right.learningGoalsAutoSave')}
              </p>
            </section>

            <div className="shrink-0 border-t border-immigo-gray-200" />
          </>
        )}

        {/* ── Section 2: Session Utilities ── */}
        <section>
          <div className={`mb-2 flex items-center gap-2 ${isArabic ? 'flex-row-reverse' : 'flex-row'}`}>
            <Wrench className="w-4 h-4 text-art-blue-600" />
            <span className="text-xs font-bold uppercase tracking-widest text-immigo-gray-600">{t('workspace.right.utilities')}</span>
          </div>

          <div className="space-y-2">
            {/* Clear Session */}
            {showClearConfirm ? (
              <div className="p-3 rounded-xl border-2 border-art-red-300 bg-art-red-50 space-y-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-art-red-600 flex-shrink-0" />
                  <p className="text-xs font-semibold text-art-red-700">{t('workspace.right.clearConfirmTitle')}</p>
                </div>
                <p className="text-[11px] text-art-red-600">{t('workspace.right.clearConfirmMessage')}</p>
                <div className="flex gap-2">
                  <button
                    onClick={handleClearConfirm}
                    className="flex-1 py-1.5 text-xs font-bold rounded-lg bg-art-red-600 text-star-white hover:bg-art-red-700 transition-colors"
                  >
                    {t('workspace.right.confirmClear')}
                  </button>
                  <button
                    onClick={() => setShowClearConfirm(false)}
                    className="flex-1 py-1.5 text-xs font-bold rounded-lg border border-immigo-gray-300 text-immigo-gray-600 hover:bg-immigo-gray-100 transition-colors"
                  >
                    {t('workspace.right.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={handleClearRequest}
                disabled={conversationLength === 0 || isRequestInFlight}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl border-2 border-art-red-300 text-art-red-600 hover:bg-art-red-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-150 font-semibold text-sm"
              >
                <Trash2 className="w-4 h-4 flex-shrink-0" />
                {t('workspace.right.clear')}
              </button>
            )}

            {/* Download Transcript */}
            <button
              onClick={onDownloadTranscript}
              disabled={conversationLength === 0}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl border-2 border-immigo-gray-200 text-immigo-gray-700 hover:bg-immigo-gray-50 hover:border-immigo-gray-300 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-150 font-semibold text-sm"
            >
              <Download className="w-4 h-4 flex-shrink-0" />
              {t('workspace.right.downloadTranscript')}
            </button>
          </div>
        </section>
      </div>
      {modeDecision && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-deep-navy/50 p-4" role="presentation" onClick={() => { if (!isApplyingModeDecision) setModeDecision(null); }}>
          <section
            ref={modeDecisionRef}
            tabIndex={-1}
            dir={isArabic ? 'rtl' : 'ltr'}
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
