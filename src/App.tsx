import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { BookOpen, MessageSquare, SlidersHorizontal } from 'lucide-react';
import { Amplify } from 'aws-amplify';
import { useTranslation } from 'react-i18next';
import { amplifyOutputs } from './config/amplifyOutputs';

import { TranscriptionProvider } from './context/TranscriptionContext';
import { ConversationProvider } from './context/ConversationContext';
import { useConversation } from './hooks/useConversation';
import { useWorkspaceLayout } from './hooks/useWorkspaceLayout';
import { PanelLayoutProvider } from './components/panels/PanelLayoutProvider';
import type { PanelLayoutValue } from './components/panels/panelLayoutContext';
import { closeAllHelpPopovers } from './components/help/helpPopoverRegistry';
import { ApiClient } from './services/apiClient';
import { ChatPersistenceService } from './services/chatPersistenceService';
import { getSupabaseClient } from './supabaseClient';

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
import { CardHost } from './components/cards/CardHost';
import { RightPanel } from './components/RightPanel';
import type { LearnerProfileUpdates, RecommendedAcceptResult } from './components/RightPanel';
import { UserSettingsService } from './services/userSettingsService';
import type {
  RecommendationPlanResponse,
} from './services/apiClient';
import type { MessageAction, RecommendationMessageAction, SimulationMode, TestVersion } from './context/conversationContextTypes';
import { serializeLearningGoal } from './constants/focusCategories';
import type { FocusAreaSelection } from './components/FocusAreaCombobox';
import { DisplayUser } from './types/user';
import { UserSettings, FontSize, OnboardingStatus } from './types/settings';
import { applyFontSize } from './utils/fontSize';
import { answersFromSettings, learnerProfileUpdatesFromAnswers, testVersionFromAnswers } from './utils/onboardingProfile';
import {
  focusFromRecommendedAction,
  recommendedModeFromPlan,
  toRecommendationMessageAction,
} from './utils/recommendationActions';
import { applyTheme } from './utils/theme';
import { MIC_CONSENT_VERSION } from './utils/micConsent';
import type { RecommendedUiIntent } from './utils/recommendationActions';
import useMediaQuery from './hooks/useMediaQuery';
import { readHeightBucket, type DeviceClass, type HeightBucket } from './utils/layout';
import { logger } from './logger';
import { useFocusTrap } from './hooks/useFocusTrap';
import { useNotifications } from './hooks/useNotifications';
import { useVoicePreview } from './hooks/useVoicePreview';
import { useCardCoordinator } from './hooks/useCardCoordinator';
import { useDailyBrief } from './hooks/useDailyBrief';
import { fetchProgressReports, type ProgressReport } from './services/liveProgressService';
import { useInterviewReport } from './hooks/useInterviewReport';
import { useDirection } from './hooks/useDirection';
import { ProgressReportViewer } from './components/reports/ProgressReportViewer';
import { setPreferredInputDeviceId, setPreferredOutputDeviceId } from './utils/audioUtils';
import { resolveIncludeEnglishSimulation } from './types/settings';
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
  const { t: tConversation } = useTranslation('conversation');
  const { t: tCommon } = useTranslation('common');
  const direction = useDirection();
  const isArabic = direction === 'rtl';
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [mobileWorkspace, setMobileWorkspace] = useState<'interview' | 'resources' | 'controls'>('interview');
  const [simulationMode, setSimulationMode] = useState<SimulationMode>('standard');
  const [testVersion, setTestVersion] = useState<TestVersion>(() => {
    // P1-17: scope client preference cache by account so a previous user's
    // Question Bank edition cannot leak into another account's same-tab session.
    const key = `immigo_test_version:${user?.id ?? 'anonymous'}`;
    try { return localStorage.getItem(key) === '2008' ? '2008' : '2020'; }
    catch { return '2020'; }
  });
  const [includeEnglishSimulation, setIncludeEnglishSimulation] = useState(() => {
    // Defaults on when never set (D4a); resolved from settings once loaded
    // below so the initial state never flashes false first.
    const key = `immigo_include_english_simulation:${user?.id ?? 'anonymous'}`;
    try { return localStorage.getItem(key) === 'true'; }
    catch { return true; }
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
  const accountDate = ChatPersistenceService.getSessionDate(userSettings.account_timezone || 'UTC');
  const unfinishedExam = manager.unfinishedStandardInterview;
  const resumePayload = unfinishedExam
    ? {
        exam: unfinishedExam,
        answered: unfinishedExam.current_index,
        remaining: Math.max(0, unfinishedExam.question_ids.length - unfinishedExam.current_index),
      }
    : null;
  const lookupState = manager.isCheckingStandardInterview
    ? 'checking'
    : manager.standardInterviewLookupFailed
      ? 'error'
      : 'ready';
  const canPresentDailyBrief = Boolean(
    user
    && !authLoading
    && (onboardingStatus === 'completed' || onboardingStatus === 'skipped')
    && !showWelcomeModal
    && !manager.isOnboardingHandoffPending
    && !manager.isSessionActive
    && !manager.focusOnboarding
    && lookupState === 'ready'
    && !resumePayload,
  );
  const [dailyReports, setDailyReports] = useState<ProgressReport[]>([]);
  const [selectedDailyReport, setSelectedDailyReport] = useState<ProgressReport | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    let mounted = true;
    fetchProgressReports(user.id).then(page => {
      if (mounted) setDailyReports(page.reports);
    });
    return () => { mounted = false; };
  }, [user?.id]);

  const dailyBrief = useDailyBrief({
    userId: user?.id ?? null,
    accountDate,
    accountTimezone: userSettings.account_timezone || 'UTC',
    apiClient: apiClientInstance,
    planResponse: manager.dailyPlanResponse,
    weeklyTarget: userSettings.weekly_graded_answer_target,
    eligibleToPresent: canPresentDailyBrief,
    records: dailyReports,
    testVersion,
    recordRecommendationEvent: manager.recordRecommendationEvent,
  });
  const coordinator = useCardCoordinator({
    userId: user?.id ?? null,
    accountTimezone: userSettings.account_timezone || 'UTC',
    authReady: !authLoading && Boolean(user),
    onboardingTerminal: (onboardingStatus === 'completed' || onboardingStatus === 'skipped')
      && !showWelcomeModal,
    onboardingHandoffPending: manager.isOnboardingHandoffPending,
    isSessionActive: manager.isSessionActive,
    isAssistantBusy: manager.appStatus === 'processing' || manager.appStatus === 'speaking',
    focusGatePending: Boolean(manager.focusOnboarding),
    lookup: lookupState,
    unfinished: resumePayload,
    engineMode: manager.dailyPlanResponse?.engineMode
      ?? (dailyBrief.payload?.engineMode ?? 'unknown'),
    dailyPlan: dailyBrief.payload,
    postExamId: manager.postExamId,
  });

  const openDailyReport = (report: { id: string; date: string }) => {
    const match = dailyReports.find(r => r.id === report.id);
    if (match) setSelectedDailyReport(match);
  };

  useEffect(() => {
    if (authLoading || !user || questionBankPreferenceOwnerId === user.id) return;
    let storedVersion: string | null = null;
    let storedEnglish: string | null = null;
    void Promise.resolve().then(() => {
      try {
        storedVersion = localStorage.getItem(`immigo_test_version:${user.id}`);
        storedEnglish = localStorage.getItem(`immigo_include_english_simulation:${user.id}`);
      } catch (error) {
        logger.warn('Could not read legacy Question Bank preferences.', { error: String(error) });
      }

      const resolvedVersion = userSettings.question_bank_test_version
        ?? (storedVersion === '2008' ? '2008' : '2020');
      // English simulation is a Question Bank preference, not a welcome flag.
      // Brand-new accounts (not_started) opt in by default; legacy
      // has_seen_welcome is intentionally not consulted here.
      // D4a: English practice defaults on when never set; saved values (incl. off)
      // are respected once loaded, so the initial state never flashes false first.
      const resolvedEnglish = resolveIncludeEnglishSimulation(
        userSettings.include_english_simulation,
        storedEnglish,
      );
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
      localStorage.setItem(`immigo_test_version:${user.id}`, testVersion);
      localStorage.setItem(`immigo_include_english_simulation:${user.id}`, String(includeEnglishSimulation));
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

  // W-5: save only the settings the server action carries, then start. A stale
  // snapshot refreshes the plan and starts nothing; a failed save starts nothing.
  const handleAcceptRecommendedAction = async (
    action: RecommendationMessageAction,
  ): Promise<RecommendedAcceptResult> => {
    const currentSnapshot = manager.recommendationPanel?.snapshotId ?? null;
    if (action.snapshotId && currentSnapshot && action.snapshotId !== currentSnapshot) {
      await manager.refreshRecommendationPlan();
      return 'stale';
    }
    const params = action.params ?? {};
    const patches: Record<string, unknown> = {};
    if (params.mode === 'standard' || params.mode === 'practice' || params.mode === 'study') {
      patches.preferred_mode = params.mode;
    }
    if (params.mode !== 'standard' && Array.isArray(params.focusCategoryIds)) {
      patches.learning_goal = serializeLearningGoal(
        params.focusCategoryIds.filter((id): id is string => typeof id === 'string'),
        '',
        testVersion,
        params.allFocusAreas === true,
      ).trim() || null;
    }
    if (params.includeEnglish === true) {
      patches.include_english_simulation = true;
    }
    if (action.actionType === 'set_weekly_target' && typeof params.suggestedWeeklyTarget === 'number') {
      patches.weekly_graded_answer_target = params.suggestedWeeklyTarget;
    }
    if (Object.keys(patches).length > 0) {
      const client = user?.id ? getSupabaseClient() : null;
      const saved = client && user?.id
        ? await UserSettingsService.patchSettingsColumns(client, user.id, patches)
        : false;
      if (!saved) return 'save_failed';
    }
    const started = await manager.applyRecommendedAction(action, undefined, 'right_panel');
    return started ? 'started' : 'start_failed';
  };

  const handleInitializeWeeklyGoal = async (target: number): Promise<void> => {
    const client = user?.id ? getSupabaseClient() : null;
    if (!client || !user?.id) return;
    await UserSettingsService.initializeWeeklyGoalIfUnset(client, user.id, target);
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

  const startStandardInterview = async (
    action: 'new' | 'resume' = 'new',
    options: { confirmedReplace?: boolean } = {},
  ) => {
    try {
      // A-3: one unfinished interview across both bank editions. Resuming an
      // attempt from the other edition switches the Question Bank first and
      // says so on the Resume card, then resumes that attempt's exam.
      if (action === 'resume') {
        const attempt = manager.unfinishedStandardInterview;
        if (attempt && attempt.test_version !== testVersion) {
          await updateUserSettings({ question_bank_test_version: attempt.test_version });
          setTestVersion(attempt.test_version);
        }
      }
      const started = await manager.startStandardInterview(action, {
        origin: 'user',
        confirmedReplace: options.confirmedReplace === true,
      });
      if (started) {
        setSimulationMode('standard');
      }
      return started;
    } catch (error) {
      logger.error('Could not start the Standard Interview.', undefined, { error: String(error) });
      return false;
    }
  };

  // PR-3: the Progress block's two actions reuse the existing start paths.
  const startProgressSimulation = () => {
    void startStandardInterview('new');
  };

  const startProgressReview = () => {
    const action = manager.recommendationPanel?.primaryAction;
    if (!action) return;
    void handleAcceptRecommendedAction(action);
  };

  const continueWithGoal = async (_goal: string, mode: SimulationMode): Promise<boolean> => {
    // The saved goal pre-fills the focus card; the mode transition now owns
    // the onboarding and starts the first question only after Continue.
    const changed = await manager.changeMode(mode);
    if (!changed) return false;
    setSimulationMode(mode);
    return true;
  };

  const interviewReport = useInterviewReport({
    userId: user?.id ?? null,
    language: currentLanguageCode,
    apiClient: apiClientInstance,
    t: tConversation,
    onContinueWithGoal: continueWithGoal,
    onStartNewInterview: () => startStandardInterview('new', { confirmedReplace: true }),
    onGoalRefresh: async goal => {
      await updateUserSettings({ learning_goal: goal });
    },
  });
  const { getReport, load: loadInterviewReport } = interviewReport;
  const activeReportId = coordinator.state.activeReportExamId;
  const activeReportView = getReport(activeReportId ?? '');
  const reportTriggerRef = useRef<HTMLElement | null>(null);
  const previousReportIdRef = useRef(activeReportId);

  useEffect(() => {
    if (activeReportId) void loadInterviewReport(activeReportId);
  }, [activeReportId, loadInterviewReport]);

  useEffect(() => {
    if (previousReportIdRef.current && !activeReportId) {
      const trigger = reportTriggerRef.current;
      if (trigger?.isConnected) trigger.focus();
      else document.querySelector<HTMLElement>('[data-testid="centerpanel-input"]')?.focus();
      reportTriggerRef.current = null;
    }
    previousReportIdRef.current = activeReportId;
  }, [activeReportId]);

  const requestExamReview = (examId: string) => {
    const activeElement = document.activeElement;
    reportTriggerRef.current = activeElement instanceof HTMLElement ? activeElement : null;
    analytics.track('card_action', { card_type: 'interview_report', action: 'open' });
    coordinator.send({ kind: 'report_requested', examId });
  };

  const closeExamReview = (examId: string) => {
    coordinator.send({ kind: 'report_closed', examId });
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

  const applySavedLearningFocus = async (goal: string): Promise<boolean> => {
    if (simulationMode === 'standard' || !manager.sessionId || !user?.id) return false;
    return continueWithGoal(goal, simulationMode);
  };

  const handleWelcomeAction = async (messageId: string, action: MessageAction) => {
    if (action.kind === 'recommendation') {
      await manager.applyRecommendedAction(action, messageId);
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
          void (async () => {
            await manager.startSession(true, false);
            await manager.submitFocusOnboarding({ selectedIds: [], allFocusAreas: true });
          })();
        }
      }
      return;
    }
    if (action.kind !== 'exam') return;
    try {
      const started = await manager.chooseWelcomeAction(action.examAction, messageId);
      if (started) {
        if (activeReportId) closeExamReview(activeReportId);
        setSimulationMode('standard');
      }
    } catch (error) {
      logger.error('Could not start the Standard Interview from the welcome card.', undefined, { error: String(error) });
    }
  };

  const markDailyBriefActed = () => {
    dailyBrief.markActed();
    coordinator.send({ kind: 'daily_acted' });
  };

  const applyDailyBriefAction = async (action: Parameters<typeof manager.applyRecommendedAction>[0]) => {
    const applied = await manager.applyRecommendedAction(action, undefined, 'welcome_banner');
    if (applied) markDailyBriefActed();
    return applied;
  };

  const startFromDailyBrief = async () => {
    const started = await startStandardInterview('new');
    if (started) markDailyBriefActed();
    return started;
  };

  const dismissDailyBrief = () => {
    void dailyBrief.dismiss();
    coordinator.send({ kind: 'banner_dismissed', card: 'daily_brief' });
  };

  const dismissResumeInterview = () => {
    analytics.track('card_dismissed', { card_type: 'resume_interview' });
    coordinator.send({ kind: 'banner_dismissed', card: 'resume_interview' });
  };

  const cardHost = (
    <CardHost
      cards={coordinator.cards}
      direction={direction}
      compactBanner={manager.conversationHistory.length > 0}
      accountDate={accountDate}
      onApplyRecommendation={applyDailyBriefAction}
      onStartStandard={startFromDailyBrief}
      onResumeInterview={() => startStandardInterview('resume')}
      onStartNewInterview={() => startStandardInterview('new', { confirmedReplace: true })}
      onRetryResumeLookup={() => { void manager.refreshStandardInterviewLookup(); }}
      onDismissDailyBrief={dismissDailyBrief}
      onDismissResume={dismissResumeInterview}
      conversationLength={manager.conversationHistory.length}
      onOpenReport={openDailyReport}
      report={activeReportView}
      onCloseReport={closeExamReview}
      onSaveReportDecision={interviewReport.saveDecision}
      onContinueReportDecision={interviewReport.continueDecision}
      onRetryReport={examId => { void interviewReport.load(examId); }}
    />
  );
  const reportSheetVisible = coordinator.cards.sheet?.type === 'interview_report';
  const visibleDailyBriefId = coordinator.cards.banner?.type === 'daily_brief'
    ? coordinator.cards.banner.id
    : null;
  const { markPresented: markDailyBriefPresented, recordShown: recordDailyBriefShown } = dailyBrief;
  useEffect(() => {
    if (!visibleDailyBriefId) return;
    markDailyBriefPresented();
    void recordDailyBriefShown();
  }, [markDailyBriefPresented, recordDailyBriefShown, visibleDailyBriefId]);

  const handleSendTextMessage = (text: string) => {
    return manager.sendTextMessage(text);
  };

  const handleSimulationModeChange = (mode: SimulationMode): void => {
    if (mode === simulationMode) return;
    setSimulationMode(mode);
    if (activeReportId) closeExamReview(activeReportId);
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

  const [onboardingPlan, setOnboardingPlan] = useState<RecommendationPlanResponse | null>(null);
  const [onboardingPlanLoading, setOnboardingPlanLoading] = useState(false);
  const [onboardingPlanError, setOnboardingPlanError] = useState<string | null>(null);
  const [onboardingProfileError, setOnboardingProfileError] = useState<string | null>(null);

  const onboardingUserIdRef = useRef<string | null>(null);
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
    profilePendingAnswersRef.current = null;
    profileSavePromiseRef.current = null;
    profileVersionRef.current = userSettings.learning_profile_version ?? null;
    onboardingPlanRef.current = null;
    onboardingShownEventsRef.current.clear();
    onboardingDecisionEventsRef.current.clear();
    setWelcomeModalStep('welcome');
    setWelcomeDismissedLocal(false);
    setWelcomePending(null);
    setWelcomeSaveError(null);
    setWelcomeSaving(false);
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
    void manager.beginOnboardingHandoff(mode, false);
    setWelcomeModalStep('welcome');
    if (mode === 'standard') {
      void startStandardInterview('new');
      return;
    }
    setSimulationMode(mode);
    void (async () => {
      await manager.startSession(true, false);
      await manager.submitFocusOnboarding({
        selectedIds: focus.focusIds,
        allFocusAreas: focus.allFocusAreas,
      });
    })();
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

  const commitOnboardingMode = async (mode: SimulationMode): Promise<boolean> => {
    const recommended = recommendedModeFromPlan(onboardingPlanRef.current);
    if (recommended !== null) {
      void recordOnboardingPlanEvent(onboardingPlanRef.current, mode === recommended ? 'accepted' : 'overridden');
    }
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

  const handleWelcomeSkip = async () => {
    setWelcomeSaveError(null);
    // D-04: every skip and every plan failure lands in Standard, regardless of
    // the older engine/Practice wording. Never auto-start a session here.
    const ok = await persistOnboarding('skipped', 'standard');
    if (!ok) return; // stays open with error panel + continue anyway
    await manager.beginOnboardingHandoff('standard', true);
    setWelcomeModalStep('welcome');
  };

  const handleWelcomeStart = async () => {
    setWelcomeSaveError(null);
    const ok = await persistOnboarding('in_progress', null);
    if (!ok) return;
    setWelcomeModalStep('goal');
  };

  const handleWelcomeBack = () => {
    setWelcomeSaveError(null);
    setWelcomeModalStep(welcomeModalStep === 'mode' ? 'goal' : 'welcome');
  };

  /** Step 2 to 3: wait for any in-flight answer save, then load the plan. A failed plan still shows Step 3. */
  const advanceToMode = async () => {
    setWelcomeSaveError(null);
    const pendingSave = profileSavePromiseRef.current;
    if (pendingSave) await pendingSave;
    profileSavePromiseRef.current = null;
    await loadOnboardingPlan();
    setWelcomeModalStep('mode');
  };

  const handleGoalSkip = () => {
    setOnboardingProfileError(null);
    void advanceToMode();
  };

  const handleWelcomeContinueAnyway = async () => {
    if (onboardingProfileError) {
      setOnboardingProfileError(null);
      profileSavePromiseRef.current = null;
      setWelcomeSaving(false);
      if (welcomeModalStep === 'goal') await advanceToMode();
      return;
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
      setWelcomeModalStep('goal');
      return;
    }
    if (pending?.status === 'completed' && pending.mode) {
      startOnboardingMode(pending.mode, onboardingPlanRef.current);
    }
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

  // ── Panel layout state (§3.4): persisted per device class, synced via user_settings ──
  const deviceClass: DeviceClass = isDesktop ? 'desktop' : 'mobile';
  // Read the height bucket once per mount; saved keys always win over defaults.
  const [heightBucket] = useState<HeightBucket>(() => readHeightBucket());
  const supabase = user?.id ? getSupabaseClient() : null;
  const {
    isOpen,
    toggle: toggleLayout,
    setOpen: setLayoutOpen,
    setPanelsOpen,
  } = useWorkspaceLayout({
    userId: user?.id ?? null,
    deviceClass,
    heightBucket,
    supabase: user?.id ? supabase : null,
    remoteLayout: userSettings.workspace_layout,
    remoteRev: userSettings.workspace_layout_rev,
  });

  // Focus mode is the state where both desktop panels are closed (positive keys).
  const leftOpen = isOpen('left.open');
  const rightOpen = isOpen('right.open');
  const isFocusMode = !leftOpen && !rightOpen;
  const toggleFocusMode = () => {
    setPanelsOpen(isFocusMode);
  };

  // Panel primitives read expansion through this value; they keep no expansion state of their own.
  const panelLayout = useMemo<PanelLayoutValue>(
    () => ({ deviceClass, isOpen, toggle: toggleLayout, setOpen: setLayoutOpen }),
    [deviceClass, isOpen, toggleLayout, setLayoutOpen],
  );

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

  const welcomeModal = shouldRenderWelcomeModal ? (
    <WelcomeModal
      step={welcomeModalStep}
      initialAnswers={answersFromSettings(userSettings)}
      plan={onboardingPlan}
      planLoading={onboardingPlanLoading}
      planError={onboardingPlanError}
      saving={welcomeSaving}
      saveError={welcomeSaveError}
      profileSaveError={onboardingProfileError}
      onStart={handleWelcomeStart}
      onProfileAnswersChange={answers => { void saveOnboardingProfile(answers); }}
      onGoalContinue={() => { void advanceToMode(); }}
      onGoalSkip={handleGoalSkip}
      onModeContinue={mode => { void commitOnboardingMode(mode); }}
      onBack={handleWelcomeBack}
      onSkip={() => { void handleWelcomeSkip(); }}
      onRetry={persistOnboardingRetry}
      onRetryProfileSave={retryOnboardingProfileSave}
      onContinueAnyway={handleWelcomeContinueAnyway}
    />
  ) : null;

  // ── Mobile layout ──
  if (!isDesktop) {
    return (
      <PanelLayoutProvider value={panelLayout}>
      <div className="flex flex-col h-dvh w-full bg-immigo-gray-50 dark:bg-gray-900 text-deep-navy dark:text-gray-100 font-sans antialiased overflow-hidden">
        {welcomeModal}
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
                sessionId={manager.sessionId}
                testVersion={testVersion}
              accountTimezone={userSettings.account_timezone || 'UTC'}
              learningGoal={userSettings.learning_goal}
              weeklyGradedAnswerTarget={userSettings.weekly_graded_answer_target}
              simulationMode={simulationMode}
              canApplySavedFocus={Boolean(manager.sessionId && user?.id)}
              onApplySavedFocus={applySavedLearningFocus}
              isGeneratingProgressReport={manager.isGeneratingProgressReport}
              recommendationPanel={manager.recommendationPanel}
              onStartSimulation={startProgressSimulation}
              onReviewNow={startProgressReview}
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
              englishStage={manager.englishStage}
              onEnglishAction={manager.handleEnglishAction}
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
          simulationMode={simulationMode}
          onFocusOnboardingSubmit={handleFocusOnboardingSubmit}
          onOpenExamReview={requestExamReview}
          bannerCard={reportSheetVisible ? null : cardHost}
          sheetCard={reportSheetVisible ? cardHost : null}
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
              onStartNewStandardInterview={() => { void startStandardInterview('new', { confirmedReplace: true }); }}
              testVersion={testVersion}
              onTestVersionChange={handleTestVersionChange}
              includeEnglishSimulation={includeEnglishSimulation}
              onIncludeEnglishSimulationChange={handleIncludeEnglishSimulationChange}
              questionBankPreferenceError={questionBankPreferenceError}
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
              userId={user?.id ?? null}
              onAcceptRecommendedAction={handleAcceptRecommendedAction}
              onInitializeWeeklyGoal={handleInitializeWeeklyGoal}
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
      </div>
      </PanelLayoutProvider>
    );
  }

  // ── Desktop three-panel layout ──
  return (
    <PanelLayoutProvider value={panelLayout}>
    <div className="flex flex-col h-dvh w-full bg-immigo-gray-50 dark:bg-gray-900 text-deep-navy dark:text-gray-100 font-sans antialiased overflow-hidden">

      {/* Modals / Overlays */}
      {welcomeModal}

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

      {selectedDailyReport && (
        <ProgressReportViewer
          report={selectedDailyReport}
          onClose={() => setSelectedDailyReport(null)}
          onPrint={() => {}}
          isMobile={!isDesktop}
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
          isCollapsed={!isOpen('left.open')}
          onToggleCollapse={() => { closeAllHelpPopovers(); toggleLayout('left.open'); }}
          liveStats={manager.liveStats}
          conversationLength={manager.conversationHistory.length}
          userId={user?.id}
            sessionId={manager.sessionId}
            testVersion={testVersion}
          accountTimezone={userSettings.account_timezone || 'UTC'}
          learningGoal={userSettings.learning_goal}
          weeklyGradedAnswerTarget={userSettings.weekly_graded_answer_target}
          simulationMode={simulationMode}
          canApplySavedFocus={Boolean(manager.sessionId && user?.id)}
          onApplySavedFocus={applySavedLearningFocus}
          isGeneratingProgressReport={manager.isGeneratingProgressReport}
          recommendationPanel={manager.recommendationPanel}
          onStartSimulation={startProgressSimulation}
          onReviewNow={startProgressReview}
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
          englishStage={manager.englishStage}
          onEnglishAction={manager.handleEnglishAction}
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
          simulationMode={simulationMode}
          onFocusOnboardingSubmit={handleFocusOnboardingSubmit}
          onOpenExamReview={requestExamReview}
          bannerCard={reportSheetVisible ? null : cardHost}
          sheetCard={reportSheetVisible ? cardHost : null}
          onMessageAction={handleWelcomeAction}
          onDismissMessageAction={(messageId, action) => {
            void manager.dismissRecommendedAction(messageId, action);
          }}
          onToggleFocus={toggleFocusMode}
          isFocusMode={isFocusMode}
        />

        {/* RIGHT PANEL */}
        <RightPanel
          isCollapsed={!isOpen('right.open')}
          onToggleCollapse={() => { closeAllHelpPopovers(); toggleLayout('right.open'); }}
          simulationMode={simulationMode}
          onSimulationModeChange={handleSimulationModeChange}
          hasUnfinishedStandardInterview={manager.hasUnfinishedStandardInterview}
          isCheckingStandardInterview={manager.isCheckingStandardInterview}
          standardInterviewLookupFailed={manager.standardInterviewLookupFailed}
          onRetryStandardInterviewLookup={() => { void manager.refreshStandardInterviewLookup(); }}
          onResumeStandardInterview={() => { void startStandardInterview('resume'); }}
          onStartNewStandardInterview={() => { void startStandardInterview('new', { confirmedReplace: true }); }}
          testVersion={testVersion}
          onTestVersionChange={handleTestVersionChange}
          includeEnglishSimulation={includeEnglishSimulation}
          onIncludeEnglishSimulationChange={handleIncludeEnglishSimulationChange}
          questionBankPreferenceError={questionBankPreferenceError}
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
          userId={user?.id ?? null}
              onAcceptRecommendedAction={handleAcceptRecommendedAction}
              onInitializeWeeklyGoal={handleInitializeWeeklyGoal}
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

    </div>
    </PanelLayoutProvider>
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
      <div className="fixed inset-0 z-critical flex items-center justify-center bg-black/60 p-4" role="alertdialog" aria-modal="true" aria-labelledby="session-replaced-title">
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
