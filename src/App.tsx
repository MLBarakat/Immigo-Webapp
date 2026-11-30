import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { BookOpen, MessageSquare, SlidersHorizontal } from 'lucide-react';
import { Amplify } from 'aws-amplify';
import { useTranslation } from 'react-i18next';
import { amplifyOutputs } from './config/amplifyOutputs';

import { TranscriptionProvider } from './context/TranscriptionContext';
import { ConversationProvider } from './context/ConversationContext';
import { useConversation } from './hooks/useConversation';
import { ApiClient } from './services/apiClient';
import { MockExamService } from './services/mockExamService';

import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import { AuthPage } from './components/AuthPage';

import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { WelcomeModal } from './components/WelcomeModal';
import type { LearningGoalAnswers } from './components/onboarding/optionConfig';
import { ApplicationSettingsModal } from './components/ApplicationSettingsModal';
import { AccountSettingsPage } from './components/AccountSettingsPage';
import { MobileMenuOverlay } from './components/MobileMenuOverlay';
import { SubscriptionModal } from './components/SubscriptionModal';
import { HelpSupportModal } from './components/HelpSupportModal';
import { InviteFriendsModal } from './components/InviteFriendsModal';
import { NotificationsPanel } from './components/NotificationsPanel';
import { LeftPanel } from './components/LeftPanel';
import { CenterPanel } from './components/CenterPanel';
import { RightPanel } from './components/RightPanel';
import type { LearnerProfileUpdates } from './components/RightPanel';
import { FeedbackModal } from './components/FeedbackModal';
import type {
  MockExamReview,
  MockExamReviewDecision,
  MockExamReviewDecisionChoice,
  RecommendationEngineMode,
  RecommendationPlanResponse,
} from './services/apiClient';
import type { MessageAction, SimulationMode, TestVersion } from './context/conversationContextTypes';
import { serializeLearningGoal } from './constants/focusCategories';
import type { FocusAreaSelection } from './components/FocusAreaCombobox';
import { DisplayUser } from './types/user';
import { UserSettings, FontSize, OnboardingStatus } from './types/settings';
import { applyFontSize } from './utils/fontSize';
import { learnerProfileUpdatesFromAnswers, testVersionFromAnswers } from './utils/onboardingProfile';
import {
  focusFromRecommendedAction,
  recommendedModeFromPlan,
  toRecommendationMessageAction,
} from './utils/recommendationActions';
import { applyTheme } from './utils/theme';
import { MIC_CONSENT_VERSION } from './utils/micConsent';
import type { RecommendedUiIntent } from './utils/recommendationActions';
import { logger } from './logger';
import useMediaQuery from './hooks/useMediaQuery';
import { useFocusTrap } from './hooks/useFocusTrap';
import { useNotifications } from './hooks/useNotifications';
import { useVoicePreview } from './hooks/useVoicePreview';
import { setPreferredInputDeviceId, setPreferredOutputDeviceId } from './utils/audioUtils';
import { analytics } from './analytics';
import { normalizeAppLanguage } from './i18n';
import { I18nProvider } from './i18n/I18nProvider';
import { normalizeVoiceId } from './constants/voices';

try {
  if (amplifyOutputs) {
    Amplify.configure(amplifyOutputs as Parameters<typeof Amplify.configure>[0]);
    logger.info('AWS Amplify Gen 2 ecosystem parameters successfully bound to runtime execution context.');
  }
} catch (configError) {
  logger.warn('Amplify Sandbox metadata file unavailable.', { error: String(configError) });
}

interface ConversationWorkspaceProps {
  readonly apiClientInstance: ApiClient | null;
}

function ConversationWorkspace({ apiClientInstance }: ConversationWorkspaceProps): JSX.Element {
  const { user, profile, logout, loading: authLoading, userSettings, updateUserSettings, updateUserLanguage } = useAuth();
  const { t: tConversation, i18n } = useTranslation('conversation');
  const { t: tCommon } = useTranslation('common');
  const isArabic = i18n.language === 'ar-SA';
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [mobileWorkspace, setMobileWorkspace] = useState<'interview' | 'resources' | 'controls'>('interview');
  const [simulationMode, setSimulationMode] = useState<SimulationMode>('standard');
  const [testVersion, setTestVersion] = useState<TestVersion>(() => {
    try { return localStorage.getItem('immigo_test_version') === '2008' ? '2008' : '2020'; }
    catch { return '2020'; }
  });
  const [includeEnglishSimulation, setIncludeEnglishSimulation] = useState(() => {
    try { return localStorage.getItem('immigo_include_english_simulation') === 'true'; }
    catch { return false; }
  });
  const [questionBankPreferenceOwnerId, setQuestionBankPreferenceOwnerId] = useState<string | null>(null);
  const [questionBankPreferenceError, setQuestionBankPreferenceError] = useState<string | null>(null);
  const currentLanguageCode = normalizeAppLanguage(userSettings.language || profile?.language);
  const [micAccessError, setMicAccessError] = useState<string | null>(null);

  useEffect(() => {
    applyTheme(userSettings.theme);
  }, [userSettings.theme]);

  const previewVoice = useVoicePreview(apiClientInstance);

  // Model preload runs on mount (background, no mic). Microphone is
  // requested lazily inside the Start-tap gesture via vad.start().
  // No pre-gesture getUserMedia here: on iOS a background permission
  // prompt backgrounds the tab and triggers visibilitychange churn.

  const activeVoiceId = normalizeVoiceId(userSettings.ai_voice_id, currentLanguageCode);
  // onboarding_status is the single source of truth for showing the welcome
  // modal. Declared before useConversation so the hook can suppress the legacy
  // chat banner while onboarding is still pending.
  const onboardingStatus: OnboardingStatus = userSettings.onboarding_status ?? 'not_started';
  const showWelcomeModal = onboardingStatus === 'not_started' || onboardingStatus === 'in_progress';
  // F-17 PR-Ia: the hook emits UI intents from click handlers. A ref lets App
  // route them to existing UI state without a setState-in-effect cascade.
  const recommendationUiIntentHandlerRef = useRef<(intent: RecommendedUiIntent) => void>(() => {});
  const manager = useConversation({
    apiClient: apiClientInstance,
    userId: user?.id ?? null,
    voiceId: activeVoiceId,
    simulationMode,
    testVersion,
    includeEnglishSimulation,
    preferredLanguage: currentLanguageCode,
    accountTimezone: userSettings.account_timezone || 'UTC',
    bargeIn: userSettings.barge_in,
    isChatVisible: !isDesktop ? mobileWorkspace === 'interview' : true,
    onboardingStatus,
    welcomeBannerSuppressed: showWelcomeModal,
    onRecommendedUiIntent: intent => recommendationUiIntentHandlerRef.current(intent),
  });
  const [activeExamReviewId, setActiveExamReviewId] = useState<string | null>(null);
  const [examReviewCache, setExamReviewCache] = useState<Record<string, MockExamReview>>({});
  const [examReviewDecisionCache, setExamReviewDecisionCache] = useState<Record<string, MockExamReviewDecision | null>>({});
  const [examReviewProceededCache, setExamReviewProceededCache] = useState<Record<string, boolean>>({});
  const [isExamReviewLoading, setIsExamReviewLoading] = useState(false);
  const [examReviewError, setExamReviewError] = useState<string | null>(null);
  const [isReviewDecisionSaving, setIsReviewDecisionSaving] = useState(false);
  const [reviewDecisionError, setReviewDecisionError] = useState<string | null>(null);
  /** F2: post-report finish_for_now card — shown once per exam, deduplicated by exam ID. */
  const [showFinishCard, setShowFinishCard] = useState(false);
  const [finishCardExamId, setFinishCardExamId] = useState<string | null>(null);
  useEffect(() => {
    if (authLoading || !user || questionBankPreferenceOwnerId === user.id) return;
    let storedVersion: string | null = null;
    let storedEnglish: string | null = null;
    void Promise.resolve().then(() => {
      try {
        storedVersion = localStorage.getItem('immigo_test_version');
        storedEnglish = localStorage.getItem('immigo_include_english_simulation');
      } catch (error) {
        logger.warn('Could not read legacy Question Bank preferences.', { error: String(error) });
      }

      const resolvedVersion = userSettings.question_bank_test_version
        ?? (storedVersion === '2008' ? '2008' : '2020');
      // English simulation is a Question Bank preference, not a welcome flag.
      // Brand-new accounts (not_started) opt in by default; legacy
      // has_seen_welcome is intentionally not consulted here.
      const resolvedEnglish = userSettings.include_english_simulation
        ?? (storedEnglish !== null
          ? storedEnglish === 'true'
          : userSettings.onboarding_status === 'not_started');
      setTestVersion(resolvedVersion);
      setIncludeEnglishSimulation(resolvedEnglish);
      setQuestionBankPreferenceOwnerId(user.id);
      setQuestionBankPreferenceError(null);

      if (userSettings.question_bank_test_version === null
        || userSettings.include_english_simulation === null) {
        void updateUserSettings({
          question_bank_test_version: resolvedVersion,
          include_english_simulation: resolvedEnglish,
        }, { requireDatabase: true }).catch(error => {
          logger.error('Could not migrate Question Bank preferences to account settings.', undefined, {
            userId: user.id,
            error: String(error),
          });
          setQuestionBankPreferenceError(tConversation('workspace.right.questionBankSaveFailed'));
        });
      }
    });
  }, [
    authLoading,
    questionBankPreferenceOwnerId,
    user,
    userSettings.onboarding_status,
    userSettings.include_english_simulation,
    userSettings.question_bank_test_version,
    updateUserSettings,
    tConversation,
  ]);

  useEffect(() => {
    if (!user || questionBankPreferenceOwnerId !== user.id) return;
    try {
      localStorage.setItem('immigo_test_version', testVersion);
      localStorage.setItem('immigo_include_english_simulation', String(includeEnglishSimulation));
    } catch (error) {
      logger.warn('Could not cache Question Bank preferences in this browser.', { error: String(error) });
    }
  }, [testVersion, includeEnglishSimulation, questionBankPreferenceOwnerId, user]);

  const saveQuestionBankPreferences = async (updates: Partial<UserSettings>) => {
    setQuestionBankPreferenceError(null);
    try {
      await updateUserSettings(updates, { requireDatabase: true });
    } catch (error) {
      logger.error('Could not save Question Bank preferences.', undefined, {
        userId: user?.id,
        error: String(error),
      });
      setQuestionBankPreferenceError(tConversation('workspace.right.questionBankSaveFailed'));
    }
  };

  const handleTestVersionChange = (version: TestVersion) => {
    setTestVersion(version);
    void saveQuestionBankPreferences({ question_bank_test_version: version });
  };

  // F-17 PR-Ib: profile writes use the existing settings persistence path and
  // ask for a fresh server plan with the already-supported profile_change trigger.
  const handleUpdateLearnerProfile = async (updates: LearnerProfileUpdates) => {
    await updateUserSettings({
      ...updates,
      learning_profile_updated_at: new Date().toISOString(),
      learning_profile_version: (userSettings.learning_profile_version ?? 0) + 1,
    }, { requireDatabase: true });
    await manager.refreshRecommendationPlan();
  };

  const handleIncludeEnglishSimulationChange = (include: boolean) => {
    setIncludeEnglishSimulation(include);
    void saveQuestionBankPreferences({ include_english_simulation: include });
  };
  useEffect(() => {
    if (!manager.dailySessionSettings) return;
    const settings = manager.dailySessionSettings;
    void Promise.resolve().then(() => {
      setSimulationMode(settings.mode);
      setTestVersion(settings.testVersion);
      setIncludeEnglishSimulation(settings.includeEnglishSimulation);
    });
  }, [manager.dailySessionSettings]);
  const managerInitError = (manager as { initError?: string | null }).initError ?? null;

  const openExamReview = async (examId: string) => {
    setActiveExamReviewId(examId);
    setExamReviewError(null);
    setReviewDecisionError(null);
    const cachedReview = examReviewCache[examId];
    const hasCachedDecision = Object.prototype.hasOwnProperty.call(examReviewDecisionCache, examId);
    const savedDecision = examReviewDecisionCache[examId] ?? null;
    if (cachedReview && hasCachedDecision
      && (savedDecision !== null || examReviewProceededCache[examId] === true)) return;
    if (!apiClientInstance) {
      setExamReviewError(tConversation('workspace.examReview.unavailable'));
      return;
    }
    if (!user?.id) {
      setExamReviewError(tConversation('workspace.examReview.unavailable'));
      return;
    }
    setIsExamReviewLoading(true);
    try {
      const [review, decision, hasProceeded] = await Promise.all([
        cachedReview
          ? Promise.resolve(cachedReview)
          : apiClientInstance.getMockExamFeedback(examId, currentLanguageCode),
        hasCachedDecision
          ? Promise.resolve(savedDecision)
          : MockExamService.getReviewDecision(user.id, examId),
        savedDecision
          ? Promise.resolve(false)
          : MockExamService.hasUserProceededAfterExam(user.id, examId),
      ]);
      if (!cachedReview) setExamReviewCache(previous => ({ ...previous, [examId]: review }));
      setExamReviewDecisionCache(previous => ({ ...previous, [examId]: decision }));
      if (!decision) {
        setExamReviewProceededCache(previous => ({ ...previous, [examId]: hasProceeded }));
      }

      // Capture the AI-recommended learning path so the welcome banner can offer
      // it as a next step after a saved decision.
      if (review.feedback?.recommendedMode) {
        const suggested = review.suggestedFocus ?? [];
        manager.setRecommendedPath({
          mode: review.feedback.recommendedMode,
          focusIds: suggested.map(item => item.id),
          allFocusAreas: suggested.length === 0,
        });
      }
    } catch (error) {
      logger.warn('Could not generate mock exam feedback.', { examId, error: String(error) });
      setExamReviewError(tConversation('workspace.examReview.loadFailed'));
    } finally {
      setIsExamReviewLoading(false);
    }
  };

  const startStandardInterview = async (action: 'new' | 'resume' = 'new') => {
    try {
      const started = await manager.startStandardInterview(action);
      if (started) {
        setSimulationMode('standard');
        setActiveExamReviewId(null);
      }
      return started;
    } catch (error) {
      logger.error('Could not start the Standard Interview.', undefined, { error: String(error) });
      return false;
    }
  };

  const continueWithGoal = async (_goal: string, mode: SimulationMode): Promise<boolean> => {
    // The saved goal pre-fills the focus card; the mode transition now owns
    // the onboarding and starts the first question only after Continue.
    const changed = await manager.changeMode(mode);
    if (!changed) return false;
    setSimulationMode(mode);
    setActiveExamReviewId(null);
    return true;
  };

  const handleFocusOnboardingSubmit = async (selection: FocusAreaSelection) => {
    if (!manager.focusOnboarding) return;
    const goal = serializeLearningGoal(
      selection.selectedIds,
      '',
      testVersion,
      selection.allFocusAreas,
    );
    const started = await manager.submitFocusOnboarding(selection);
    if (!started) return;
    try {
      await updateUserSettings({ learning_goal: goal });
    } catch (error) {
      logger.warn('The focus choice started the first question, but the account goal could not be refreshed in memory.', {
        error: String(error),
      });
    }
  };

  const saveExamReviewDecision = async (
    choice: MockExamReviewDecisionChoice,
    note: string | null,
  ): Promise<MockExamReviewDecision | null> => {
    if (!activeExamReviewId || !user?.id) {
      setReviewDecisionError(tConversation('workspace.examReview.saveFailed'));
      return null;
    }
    setIsReviewDecisionSaving(true);
    setReviewDecisionError(null);
    try {
      const result = await MockExamService.recordReviewDecision(
        user.id,
        activeExamReviewId,
        choice,
        note,
      );
      setExamReviewDecisionCache(previous => ({
        ...previous,
        [activeExamReviewId]: result.decision,
      }));
      if (
        (result.decision.choice === 'practice' || result.decision.choice === 'study')
        && result.decision.note
      ) {
        try {
          await updateUserSettings({ learning_goal: result.decision.note });
        } catch (error) {
          logger.warn('The saved interview decision could not refresh account settings in memory.', {
            examId: activeExamReviewId,
            error: String(error),
          });
          setReviewDecisionError(tConversation('workspace.examReview.goalRefreshFailed'));
        }
      }
      if (!result.wasCreated && (result.decision.choice !== choice || result.decision.note !== note)) {
        setReviewDecisionError(tConversation('workspace.examReview.alreadyDecided'));
      }
      // F2: after a successful finish_for_now, show the post-report card so the
      // learner can start the recommended learning path. Deduplicated by exam ID.
      if (result.decision.choice === 'finish_for_now' && result.wasCreated) {
        setFinishCardExamId(activeExamReviewId);
        setShowFinishCard(true);
      }
      if (result.wasCreated) {
        const recommendedChoice = examReviewCache[activeExamReviewId]?.feedback.recommendedChoice;
        if (recommendedChoice) {
          void MockExamService.recordRecommendationEventForDecision(
            user.id,
            result.decision.choice,
            recommendedChoice,
          );
        }
      }
      return result.decision;
    } catch (error) {
      logger.error('Could not save the Standard Interview decision.', undefined, {
        examId: activeExamReviewId,
        error: String(error),
      });
      setReviewDecisionError(tConversation('workspace.examReview.saveFailed'));
      return null;
    } finally {
      setIsReviewDecisionSaving(false);
    }
  };

  const continueWithReviewDecision = async (decision: MockExamReviewDecision): Promise<boolean> => {
    try {
      if (decision.choice === 'practice' || decision.choice === 'study') {
        if (!decision.note) return false;
        return await continueWithGoal(decision.note, decision.choice);
      }
      if (decision.choice === 'new_interview') {
        return await startStandardInterview('new');
      }
      return false;
    } catch (error) {
      logger.error('Could not continue with the saved interview decision.', undefined, {
        examId: activeExamReviewId,
        choice: decision.choice,
        error: String(error),
      });
      return false;
    }
  };

  const applySavedLearningFocus = async (goal: string): Promise<boolean> => {
    if (simulationMode === 'standard' || !manager.sessionId || !user?.id) return false;
    return continueWithGoal(goal, simulationMode);
  };

  const handleWelcomeAction = async (messageId: string, action: MessageAction) => {
    if (action.kind === 'recommendation') {
      await manager.applyRecommendedAction(action, messageId);
      return;
    }
    if (action.kind === 'learn') {
      setSimulationMode(action.mode);
      const started = await manager.startRecommendedPath(
        action.mode,
        action.focusIds,
        action.allFocusAreas,
      );
      if (started) {
        setActiveExamReviewId(null);
      }
      return;
    }
    if (action.kind === 'ready') {
      // Standard and Practice/Study both gate the first question behind Ready.
      // The hook sends the dedicated modeReady flag when a Learning Mode gate
      // is pending, so the server can use its latest persisted focus.
      await manager.confirmReady(action.label);
      return;
    }
    if (action.kind === 'mode') {
      // Onboarding handoff: start the chosen mode directly. The welcome modal
      // already persisted preferred_mode, so a new daily session seeds it.
      if (action.mode === 'standard') {
        void startStandardInterview('new');
      } else {
        setSimulationMode(action.mode);
        if (manager.sessionId && user?.id) {
          void manager.changeMode(action.mode);
        } else {
          void manager.startRecommendedPath(action.mode, [], true);
        }
      }
      return;
    }
    if (action.kind !== 'exam') return;
    try {
      const started = await manager.chooseWelcomeAction(action.examAction, messageId);
      if (started) {
        setActiveExamReviewId(null);
        setSimulationMode('standard');
      }
    } catch (error) {
      logger.error('Could not start the Standard Interview from the welcome card.', undefined, { error: String(error) });
    }
  };

  /** F2: start the recommended learning path from the post-report finish_for_now card. */
  const continueFinishCard = async () => {
    if (!activeExamReviewId || !user?.id) return;
    const review = examReviewCache[activeExamReviewId];
    if (!review?.feedback?.recommendedMode) return;
    const suggested = review.suggestedFocus ?? [];
    const started = await manager.startRecommendedPath(
      review.feedback.recommendedMode,
      suggested.map(item => item.id),
      suggested.length === 0,
    );
    if (started) {
      setShowFinishCard(false);
      setFinishCardExamId(null);
      setActiveExamReviewId(null);
    }
  };

  const handleSendTextMessage = (text: string) => {
    void manager.sendTextMessage(text);
  };

  const handleSimulationModeChange = (mode: SimulationMode): void => {
    if (mode === simulationMode) return;
    setSimulationMode(mode);
    setActiveExamReviewId(null);
    // Controls is the persistent way to change modes: keep preferred_mode in
    // sync so the next daily session seeds from the learner's latest choice.
    void updateUserSettings({ preferred_mode: mode }).catch(error => {
      logger.error('Could not save the preferred Learning Mode.', undefined, {
        userId: user?.id,
        mode,
        error: String(error),
      });
    });
    if (manager.sessionId && user?.id) {
      void manager.changeMode(mode);
    }
  };

  // ── First-run welcome state ──
  // onboarding_status is the single source of truth. The legacy localStorage
  // key is no longer authoritative and is ignored after migration.
  type WelcomeStep = 'welcome' | 'goal' | 'mode';
  const [welcomeModalStep, setWelcomeModalStep] = useState<WelcomeStep>('welcome');
  const [welcomeSaving, setWelcomeSaving] = useState(false);
  const [welcomeSaveError, setWelcomeSaveError] = useState<string | null>(null);
  const [welcomePending, setWelcomePending] = useState<{ status: OnboardingStatus; mode: SimulationMode | null } | null>(null);
  // If persistence fails and the learner chooses "Continue anyway", dismiss
  // only for this mount so the app is usable without a database round-trip.
  // A later visit can still finish the interrupted onboarding.
  const [welcomeDismissedLocal, setWelcomeDismissedLocal] = useState(false);
  const shouldRenderWelcomeModal = showWelcomeModal && !welcomeDismissedLocal;

  // F-17 PR-G2: a non-persisting plan tells us whether the server has enabled
  // the engine while onboarding is still visible. Off/shadow never reach the
  // three-step branch. The daily banner plan is suppressed until onboarding
  // finishes, so this capability check is the only gate on first run.
  const [capabilityEngineMode, setCapabilityEngineMode] = useState<RecommendationEngineMode>('off');
  let engineOnboardingMode: RecommendationEngineMode = capabilityEngineMode;
  if (engineOnboardingMode === 'off' && manager.recommendationEngineMode !== 'off') {
    engineOnboardingMode = manager.recommendationEngineMode;
  }
  if (manager.recommendationEngineMode === 'on') engineOnboardingMode = 'on';
  const engineOnboarding = engineOnboardingMode === 'on';

  const [onboardingAnswers, setOnboardingAnswers] = useState<LearningGoalAnswers>({});
  const [onboardingSelectedMode, setOnboardingSelectedMode] = useState<SimulationMode | null>(null);
  const [onboardingPlan, setOnboardingPlan] = useState<RecommendationPlanResponse | null>(null);
  const [onboardingPlanLoading, setOnboardingPlanLoading] = useState(false);
  const [onboardingPlanError, setOnboardingPlanError] = useState<string | null>(null);
  const [onboardingProfileError, setOnboardingProfileError] = useState<string | null>(null);

  const onboardingUserIdRef = useRef<string | null>(null);
  const capabilityUserIdRef = useRef<string | null>(null);
  const profileVersionRef = useRef<number | null>(userSettings.learning_profile_version ?? null);
  const profileSavePromiseRef = useRef<Promise<void> | null>(null);
  const profilePendingAnswersRef = useRef<LearningGoalAnswers | null>(null);
  const onboardingPlanRef = useRef<RecommendationPlanResponse | null>(null);
  const onboardingPlanGenerationRef = useRef(0);
  const onboardingShownEventsRef = useRef<Set<string>>(new Set());
  const onboardingDecisionEventsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const nextUserId = user?.id ?? null;
    if (onboardingUserIdRef.current === nextUserId) return;
    onboardingUserIdRef.current = nextUserId;
    onboardingPlanGenerationRef.current += 1;
    capabilityUserIdRef.current = null;
    profilePendingAnswersRef.current = null;
    profileSavePromiseRef.current = null;
    profileVersionRef.current = userSettings.learning_profile_version ?? null;
    onboardingPlanRef.current = null;
    onboardingShownEventsRef.current.clear();
    onboardingDecisionEventsRef.current.clear();
    setCapabilityEngineMode('off');
    setWelcomeModalStep('welcome');
    setWelcomeDismissedLocal(false);
    setWelcomePending(null);
    setWelcomeSaveError(null);
    setWelcomeSaving(false);
    setOnboardingAnswers({});
    setOnboardingSelectedMode(null);
    setOnboardingPlan(null);
    setOnboardingPlanLoading(false);
    setOnboardingPlanError(null);
    setOnboardingProfileError(null);
  }, [user?.id, userSettings.learning_profile_version]);

  useEffect(() => {
    const version = userSettings.learning_profile_version ?? null;
    if (version !== null && (profileVersionRef.current === null || version > profileVersionRef.current)) {
      profileVersionRef.current = version;
    }
  }, [userSettings.learning_profile_version]);

  useEffect(() => {
    if (!showWelcomeModal || !apiClientInstance || !user?.id) return;
    if (capabilityUserIdRef.current === user.id) return;
    const requestedUserId = user.id;
    capabilityUserIdRef.current = user.id;
    void apiClientInstance.postRecommendationPlan({
      trigger: 'onboarding',
      persist: false,
      testVersion,
    }).then(response => {
      if (capabilityUserIdRef.current === requestedUserId) setCapabilityEngineMode(response.engineMode);
    }).catch(error => {
      if (capabilityUserIdRef.current !== requestedUserId) return;
      setCapabilityEngineMode('off');
      logger.warn('Onboarding engine capability check failed (non-fatal).', { error: String(error) });
    });
  }, [apiClientInstance, showWelcomeModal, testVersion, user?.id]);

  const recordOnboardingPlanEvent = useCallback(async (
    response: RecommendationPlanResponse | null,
    event: 'shown' | 'accepted' | 'overridden',
  ): Promise<void> => {
    const snapshotId = response?.snapshotId;
    const actionId = response?.plan.primary?.id;
    if (!apiClientInstance || !snapshotId || !actionId) return;
    const seen = event === 'shown'
      ? onboardingShownEventsRef.current
      : onboardingDecisionEventsRef.current;
    const key = event === 'shown' ? snapshotId : `${snapshotId}:decision`;
    if (seen.has(key)) return;
    seen.add(key);
    try {
      await apiClientInstance.postRecommendationEvent({
        snapshotId,
        actionId,
        event,
        surface: 'onboarding',
      });
    } catch (error) {
      logger.warn('Onboarding recommendation event could not be recorded.', { event, error: String(error) });
    }
  }, [apiClientInstance]);

  const saveOnboardingProfile = (answers: LearningGoalAnswers): Promise<void> => {
    profilePendingAnswersRef.current = answers;
    setOnboardingAnswers(answers);
    setWelcomeSaveError(null);
    setOnboardingProfileError(null);
    setWelcomeSaving(true);
    const task = (async () => {
      try {
        const updates = learnerProfileUpdatesFromAnswers(answers, {
          updatedAt: new Date().toISOString(),
          previousVersion: profileVersionRef.current,
        });
        await updateUserSettings(updates, { requireDatabase: true });
        profileVersionRef.current = updates.learning_profile_version ?? profileVersionRef.current;
        const nextTestVersion = testVersionFromAnswers(answers);
        if (nextTestVersion !== null) setTestVersion(nextTestVersion);
      } catch (error) {
        setOnboardingProfileError(error instanceof Error ? error.message : tCommon('onboarding.saveError'));
        logger.warn('Could not save onboarding profile answers.', { error: String(error) });
      } finally {
        setWelcomeSaving(false);
      }
    })();
    profileSavePromiseRef.current = task;
    return task;
  };

  const retryOnboardingProfileSave = () => {
    const answers = profilePendingAnswersRef.current;
    if (answers) void saveOnboardingProfile(answers);
  };

  const loadOnboardingPlan = async (): Promise<RecommendationPlanResponse | null> => {
    if (!apiClientInstance || !user?.id) {
      setOnboardingPlan(null);
      onboardingPlanRef.current = null;
      setOnboardingPlanError(tCommon('onboarding.mode.loadError'));
      return null;
    }
    const generation = ++onboardingPlanGenerationRef.current;
    setOnboardingPlanLoading(true);
    setOnboardingPlanError(null);
    try {
      const response = await apiClientInstance.postRecommendationPlan({ trigger: 'onboarding', testVersion });
      if (generation !== onboardingPlanGenerationRef.current) return null;
      setOnboardingPlan(response);
      onboardingPlanRef.current = response;
      if (response.engineMode === 'on') void recordOnboardingPlanEvent(response, 'shown');
      return response;
    } catch (error) {
      if (generation !== onboardingPlanGenerationRef.current) return null;
      logger.warn('Onboarding recommendation plan failed (non-fatal).', { error: String(error) });
      setOnboardingPlan(null);
      onboardingPlanRef.current = null;
      setOnboardingPlanError(tCommon('onboarding.mode.loadError'));
      return null;
    } finally {
      if (generation === onboardingPlanGenerationRef.current) setOnboardingPlanLoading(false);
    }
  };

  const startOnboardingMode = (mode: SimulationMode, plan: RecommendationPlanResponse | null) => {
    const primary = plan?.engineMode === 'on'
      ? toRecommendationMessageAction(plan.plan.primary, plan.snapshotId, 'primary', key => key)
      : null;
    const focus = primary
      ? focusFromRecommendedAction(primary)
      : { focusIds: [], allFocusAreas: true };
    manager.setRecommendedPath({ mode, ...focus });
    void manager.beginOnboardingHandoff(mode, false);
    setWelcomeModalStep('welcome');
    if (mode === 'standard') {
      void startStandardInterview('new');
      return;
    }
    setSimulationMode(mode);
    void manager.startRecommendedPath(mode, focus.focusIds, focus.allFocusAreas);
  };

  const persistOnboarding = async (
    status: OnboardingStatus,
    mode: SimulationMode | null,
  ): Promise<boolean> => {
    if (!user?.id) return false;
    setWelcomePending({ status, mode });
    setWelcomeSaving(true);
    setWelcomeSaveError(null);
    try {
      const now = new Date().toISOString();
      await updateUserSettings({
        onboarding_status: status,
        ...(status === 'completed' ? { onboarding_completed_at: now } : {}),
        ...(status === 'skipped' ? { onboarding_skipped_at: now } : {}),
        ...(mode ? { preferred_mode: mode } : {}),
        has_seen_welcome: status !== 'not_started',
      }, { requireDatabase: true });
      setWelcomePending(null);
      setWelcomeSaving(false);
      return true;
    } catch (error) {
      setWelcomeSaveError(error instanceof Error ? error.message : 'Could not save your choice.');
      setWelcomeSaving(false);
      return false;
    }
  };

  const commitOnboardingMode = async (): Promise<boolean> => {
    const mode = onboardingSelectedMode
      ?? recommendedModeFromPlan(onboardingPlanRef.current)
      ?? 'standard';
    const ok = await persistOnboarding('completed', mode);
    if (!ok) return false;
    startOnboardingMode(mode, onboardingPlanRef.current);
    return true;
  };

  const persistOnboardingRetry = async () => {
    const pending = welcomePending;
    if (!pending) return;
    const ok = await persistOnboarding(pending.status, pending.mode);
    if (!ok) return;
    if (pending.status === 'skipped') {
      await manager.beginOnboardingHandoff('standard', true);
      setWelcomeModalStep('welcome');
      return;
    }
    if (pending.status === 'in_progress') {
      setWelcomeModalStep('goal');
      return;
    }
    if (pending.status === 'completed' && pending.mode) {
      startOnboardingMode(pending.mode, onboardingPlanRef.current);
    }
  };

  const handleWelcomeSkip = async (_mode?: SimulationMode) => {
    setWelcomeSaveError(null);
    // D-04: every skip and every plan failure lands in Standard, regardless of
    // the older engine/Practice wording. Never auto-start a session here.
    const ok = await persistOnboarding('skipped', 'standard');
    if (!ok) return; // stays open with error panel + continue anyway
    await manager.beginOnboardingHandoff('standard', true);
    setWelcomeModalStep('welcome');
  };

  const handleWelcomeClose = async () => {
    // X / Escape on any step counts as a skip → Standard, never re-prompt.
    await handleWelcomeSkip();
  };

  const handleWelcomeStart = async () => {
    setWelcomeSaveError(null);
    if (!engineOnboarding) {
      setWelcomeModalStep('mode');
      return;
    }
    const ok = await persistOnboarding('in_progress', null);
    if (!ok) return;
    setWelcomeModalStep('goal');
  };

  const handleWelcomeBack = () => {
    setWelcomeSaveError(null);
    setWelcomeModalStep(engineOnboarding && welcomeModalStep === 'mode' ? 'goal' : 'welcome');
  };

  const handleWelcomeGoalSkip = () => {
    setWelcomeSaveError(null);
    setOnboardingProfileError(null);
  };

  const handleWelcomeContinue = async () => {
    setWelcomeSaveError(null);
    if (!engineOnboarding) return;
    if (welcomeModalStep === 'goal') {
      const pendingSave = profileSavePromiseRef.current;
      if (pendingSave) await pendingSave;
      profileSavePromiseRef.current = null;
      // An unavailable or failed plan still renders Step 3 with no selection.
      await loadOnboardingPlan();
      setWelcomeModalStep('mode');
      return;
    }
    if (welcomeModalStep === 'mode') await commitOnboardingMode();
  };

  const handleWelcomeContinueAnyway = async () => {
    if (onboardingProfileError) {
      setOnboardingProfileError(null);
      profileSavePromiseRef.current = null;
      setWelcomeSaving(false);
      if (welcomeModalStep === 'goal') {
        await loadOnboardingPlan();
        setWelcomeModalStep('mode');
        return;
      }
      if (welcomeModalStep === 'mode') {
        await commitOnboardingMode();
        return;
      }
    }
    const pending = welcomePending;
    setWelcomeDismissedLocal(true);
    setWelcomePending(null);
    setWelcomeSaveError(null);
    setWelcomeSaving(false);
    // Finish the handoff locally without claiming it was persisted.
    if (pending?.status === 'skipped') {
      void manager.beginOnboardingHandoff('standard', true);
      return;
    }
    if (pending?.status === 'in_progress') {
      setWelcomeModalStep(engineOnboarding ? 'goal' : 'mode');
      return;
    }
    if (pending?.status === 'completed' && pending.mode) {
      startOnboardingMode(pending.mode, onboardingPlanRef.current);
    }
  };

  const handleWelcomeModeSelect = async (mode: SimulationMode) => {
    if (!engineOnboarding) {
      setWelcomeSaveError(null);
      const ok = await persistOnboarding('completed', mode);
      if (!ok) return; // stays open with error panel; choice not silently changed
      setWelcomeSaving(false);
      // Queue the deterministic continuation before starting the mode.
      void manager.beginOnboardingHandoff(mode, false);
      setWelcomeModalStep('welcome');
      if (mode === 'standard') {
        void startStandardInterview('new');
      } else {
        setSimulationMode(mode);
        void manager.startRecommendedPath(mode, [], true);
      }
      return;
    }
    // In the engine flow a card click is a choice, not a commit. Continue owns
    // persistence and the event so an abandoned Step 3 saves nothing.
    setWelcomeSaveError(null);
    setOnboardingProfileError(null);
    setOnboardingSelectedMode(mode);
  };

  const handleOnboardingRecommendationEvent = (event: 'accepted' | 'overridden') => {
    void recordOnboardingPlanEvent(onboardingPlanRef.current, event);
  };

  const [showAppSettings, setShowAppSettings] = useState(false);
  const [showAccountSettings, setShowAccountSettings] = useState(false);
  const [showSubscription, setShowSubscription] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showHelpSupport, setShowHelpSupport] = useState(false);
  const [showInviteFriends, setShowInviteFriends] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  // F-17 PR-Ia: open the existing UI that a plan action asks for. No new modal
  // or profile flow is introduced here; those arrive with the later surfaces.
  // The handler is invoked from a click path, never synchronously in an effect.
  useEffect(() => {
    recommendationUiIntentHandlerRef.current = intent => {
      switch (intent.kind) {
        case 'enable_english':
          handleIncludeEnglishSimulationChange(true);
          break;
        case 'open_account_settings':
          setShowAccountSettings(true);
          break;
        case 'open_app_settings':
          setShowAppSettings(true);
          break;
        case 'open_learning_goals':
          if (!isDesktop) setMobileWorkspace('resources');
          break;
        case 'close_actions':
          break;
      }
    };
  });

  const {
    notifications,
    unreadCount,
    addNotification,
    markRead,
    markAllRead,
    clearAll,
  } = useNotifications({
    userId: user?.id ?? null,
    settings: userSettings,
  });

  // Persisted device choices are applied before the next session starts. The
  // VAD helper reads this module-level preference when it opens the mic, and
  // the shared Polly element re-routes on creation/update.
  useEffect(() => {
    setPreferredInputDeviceId(userSettings.input_device_id ?? null);
  }, [userSettings.input_device_id]);

  useEffect(() => {
    setPreferredOutputDeviceId(userSettings.output_device_id ?? null);
  }, [userSettings.output_device_id]);

  const previousSessionActiveRef = useRef(false);
  useEffect(() => {
    const wasActive = previousSessionActiveRef.current;
    previousSessionActiveRef.current = manager.isSessionActive;
    if (!wasActive || manager.isSessionActive) return;
    if (manager.conversationHistory.length === 0) return;
    addNotification({
      type: 'session',
      title: tCommon('notifications.sessionCompleteTitle'),
      body: tCommon('notifications.sessionCompleteBody', { count: manager.conversationHistory.length }),
    });
  }, [addNotification, manager.conversationHistory.length, manager.isSessionActive, tCommon]);

  // ── Panel collapse state ──
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  const displayUser: DisplayUser = {
    name: profile?.full_name || user?.email || 'User',
    initials: (() => {
      const fullName = profile?.full_name?.trim();
      if (fullName) {
        const parts = fullName.split(/\s+/);
        if (parts.length >= 2) {
          return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
        }
        return parts[0].substring(0, 2).toUpperCase();
      }
      return (user?.email || 'U').substring(0, 2).toUpperCase();
    })(),
  };

  const handleSettingChange = (key: keyof UserSettings, value: unknown) => {
    if (key === 'font_size') applyFontSize(value as FontSize);
    void updateUserSettings({ [key]: value } as Partial<UserSettings>);
  };
  const isFocusMode = leftCollapsed && rightCollapsed;
  const toggleFocusMode = () => {
    const shouldCollapse = !isFocusMode;
    setLeftCollapsed(shouldCollapse);
    setRightCollapsed(shouldCollapse);
  };

  // ── Mobile layout ──
  if (!isDesktop) {
    return (
      <div className="flex flex-col h-dvh w-full bg-immigo-gray-50 dark:bg-gray-900 text-deep-navy dark:text-gray-100 font-sans antialiased overflow-hidden">
        {shouldRenderWelcomeModal && (
          <WelcomeModal
            userName={displayUser.name}
            initialStep={welcomeModalStep}
            onStart={handleWelcomeStart}
            onContinue={handleWelcomeContinue}
            onGoalSkip={handleWelcomeGoalSkip}
            onBack={handleWelcomeBack}
            onClose={handleWelcomeClose}
            onSelectMode={handleWelcomeModeSelect}
            onSkip={handleWelcomeSkip}
            saving={welcomeSaving}
            saveError={welcomeSaveError}
            onRetry={persistOnboardingRetry}
            onContinueAnyway={handleWelcomeContinueAnyway}
            engineMode={engineOnboardingMode}
            plan={onboardingPlan}
            planLoading={onboardingPlanLoading}
            planError={onboardingPlanError}
            answers={onboardingAnswers}
            selectedMode={onboardingSelectedMode}
            onProfileAnswersChange={answers => { void saveOnboardingProfile(answers); }}
            profileSaveError={onboardingProfileError}
            onRetryProfileSave={retryOnboardingProfileSave}
            onRecommendationEvent={handleOnboardingRecommendationEvent}
          />
        )}
        {showAppSettings && (
          <ApplicationSettingsModal
            isOpen={showAppSettings}
            settings={userSettings}
            isDesktop={false}
            isSessionActive={manager.isSessionActive || manager.isVoiceSessionActive}
            onClose={() => setShowAppSettings(false)}
            onVoicePreview={(voiceId, language, voiceName) => { void previewVoice(voiceId, language, voiceName); }}
            onSave={async (newSettings) => { await updateUserSettings(newSettings); }}
          />
        )}
        {showAccountSettings && (
          <AccountSettingsPage onNavigateBack={() => setShowAccountSettings(false)} isDesktop={false} />
        )}
        {showSubscription && <SubscriptionModal isOpen={showSubscription} onClose={() => setShowSubscription(false)} />}
        {showHelpSupport && <HelpSupportModal isOpen={showHelpSupport} onClose={() => setShowHelpSupport(false)} />}
        {showInviteFriends && <InviteFriendsModal isOpen={showInviteFriends} onClose={() => setShowInviteFriends(false)} />}
        {showNotifications && (
          <NotificationsPanel
            isOpen={showNotifications}
            onClose={() => setShowNotifications(false)}
            notifications={notifications}
            unreadCount={unreadCount}
            onMarkRead={markRead}
            onMarkAllRead={markAllRead}
            onClearAll={clearAll}
            settings={userSettings}
            onSettingChange={handleSettingChange}
          />
        )}
        <MobileMenuOverlay
          isOpen={showMobileMenu}
          onClose={() => setShowMobileMenu(false)}
          onOpenAppSettings={() => { setShowMobileMenu(false); setShowAppSettings(true); }}
          onOpenAccountSettings={() => { setShowMobileMenu(false); setShowAccountSettings(true); }}
          onManageSubscription={() => { setShowMobileMenu(false); setShowSubscription(true); }}
          onOpenHelpSupport={() => { setShowMobileMenu(false); setShowHelpSupport(true); }}
          onOpenInviteFriends={() => { setShowMobileMenu(false); setShowInviteFriends(true); }}
          onSignOut={logout}
          user={displayUser}
        />
        <Header
          displayUser={displayUser}
          userSettings={userSettings}
          onOpenAppSettings={() => setShowAppSettings(true)}
          onOpenAccountSettings={() => setShowAccountSettings(true)}
          onSignOut={logout}
          onToggleMobileMenu={() => setShowMobileMenu(true)}
          onSettingChange={handleSettingChange}
          currentLanguageCode={currentLanguageCode}
          onLanguageChange={(code) => { void updateUserLanguage(code); }}
          notificationCount={unreadCount}
          onOpenNotifications={() => setShowNotifications(true)}
        />
        <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
          {mobileWorkspace === 'resources' && (
            <LeftPanel
              isCollapsed={false}
              isMobile
              onToggleCollapse={() => setMobileWorkspace('interview')}
              liveStats={manager.liveStats}
              conversationLength={manager.conversationHistory.length}
              userId={user?.id}
              accountTimezone={userSettings.account_timezone || 'UTC'}
              learningGoal={userSettings.learning_goal}
              weeklyGradedAnswerTarget={userSettings.weekly_graded_answer_target}
              simulationMode={simulationMode}
              canApplySavedFocus={Boolean(manager.sessionId && user?.id)}
              onApplySavedFocus={applySavedLearningFocus}
              isGeneratingProgressReport={manager.isGeneratingProgressReport}
            />
          )}
          {mobileWorkspace === 'interview' && (
            <CenterPanel
              conversationHistory={manager.conversationHistory}
              displayUser={displayUser}
              interimTranscript={manager.interimTranscript}
              appStatus={manager.appStatus}
              standardInterviewElapsedSeconds={manager.standardInterviewElapsedSeconds}
              isModelLoading={manager.isModelLoading}
              isVadReady={manager.isVadReady}
              isSessionActive={manager.isVoiceSessionActive}
              isVoiceSessionActive={manager.isVoiceSessionActive}
              errorMessage={manager.errorMessage}
              hasMoreHistory={manager.hasMoreHistory}
              onSendMessage={handleSendTextMessage}
              onStartSession={manager.startVoiceMode}
              onEndSession={manager.stopVoiceMode}
              micConsentVersion={userSettings.mic_consent_version}
              onMicConsent={async () => { await updateUserSettings({ mic_consent_version: MIC_CONSENT_VERSION }); }}
              onPrepareMic={manager.prepareVoiceCapture}
              onReleasePreparedMic={manager.releasePreparedVoiceCapture}
              micAccessError={manager.micError ?? micAccessError}
              onClearMicAccessError={() => { setMicAccessError(null); manager.clearMicError(); }}
              initError={managerInitError}
              isAudioRetryPending={manager.isAudioRetryPending}
              onLoadOlder={manager.loadOlderMessages}
              onClearError={manager.clearError}
              transitionError={manager.transitionError}
              onClearTransitionError={manager.clearTransitionError}
              focusOnboarding={manager.focusOnboarding}
          learningGoal={userSettings.learning_goal}
          testVersion={testVersion}
          onFocusOnboardingSubmit={handleFocusOnboardingSubmit}
          onOpenExamReview={openExamReview}
              onMessageAction={handleWelcomeAction}
              onDismissMessageAction={(messageId, action) => {
                void manager.dismissRecommendedAction(messageId, action);
              }}
            />
          )}
          {mobileWorkspace === 'controls' && (
            <RightPanel
              isCollapsed={false}
              isMobile
              onToggleCollapse={() => setMobileWorkspace('interview')}
              simulationMode={simulationMode}
              onSimulationModeChange={handleSimulationModeChange}
              hasUnfinishedStandardInterview={manager.hasUnfinishedStandardInterview}
              isCheckingStandardInterview={manager.isCheckingStandardInterview}
              standardInterviewLookupFailed={manager.standardInterviewLookupFailed}
              onRetryStandardInterviewLookup={() => { void manager.refreshStandardInterviewLookup(); }}
              onResumeStandardInterview={() => { void startStandardInterview('resume'); }}
              onStartNewStandardInterview={() => { void startStandardInterview('new'); }}
              testVersion={testVersion}
              onTestVersionChange={handleTestVersionChange}
              includeEnglishSimulation={includeEnglishSimulation}
              onIncludeEnglishSimulationChange={handleIncludeEnglishSimulationChange}
              questionBankPreferenceError={questionBankPreferenceError}
              userId={user?.id}
              currentItemId={manager.currentItemId}
              onClearSession={manager.clearConversation}
              onDownloadTranscript={manager.downloadTranscript}
              conversationLength={manager.conversationHistory.length}
              appStatus={manager.appStatus}
              learningGoal={userSettings.learning_goal}
              weeklyGradedAnswerTarget={userSettings.weekly_graded_answer_target}
              onUpdateLearningGoals={updates => updateUserSettings(updates)}
              engineMode={manager.recommendationEngineMode}
              recommendationPanel={manager.recommendationPanel}
              onApplyRecommendedAction={action => { void manager.applyRecommendedAction(action, undefined, 'right_panel'); }}
              learnerProfile={{
                learning_motivation: userSettings.learning_motivation,
                interview_timeframe: userSettings.interview_timeframe,
                self_rated_civics: userSettings.self_rated_civics,
                spoken_english_level: userSettings.spoken_english_level,
                n400_filing_window: userSettings.n400_filing_window,
                age_residency_exception: userSettings.age_residency_exception,
              }}
              onUpdateLearnerProfile={handleUpdateLearnerProfile}
            />
          )}
        </div>
        <nav className="grid grid-cols-3 border-t border-immigo-gray-200 bg-star-white shrink-0" aria-label={tConversation('workspace.mobile.navigation')}>
          <button
            type="button"
            onClick={() => setMobileWorkspace('resources')}
            aria-current={mobileWorkspace === 'resources' ? 'page' : undefined}
            className={`flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap px-0.5 py-2 text-xs font-semibold leading-none min-[360px]:gap-1.5 min-[360px]:text-[0.8125rem] sm:text-sm ${mobileWorkspace === 'resources' ? 'text-art-blue-700 bg-art-blue-50' : 'text-immigo-gray-600'} ${isArabic ? 'flex-row-reverse' : 'flex-row'}`}
          >
            <BookOpen className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
            <span className="min-w-0 truncate">{tConversation('workspace.mobile.resources')}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileWorkspace('interview')}
            aria-current={mobileWorkspace === 'interview' ? 'page' : undefined}
            className={`flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap px-0.5 py-2 text-xs font-semibold leading-none min-[360px]:gap-1.5 min-[360px]:text-[0.8125rem] sm:text-sm ${mobileWorkspace === 'interview' ? 'text-art-blue-700 bg-art-blue-50' : 'text-immigo-gray-600'} ${isArabic ? 'flex-row-reverse' : 'flex-row'}`}
          >
            <MessageSquare className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
            <span className="min-w-0 truncate">{tConversation('workspace.mobile.interview')}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileWorkspace('controls')}
            aria-current={mobileWorkspace === 'controls' ? 'page' : undefined}
            className={`flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap px-0.5 py-2 text-xs font-semibold leading-none min-[360px]:gap-1.5 min-[360px]:text-[0.8125rem] sm:text-sm ${mobileWorkspace === 'controls' ? 'text-art-blue-700 bg-art-blue-50' : 'text-immigo-gray-600'} ${isArabic ? 'flex-row-reverse' : 'flex-row'}`}
          >
            <SlidersHorizontal className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
            <span className="min-w-0 truncate">{tConversation('workspace.mobile.controls')}</span>
          </button>
        </nav>
        <Footer />
        <FeedbackModal
          key={activeExamReviewId ?? 'no-exam-review'}
          isOpen={Boolean(activeExamReviewId)}
          examId={activeExamReviewId ?? ''}
          onClose={() => setActiveExamReviewId(null)}
          isLoading={isExamReviewLoading}
          review={activeExamReviewId ? examReviewCache[activeExamReviewId] ?? null : null}
          decision={activeExamReviewId ? examReviewDecisionCache[activeExamReviewId] ?? null : null}
          showNextStep={!activeExamReviewId
            || Boolean(examReviewDecisionCache[activeExamReviewId])
            || examReviewProceededCache[activeExamReviewId] !== true}
          decisionSaving={isReviewDecisionSaving}
          decisionError={reviewDecisionError}
          error={examReviewError}
          onSaveDecision={saveExamReviewDecision}
          onContinueDecision={continueWithReviewDecision}
          onRetry={() => { if (activeExamReviewId) void openExamReview(activeExamReviewId); }}
        />
        {showFinishCard && finishCardExamId === activeExamReviewId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl max-w-md w-full p-6">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
                {tConversation('workspace.examReview.cardTitle')}
              </h2>
              <p className="text-gray-600 dark:text-gray-300 mb-4">
                {tConversation('workspace.examReview.finishCardDescription', {
                  mode: examReviewCache[activeExamReviewId!]?.feedback?.recommendedMode === 'practice'
                    ? tConversation('workspace.right.practice.label')
                    : tConversation('workspace.right.study.label'),
                })}
              </p>
              <button
                type="button"
                onClick={continueFinishCard}
                className="w-full btn-primary"
              >
                {tConversation('workspace.examReview.startRecommendedPath')}
              </button>
              <button
                type="button"
                onClick={() => { setShowFinishCard(false); setFinishCardExamId(null); }}
                className="w-full mt-2 btn-secondary"
              >
                {tConversation('workspace.examReview.maybeLater')}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── Desktop three-panel layout ──
  return (
    <div className="flex flex-col h-dvh w-full bg-immigo-gray-50 dark:bg-gray-900 text-deep-navy dark:text-gray-100 font-sans antialiased overflow-hidden">

      {/* Modals / Overlays */}
      {shouldRenderWelcomeModal && (
        <WelcomeModal
          userName={displayUser.name}
          initialStep={welcomeModalStep}
          onStart={handleWelcomeStart}
          onContinue={handleWelcomeContinue}
          onGoalSkip={handleWelcomeGoalSkip}
          onBack={handleWelcomeBack}
          onClose={handleWelcomeClose}
          onSelectMode={handleWelcomeModeSelect}
          onSkip={handleWelcomeSkip}
          saving={welcomeSaving}
          saveError={welcomeSaveError}
          onRetry={persistOnboardingRetry}
          onContinueAnyway={handleWelcomeContinueAnyway}
          engineMode={engineOnboardingMode}
          plan={onboardingPlan}
          planLoading={onboardingPlanLoading}
          planError={onboardingPlanError}
          answers={onboardingAnswers}
          selectedMode={onboardingSelectedMode}
          onProfileAnswersChange={answers => { void saveOnboardingProfile(answers); }}
          profileSaveError={onboardingProfileError}
          onRetryProfileSave={retryOnboardingProfileSave}
          onRecommendationEvent={handleOnboardingRecommendationEvent}
        />
      )}

      {showAppSettings && (
        <ApplicationSettingsModal
          isOpen={showAppSettings}
          settings={userSettings}
          isDesktop={isDesktop}
          isSessionActive={manager.isSessionActive || manager.isVoiceSessionActive}
          onClose={() => setShowAppSettings(false)}
          onVoicePreview={(voiceId, language, voiceName) => { void previewVoice(voiceId, language, voiceName); }}
          onSave={async (newSettings) => { await updateUserSettings(newSettings); }}
        />
      )}

      {showAccountSettings && (
        <AccountSettingsPage onNavigateBack={() => setShowAccountSettings(false)} isDesktop={isDesktop} />
      )}

      {showSubscription && <SubscriptionModal isOpen={showSubscription} onClose={() => setShowSubscription(false)} />}

      {showHelpSupport && <HelpSupportModal isOpen={showHelpSupport} onClose={() => setShowHelpSupport(false)} />}
      {showInviteFriends && <InviteFriendsModal isOpen={showInviteFriends} onClose={() => setShowInviteFriends(false)} />}
      {showNotifications && (
        <NotificationsPanel
          isOpen={showNotifications}
          onClose={() => setShowNotifications(false)}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkRead={markRead}
          onMarkAllRead={markAllRead}
          onClearAll={clearAll}
          settings={userSettings}
          onSettingChange={handleSettingChange}
        />
      )}

      <MobileMenuOverlay
        isOpen={showMobileMenu}
        onClose={() => setShowMobileMenu(false)}
        onOpenAppSettings={() => { setShowMobileMenu(false); setShowAppSettings(true); }}
        onOpenAccountSettings={() => { setShowMobileMenu(false); setShowAccountSettings(true); }}
        onManageSubscription={() => { setShowMobileMenu(false); setShowSubscription(true); }}
        onOpenHelpSupport={() => { setShowMobileMenu(false); setShowHelpSupport(true); }}
        onOpenInviteFriends={() => { setShowMobileMenu(false); setShowInviteFriends(true); }}
        onSignOut={logout}
        user={displayUser}
      />

      {/* Top Navigation */}
      <Header
        displayUser={displayUser}
        userSettings={userSettings}
        onOpenAppSettings={() => setShowAppSettings(true)}
        onOpenAccountSettings={() => setShowAccountSettings(true)}
        onSignOut={logout}
        onToggleMobileMenu={() => setShowMobileMenu(true)}
        onSettingChange={handleSettingChange}
        currentLanguageCode={currentLanguageCode}
        onLanguageChange={(code) => { void updateUserLanguage(code); }}
        notificationCount={unreadCount}
        onOpenNotifications={() => setShowNotifications(true)}
      />

      {/* Three-column workspace */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* LEFT PANEL */}
        <LeftPanel
          isCollapsed={leftCollapsed}
          onToggleCollapse={() => setLeftCollapsed(p => !p)}
          liveStats={manager.liveStats}
          conversationLength={manager.conversationHistory.length}
          userId={user?.id}
          accountTimezone={userSettings.account_timezone || 'UTC'}
          learningGoal={userSettings.learning_goal}
          weeklyGradedAnswerTarget={userSettings.weekly_graded_answer_target}
          simulationMode={simulationMode}
          canApplySavedFocus={Boolean(manager.sessionId && user?.id)}
          onApplySavedFocus={applySavedLearningFocus}
          isGeneratingProgressReport={manager.isGeneratingProgressReport}
        />

        {/* CENTER PANEL */}
        <CenterPanel
          conversationHistory={manager.conversationHistory}
          displayUser={displayUser}
          interimTranscript={manager.interimTranscript}
          appStatus={manager.appStatus}
          standardInterviewElapsedSeconds={manager.standardInterviewElapsedSeconds}
          isModelLoading={manager.isModelLoading}
          isVadReady={manager.isVadReady}
          isSessionActive={manager.isVoiceSessionActive}
          isVoiceSessionActive={manager.isVoiceSessionActive}
          errorMessage={manager.errorMessage}
          hasMoreHistory={manager.hasMoreHistory}
          onSendMessage={handleSendTextMessage}
          onStartSession={manager.startVoiceMode}
          onEndSession={manager.stopVoiceMode}
          micConsentVersion={userSettings.mic_consent_version}
          onMicConsent={async () => { await updateUserSettings({ mic_consent_version: MIC_CONSENT_VERSION }); }}
          onPrepareMic={manager.prepareVoiceCapture}
          onReleasePreparedMic={manager.releasePreparedVoiceCapture}
          micAccessError={manager.micError ?? micAccessError}
          onClearMicAccessError={() => { setMicAccessError(null); manager.clearMicError(); }}
          initError={managerInitError}
          isAudioRetryPending={manager.isAudioRetryPending}
          onLoadOlder={manager.loadOlderMessages}
          onClearError={manager.clearError}
          transitionError={manager.transitionError}
          onClearTransitionError={manager.clearTransitionError}
          focusOnboarding={manager.focusOnboarding}
          learningGoal={userSettings.learning_goal}
          testVersion={testVersion}
          onFocusOnboardingSubmit={handleFocusOnboardingSubmit}
          onOpenExamReview={openExamReview}
          onMessageAction={handleWelcomeAction}
          onDismissMessageAction={(messageId, action) => {
            void manager.dismissRecommendedAction(messageId, action);
          }}
          onToggleFocus={toggleFocusMode}
          isFocusMode={isFocusMode}
        />

        {/* RIGHT PANEL */}
        <RightPanel
          isCollapsed={rightCollapsed}
          onToggleCollapse={() => setRightCollapsed(p => !p)}
          simulationMode={simulationMode}
          onSimulationModeChange={handleSimulationModeChange}
          hasUnfinishedStandardInterview={manager.hasUnfinishedStandardInterview}
          isCheckingStandardInterview={manager.isCheckingStandardInterview}
          standardInterviewLookupFailed={manager.standardInterviewLookupFailed}
          onRetryStandardInterviewLookup={() => { void manager.refreshStandardInterviewLookup(); }}
          onResumeStandardInterview={() => { void startStandardInterview('resume'); }}
          onStartNewStandardInterview={() => { void startStandardInterview('new'); }}
          testVersion={testVersion}
          onTestVersionChange={handleTestVersionChange}
          includeEnglishSimulation={includeEnglishSimulation}
          onIncludeEnglishSimulationChange={handleIncludeEnglishSimulationChange}
          questionBankPreferenceError={questionBankPreferenceError}
          userId={user?.id}
          currentItemId={manager.currentItemId}
          onClearSession={manager.clearConversation}
          onDownloadTranscript={manager.downloadTranscript}
          conversationLength={manager.conversationHistory.length}
          appStatus={manager.appStatus}
          learningGoal={userSettings.learning_goal}
          weeklyGradedAnswerTarget={userSettings.weekly_graded_answer_target}
          onUpdateLearningGoals={updates => updateUserSettings(updates)}
          engineMode={manager.recommendationEngineMode}
          recommendationPanel={manager.recommendationPanel}
          onApplyRecommendedAction={action => { void manager.applyRecommendedAction(action, undefined, 'right_panel'); }}
          learnerProfile={{
            learning_motivation: userSettings.learning_motivation,
            interview_timeframe: userSettings.interview_timeframe,
            self_rated_civics: userSettings.self_rated_civics,
            spoken_english_level: userSettings.spoken_english_level,
            n400_filing_window: userSettings.n400_filing_window,
            age_residency_exception: userSettings.age_residency_exception,
          }}
          onUpdateLearnerProfile={handleUpdateLearnerProfile}
        />
      </div>

      <Footer />

      <FeedbackModal
        key={activeExamReviewId ?? 'no-exam-review'}
        isOpen={Boolean(activeExamReviewId)}
        examId={activeExamReviewId ?? ''}
        onClose={() => setActiveExamReviewId(null)}
        isLoading={isExamReviewLoading}
        review={activeExamReviewId ? examReviewCache[activeExamReviewId] ?? null : null}
        decision={activeExamReviewId ? examReviewDecisionCache[activeExamReviewId] ?? null : null}
        showNextStep={!activeExamReviewId
          || Boolean(examReviewDecisionCache[activeExamReviewId])
          || examReviewProceededCache[activeExamReviewId] !== true}
        decisionSaving={isReviewDecisionSaving}
        decisionError={reviewDecisionError}
        error={examReviewError}
        onSaveDecision={saveExamReviewDecision}
        onContinueDecision={continueWithReviewDecision}
        onRetry={() => { if (activeExamReviewId) void openExamReview(activeExamReviewId); }}
      />
    </div>
  );
}

function AppContent() {
  const {
    session,
    loading,
    initializationError,
    retryInitialization,
    sessionReplacementPending,
    sessionReplacementError,
    logoutReplacedSession,
  } = useAuth();
  const { t, i18n } = useTranslation();
  const isArabic = i18n.language === 'ar-SA';
  const sessionReplacedRef = useFocusTrap(Boolean(sessionReplacementPending));
  const accessToken = session?.access_token;

  // Capture invite attribution before authentication so the value survives the
  // sign-up round trip. The code is stored in user_metadata by signUp().
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const referral = url.searchParams.get('ref');
      if (!referral) return;
      const cleanReferral = referral.trim().slice(0, 32);
      if (cleanReferral) {
        window.localStorage.setItem('immigo_referral_code', cleanReferral);
        analytics.track('referral_visit', { code: cleanReferral });
      }
      url.searchParams.delete('ref');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Attribution is best-effort; never block app start.
    }
  }, []);

  const apiClientInstance = useMemo(() => {
    if (!accessToken) return null;
    try {
      const dynamicGatewayUrl = amplifyOutputs?.custom?.apiBaseUrl;
      return new ApiClient(accessToken, dynamicGatewayUrl);
    } catch (error) {
      logger.error('Client layer initialization crash exception', undefined, { error: String(error) });
      return null;
    }
  }, [accessToken]);

  // Transition-only diagnostic: names the mount boundary that re-creates the
  // workspace. Prime suspect for the 2026-10-21 post-resume transcription
  // death: a momentary session null (or loading flash) on foregrounding
  // swapping this tree to AuthPage/loading unmounted TranscriptionProvider
  // while the module-shared VAD kept the dead instance's callbacks.
  const appBranchRef = useRef<string | null>(null);
  useEffect(() => {
    let branch: string;
    if (sessionReplacementPending) branch = 'session-replaced';
    else if (loading) branch = 'loading';
    else if (initializationError) branch = 'initialization-error';
    else if (session) branch = 'workspace';
    else branch = 'auth-page';
    const previous = appBranchRef.current;
    if (previous !== null && previous !== branch) {
      logger.info('[APP-BRANCH] Workspace mount boundary crossed.', { from: previous, to: branch });
    }
    appBranchRef.current = branch;
  }, [sessionReplacementPending, loading, initializationError, session]);

  if (sessionReplacementPending) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" role="alertdialog" aria-modal="true" aria-labelledby="session-replaced-title">
        <div ref={sessionReplacedRef} tabIndex={-1} dir={isArabic ? 'rtl' : 'ltr'} className="w-full max-w-md rounded-2xl bg-star-white p-6 shadow-2xl outline-none dark:bg-gray-800">
          <h2 id="session-replaced-title" className="text-lg font-bold text-deep-navy dark:text-gray-100">
            {t('auth.sessionReplaced.title')}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-immigo-gray-700 dark:text-gray-300">
            {t('auth.sessionReplaced.message')}
          </p>
          {sessionReplacementError && (
            <p className="mt-3 text-sm text-art-red-600" role="alert">{sessionReplacementError}</p>
          )}
          <button
            type="button"
            onClick={() => { void logoutReplacedSession().catch(() => undefined); }}
            className="mt-5 rounded-lg bg-art-blue-600 px-4 py-2 text-sm font-semibold text-star-white hover:bg-art-blue-700 focus:outline-none focus:ring-2 focus:ring-art-blue-500 focus:ring-offset-2"
          >
            {t('auth.sessionReplaced.action')}
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="h-dvh w-full bg-deep-navy flex flex-col items-center justify-center text-star-white p-6" role="alert" aria-busy="true">
        <div className="w-10 h-10 border-4 border-art-blue-500 border-t-transparent rounded-full animate-spin mb-4" />
        <h2 className="text-base font-bold tracking-wide">{t('app.loading')}</h2>
      </div>
    );
  }

  if (initializationError) {
    return (
      <div className="h-dvh w-full bg-immigo-gray-50 flex items-center justify-center p-6" role="alert">
        <div className="w-full max-w-md rounded-xl border border-immigo-gray-200 bg-star-white p-8 text-center shadow-md">
          <h2 className="text-xl font-bold text-deep-navy">{t('app.authUnavailable')}</h2>
          <p className="mt-3 text-sm text-immigo-gray-600">{initializationError}</p>
          <button
            type="button"
            onClick={retryInitialization}
            className="mt-6 rounded-lg bg-art-blue-600 px-4 py-2 font-semibold text-star-white hover:bg-art-blue-700 focus:outline-none focus:ring-2 focus:ring-art-blue-500"
          >
            {t('app.tryAgain')}
          </button>
        </div>
      </div>
    );
  }

  if (!session) return <AuthPage />;

  return (
    <TranscriptionProvider>
      <ConversationProvider>
        <ConversationWorkspace apiClientInstance={apiClientInstance} />
      </ConversationProvider>
    </TranscriptionProvider>
  );
}

export default function App(): JSX.Element {
  return (
    <AuthProvider>
      <I18nProvider>
        <AppContent />
      </I18nProvider>
    </AuthProvider>
  );
}
