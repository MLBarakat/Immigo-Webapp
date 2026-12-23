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
import { AccountDeletedPage } from './components/AccountDeletedPage';
import { useAccountDeleted } from './utils/accountDeleted';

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
import { parseLearningGoal, serializeLearningGoal } from './constants/focusCategories';
import type { FocusAreaSelection } from './components/FocusAreaCombobox';
import { DisplayUser } from './types/user';
import { UserSettings, FontSize, OnboardingStatus } from './types/settings';
import { applyFontSize } from './utils/fontSize';
import { answersFromSettings, learnerProfileUpdatesFromAnswers, testVersionFromAnswers } from './utils/onboardingProfile';
import {
  focusFromRecommendedAction,
  modeFromRecommendedAction,
  recommendedModeFromPlan,
  toRecommendationMessageAction,
} from './utils/recommendationActions';
import { applyTheme } from './utils/theme';
import { MIC_CONSENT_VERSION, hasMicConsent } from './utils/micConsent';
import { MicConsentModal } from './components/MicConsentModal';
import type { RecommendedUiIntent } from './utils/recommendationActions';
import { buildRecommendationSettingsPatch } from './utils/recommendationApply';
import useMediaQuery from './hooks/useMediaQuery';
import { readHeightBucket, type DeviceClass, type HeightBucket } from './utils/layout';
import { logger } from './logger';
import { useFocusTrap } from './hooks/useFocusTrap';
import { useNotifications } from './hooks/useNotifications';
import { useVoicePreview } from './hooks/useVoicePreview';
import { useCardCoordinator } from './hooks/useCardCoordinator';
import { useLearningActivity } from './hooks/useLearningActivity';
import { LearningActivityService, accountDateOf, accountDaysBetween, isOnAccountDate } from './services/learningActivityService';
import { MockExamService } from './services/mockExamService';
import { examLimitsFor } from './constants/examLimits';
import { ActivityExitDialog } from './components/activity/ActivityExitDialog';
import type { EndedComposerSituation } from './components/activity/EndedComposer';
import { InterviewPausedNotice } from './components/activity/InterviewPausedNotice';
import type {
  ActivitySummaryPayload,
  InterviewNotStartedPayload,
  WelcomeBackPayload,
} from './utils/cards/cardTypes';
import { useDailyBrief } from './hooks/useDailyBrief';
import { isWelcomeBackDismissed, markWelcomeBackDismissed } from './utils/cards/welcomeBackState';
import { fetchProgressReports, type ProgressReport } from './services/liveProgressService';
import { useInterviewReport } from './hooks/useInterviewReport';
import { useDirection } from './hooks/useDirection';
import { ProgressReportViewer } from './components/reports/ProgressReportViewer';
import { printReport } from './components/reports/printReport';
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
  const { t: tConversation, i18n } = useTranslation('conversation');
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
  // Set the moment the learner finishes or skips the welcome in this load and
  // kept until reload or account change. The saved status flips to terminal
  // before the handoff marker is written, so without this the Daily Brief is
  // briefly eligible and flashes before the first session opens. A learner who
  // was just walked into their first activity never gets the Daily Brief.
  const [onboardingFinishedThisLoad, setOnboardingFinishedThisLoad] = useState(false);
  // F-17 PR-Ia: the hook emits UI intents from click handlers. A ref lets App
  // route them to existing UI state without a setState-in-effect cascade.
  const recommendationUiIntentHandlerRef = useRef<(intent: RecommendedUiIntent) => void>(() => {});
  // PR-2: the activity gate lives above useConversation so the hook can refuse
  // input outside `active` and drop late replies. The coordinator below mirrors
  // its state into this value.
  const [activityGate, setActivityGate] = useState<{ isActive: boolean; activityId: string | null }>({
    isActive: false,
    activityId: null,
  });
  // PR-C §6 C-2: the server reports set progress on every accepted answer.
  const [activityProgress, setActivityProgress] = useState<{ answered: number; setSize: number } | null>(null);
  // §7: one short confirmation after a saved next step starts. It never
  // contains a secret or a server number the receipt does not already know.
  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((message: string) => {
    setToastNotice(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastNotice(null);
      toastTimerRef.current = null;
    }, 4000);
  }, []);
  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);
  // The conversation hook mounts before the activity coordinator, so these
  // refs bridge its terminal/echo signals until the coordinator exists.
  const activityEndRef = useRef<(outcome: 'completed' | 'exited' | 'interrupted') => void>(() => {});
  const activityTouchRef = useRef<() => void>(() => {});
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
    onExamCompleted: () => { activityEndRef.current('completed'); },
    onSetComplete: () => { activityEndRef.current('completed'); },
    onTurnAccepted: () => { activityTouchRef.current(); },
    onActivityProgress: progress => {
      setActivityProgress({ answered: progress.answered, setSize: progress.setSize });
    },
    activityGate,
  });
  const accountDate = ChatPersistenceService.getSessionDate(userSettings.account_timezone || 'UTC');
  const unfinishedExam = manager.unfinishedStandardInterview;
  const standardInterviewProgress = unfinishedExam
    ? { done: unfinishedExam.current_index, total: unfinishedExam.question_ids.length }
    : null;
  const resumePayload = useMemo(() => (unfinishedExam
    ? {
        exam: unfinishedExam,
        answered: unfinishedExam.current_index,
        remaining: Math.max(0, unfinishedExam.question_ids.length - unfinishedExam.current_index),
      }
    : null), [unfinishedExam]);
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
    && !onboardingFinishedThisLoad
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
  }, [user]);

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
  const refreshDailyReports = useCallback(() => {
    if (!user?.id) return;
    fetchProgressReports(user.id).then(page => setDailyReports(page.reports)).catch(error => {
      logger.warn('Could not refresh the daily report list.', { error: String(error) });
    });
  }, [user]);

  const openDailyReport = (report: { id: string; date: string }) => {
    const match = dailyReports.find(r => r.id === report.id);
    if (match) setSelectedDailyReport(match);
    // PR-2 (I-2): opening the report after new answers regenerates it; without
    // new answers the server returns the stored copy untouched.
    if (apiClientInstance && manager.sessionId) {
      void apiClientInstance.completeSession(manager.sessionId, { reason: 'viewed' })
        .then(() => refreshDailyReports())
        .catch(error => logger.warn('Could not refresh the daily report.', { error: String(error) }));
    }
  };

  // ── PR-2: activity lifecycle ──
  const [resumeVerdicts, setResumeVerdicts] = useState<('correct' | 'partial' | 'incorrect')[]>([]);
  const [activitySummary, setActivitySummary] = useState<ActivitySummaryPayload | null>(null);
  const [interviewNotStarted, setInterviewNotStarted] = useState<InterviewNotStartedPayload | null>(null);
  const [welcomeBack, setWelcomeBack] = useState<WelcomeBackPayload | null>(null);
  const [exitRequest, setExitRequest] = useState<{ kind: 'exit' } | { kind: 'switch'; mode: SimulationMode } | null>(null);
  const [exitBusy, setExitBusy] = useState(false);
  const [pausedNotice, setPausedNotice] = useState<{ answered: number } | null>(null);
  const sessionIdRef = useRef(manager.sessionId);
  useEffect(() => {
    sessionIdRef.current = manager.sessionId;
  }, [manager.sessionId]);
  const [lastExitAnswered, setLastExitAnswered] = useState<number | null>(null);
  const [bannerActivitySummary, setBannerActivitySummary] = useState<ActivitySummaryPayload | null>(null);
  const pausedNoticeTimerRef = useRef<number | null>(null);

  // A-7/F-16: one reset keyed on the account id. A direct A→B switch must never
  // show A's cards, report, exit dialog or typed activity state to B.
  const activityUiOwnerRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const owner = user?.id ?? null;
    if (activityUiOwnerRef.current === owner) return;
    activityUiOwnerRef.current = owner;
    setActivitySummary(null);
    setInterviewNotStarted(null);
    setWelcomeBack(null);
    setExitRequest(null);
    setExitBusy(false);
    setPausedNotice(null);
    setLastExitAnswered(null);
    setBannerActivitySummary(null);
    setSelectedDailyReport(null);
    setResumeVerdicts([]);
  }, [user?.id]);

  useEffect(() => {
    if (!unfinishedExam?.id || !user?.id) {
      void Promise.resolve().then(() => setResumeVerdicts([]));
      return;
    }
    let mounted = true;
    void MockExamService.getVerdictSequence(user.id, unfinishedExam.id).then(sequence => {
      if (mounted) setResumeVerdicts(sequence);
    });
    return () => { mounted = false; };
  }, [unfinishedExam?.id, user?.id]);

  const loadActivitySummary = useCallback(async (activityId: string): Promise<ActivitySummaryPayload | null> => {
    if (!apiClientInstance) return null;
    try {
      const summary = await apiClientInstance.getActivitySummary(activityId);
      const recommendation = summary.recommendation
        ? toRecommendationMessageAction(summary.recommendation, null, 'primary', key => tConversation(key))
        : null;
      const payload: ActivitySummaryPayload = {
        ...summary,
        outcome: summary.outcome ?? 'exited',
        focusAreas: summary.focusAreas,
        recommendation,
      };
      setActivitySummary(payload);
      return payload;
    } catch (error) {
      logger.warn('Could not load the activity summary.', { error: String(error) });
      return null;
    }
  }, [apiClientInstance, tConversation]);

  const buildInterviewNotStarted = useCallback((answered: number): InterviewNotStartedPayload => {
    const reporting = manager.recommendationPanel?.reporting;
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
    const recentSims = (reporting?.simulations?.recent ?? []).filter(entry => entry.completedAt >= weekAgo);
    return {
      simulationsThisWeek: reporting?.simulations ? recentSims.length : null,
      passedThisWeek: reporting?.simulations ? recentSims.filter(entry => entry.passed).length : null,
      weeklyAnswered: dailyBrief.payload?.weeklyProgress?.answered ?? null,
      weeklyTarget: dailyBrief.payload?.weeklyTarget ?? null,
      primary: answered === 0 ? manager.recommendationPanel?.primaryAction ?? null : null,
    };
  }, [dailyBrief.payload, manager.recommendationPanel]);

  const refreshReportAfterEnd = useCallback((sessionId: string | null) => {
    if (!apiClientInstance || !sessionId) return;
    void apiClientInstance.completeSession(sessionId, { reason: 'activity_ended' })
      .then(() => refreshDailyReports())
      .catch(error => logger.warn('Could not write the end-of-activity report.', { error: String(error) }));
  }, [apiClientInstance, refreshDailyReports]);

  const notifiedActivityEndsRef = useRef<Set<string>>(new Set());
  const notifyActivityEndRef = useRef<() => void>(() => {});
  const activity = useLearningActivity({
    userId: user?.id ?? null,
    accountTimezone: userSettings.account_timezone || 'UTC',
    sessionId: manager.sessionId,
    testVersion,
    hasUnfinishedInterview: Boolean(resumePayload),
    onActivityStarted: row => {
      setActivityProgress(null);
      // I-2/F-12: the first activity of the day writes a facts-only report
      // before the first answer. The once-a-day marker lives on the server:
      // today's report already existing skips the write, on any device.
      if (!apiClientInstance) return;
      if (dailyReports.some(report => report.date === accountDate)) return;
      const sessionId = sessionIdRef.current ?? row.session_id;
      if (!sessionId) return;
      void apiClientInstance.completeSession(sessionId, { reason: 'activity_started' })
        .then(() => refreshDailyReports())
        .catch(error => logger.warn('Could not write the start-of-activity report.', { error: String(error) }));
    },
    onActivityEnded: signal => {
      setActivityProgress(null);
      // One device-local notification per ended activity, in any mode and for
      // any outcome (a mode-neutral "Session complete").
      if (notifiedActivityEndsRef.current.add(signal.activity.id)) {
        notifyActivityEndRef.current();
      }
      // A-5/F-19: refresh the activity's own session, not whichever session is
      // current now (an interrupted earlier-day activity differs).
      const sessionId = signal.activity.session_id ?? sessionIdRef.current;
      refreshReportAfterEnd(sessionId);
      if (signal.activity.mode === 'standard') {
        if (signal.outcome === 'completed') {
          // F-02/A-3: postExamId opens the Interview Report and the ended
          // composer; never show the "not started" card for a completed exam.
          setInterviewNotStarted(null);
          setActivitySummary(null);
          void manager.refreshStandardInterviewLookup();
          return;
        }
        // F-01/A-2: "not started" is a fact about the exam row, never the
        // activity summary (which can be zero before answers are linked).
        void manager.refreshStandardInterviewLookup().then(exam => {
          const answered = exam?.current_index ?? 0;
          setActivitySummary(null);
          if (answered === 0) {
            setInterviewNotStarted(buildInterviewNotStarted(0));
          } else {
            setInterviewNotStarted(null);
          }
        });
        return;
      }
      // Practice and Study use the Session Summary card with server numbers.
      void loadActivitySummary(signal.activity.id).then(() => {
        setInterviewNotStarted(null);
      });
    },
  });

  // A-3/A-5: the conversation hook signals; the coordinator owns the writes.
  useEffect(() => {
    activityEndRef.current = outcome => { void activity.endActivity(outcome); };
    activityTouchRef.current = () => activity.touchActivity();
  }, [activity.endActivity, activity.touchActivity, activity]);

  useEffect(() => {
    void Promise.resolve().then(() => setActivityGate(prev => (
      prev.isActive === activity.gate.isActive && prev.activityId === activity.gate.activityId
        ? prev
        : activity.gate
    )));
  }, [activity.gate]);

  // §2.4: a returning learner with a finished activity but no active one sees
  // Welcome back once, after the Daily Brief has had its turn.
  useEffect(() => {
    const ownerId = user?.id ?? null;
    if (!ownerId) {
      void Promise.resolve().then(() => setWelcomeBack(null));
      return undefined;
    }
    const eligible = Boolean(
      ownerId
      && activity.state === 'idle'
      && !resumePayload
      && dailyBrief.payload
      && dailyBrief.record
      && dailyBrief.record.status !== 'acted'
      && !isWelcomeBackDismissed(ownerId, accountDate),
    );
    if (!eligible) {
      void Promise.resolve().then(() => setWelcomeBack(null));
      return undefined;
    }
    let mounted = true;
    void LearningActivityService.getRecentEndedNonInterrupted(ownerId).then(async rows => {
      if (!mounted) return;
      const timezone = userSettings.account_timezone || 'UTC';
      const tz = timezone;
      const sameDay = rows.filter(
        row => isOnAccountDate(row.ended_at, accountDate, tz) && row.summary_shown_at === null,
      );
      const latest = sameDay[sameDay.length - 1];
      let gapDays: number | null = null;
      let targetRow = latest;
      if (!targetRow) {
        const lastEnded = rows[0];
        if (!lastEnded) return;
        const lastDate = accountDateOf(lastEnded.ended_at!, tz);
        if (!lastDate) return;
        gapDays = accountDaysBetween(lastDate, accountDate);
        if (gapDays === null || gapDays < 2) return;
        targetRow = lastEnded;
      } else {
        gapDays = null;
      }
      const reporting = manager.recommendationPanel?.reporting;
      const endedSummary = targetRow.mode === 'standard' || !apiClientInstance
        ? null
        : await apiClientInstance.getActivitySummary(targetRow.id).catch(() => null);
      if (!mounted) return;
      const today = gapDays === null && targetRow.mode === 'standard' && reporting?.simulations
        ? (() => {
          const recent = reporting.simulations.recent[reporting.simulations.recent.length - 1];
          return recent && isOnAccountDate(recent.completedAt, accountDate, tz)
            ? {
              kind: 'interview' as const,
              passed: recent.passed,
              correct: recent.correct,
              asked: reporting.simulations.questionsAsked,
            }
            : null;
        })()
        : gapDays === null && targetRow.mode === 'practice' && endedSummary
          ? { kind: 'practice' as const, answered: endedSummary.answered, correct: endedSummary.correct }
          : null;
      const decision = gapDays === null && targetRow.mode === 'standard' && targetRow.exam_id
        ? await MockExamService.getReviewDecision(ownerId, targetRow.exam_id).catch(() => null)
        : null;
      if (!mounted) return;
      const planActions = manager.dailyPlanResponse?.plan
        ? [manager.dailyPlanResponse.plan.primary, ...manager.dailyPlanResponse.plan.secondary]
        : [];
      const savedMatch = decision
        ? planActions.find(action => {
          const params = action.params ?? {};
          if (decision.choice === 'practice') return action.type === 'review_due' || params.mode === 'practice';
          if (decision.choice === 'study') return params.mode === 'study';
          if (decision.choice === 'new_interview') return action.type === 'take_mock_interview' || action.type === 'resume_mock_interview';
          return false;
        })
        : undefined;
      setWelcomeBack({
        weeklyAnswered: dailyBrief.payload?.weeklyProgress?.answered ?? null,
        weeklyTarget: dailyBrief.payload?.weeklyTarget ?? null,
        today,
        savedNextStep: decision && savedMatch
          ? {
            action: toRecommendationMessageAction(savedMatch, null, 'secondary', key => tConversation(key)),
            decidedAt: decision.decidedAt,
            missed: (reporting?.simulations?.mostMissed ?? []).slice(0, 2).map(entry => ({
              title: entry.title,
              count: entry.misses,
            })),
          }
          : null,
        recommendation: manager.recommendationPanel?.primaryAction ?? null,
        dueCount: dailyBrief.payload?.dueCount ?? reporting?.review.dueNow ?? null,
        strongDelta: null,
        comeBack: gapDays === null ? endedSummary?.comeBack ?? null : null,
        gapDays,
      });
    });
    return () => { mounted = false; };
  }, [
    accountDate,
    activity.state,
    dailyBrief.payload,
    dailyBrief.record,
    manager.dailyPlanResponse,
    manager.recommendationPanel,
    resumePayload,
    apiClientInstance,
    tConversation,
    user?.id,
    userSettings.account_timezone,
  ]);

  // §3.5: Resume shows only server-owned figures; a missing figure omits its
  // line. A paused attempt from the other bank edition says so.
  const resumeLimits = examLimitsFor(unfinishedExam?.test_version ?? testVersion);
  const resumeCorrect = unfinishedExam?.correct_count ?? null;
  const resumeIncorrect = unfinishedExam?.incorrect_count ?? null;
  const warmUpRaw = manager.dailyPlanResponse?.plan
    ? [manager.dailyPlanResponse.plan.primary, ...manager.dailyPlanResponse.plan.secondary]
      .find(action => action.type === 'review_due')
    : undefined;
  const resumeCardPayload = unfinishedExam
    ? {
      ...resumePayload!,
      examId: unfinishedExam.id,
      testVersion: unfinishedExam.test_version,
      ...(resumeCorrect !== null ? { correct: resumeCorrect } : {}),
      ...(resumeIncorrect !== null ? { incorrect: resumeIncorrect } : {}),
      ...(resumeCorrect !== null
        ? { neededToPass: Math.max(0, resumeLimits.passMark - resumeCorrect) }
        : {}),
      ...(resumeIncorrect !== null
        ? { failRemaining: Math.max(0, resumeLimits.failAt - resumeIncorrect) }
        : {}),
      remainingMax: Math.max(0, resumeLimits.questionCount - unfinishedExam.current_index),
      maxQuestions: resumeLimits.questionCount,
      verdictSequence: resumeVerdicts,
      includeEnglish: unfinishedExam.include_english_simulation,
      pausedAt: unfinishedExam.updated_at ?? null,
      versionDiffers: unfinishedExam.test_version !== testVersion,
      recommendation: manager.recommendationPanel?.primaryAction?.actionType === 'resume_mock_interview'
        ? manager.recommendationPanel.primaryAction
        : null,
      warmUp: warmUpRaw
        ? {
          action: toRecommendationMessageAction(warmUpRaw, null, 'secondary', key => tConversation(key)),
          dueCount: dailyBrief.payload?.dueCount
            ?? manager.recommendationPanel?.reporting?.review.dueNow
            ?? 0,
        }
        : null,
    }
    : null;

  useEffect(() => {
    const banner = activity.bannerActivity;
    if (!banner || banner.mode === 'standard') {
      void Promise.resolve().then(() => setBannerActivitySummary(null));
      return undefined;
    }
    let mounted = true;
    void apiClientInstance?.getActivitySummary(banner.id).then(summary => {
      if (mounted) setBannerActivitySummary({ ...summary, outcome: summary.outcome ?? 'exited', recommendation: null });
    }).catch(() => {
      if (mounted) setBannerActivitySummary(null);
    });
    return () => { mounted = false; };
  }, [activity.bannerActivity, apiClientInstance]);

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
    unfinished: resumeCardPayload,
    engineMode: manager.dailyPlanResponse?.engineMode
      ?? (dailyBrief.payload?.engineMode ?? 'unknown'),
    dailyPlan: onboardingFinishedThisLoad ? null : dailyBrief.payload,
    postExamId: manager.postExamId,
    activityInProgress: activity.bannerActivity && activity.bannerActivity.mode !== 'standard' && bannerActivitySummary
      ? {
        activityId: activity.bannerActivity.id,
        mode: activity.bannerActivity.mode,
        focusCategoryIds: activity.bannerActivity.focus_category_ids,
        answered: bannerActivitySummary.answered,
        lastActivityAt: activity.bannerActivity.last_activity_at,
      }
      : null,
    sessionSummary: activitySummary,
    welcomeBack,
    interviewNotStarted,
  });



  const dismissActivitySummary = useCallback(() => {
    if (activitySummary) {
      void LearningActivityService.markSummaryShown(activitySummary.activityId);
      if (activity.interruptedActivity?.id === activitySummary.activityId) {
        activity.markInterruptedSummaryShown();
      }
    }
    setActivitySummary(null);
  }, [activity, activitySummary]);

  const requestExit = useCallback(() => {
    const answered = resumePayload?.answered ?? manager.unfinishedStandardInterview?.current_index ?? null;
    setLastExitAnswered(typeof answered === 'number' ? answered : null);
    setExitRequest({ kind: 'exit' });
  }, [manager.unfinishedStandardInterview?.current_index, resumePayload?.answered]);

  const confirmExit = useCallback(async () => {
    if (exitBusy) return;
    setExitBusy(true);
    manager.stopVoiceMode();
    const ok = await activity.endActivity('exited');
    setExitBusy(false);
    if (!ok) return;
    setExitRequest(null);
    setPausedNotice(null);
  }, [activity, exitBusy, manager]);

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

  // §7 shared flow: Recommended Next Step, summary options, the Daily Brief and
  // the come-back entry all save the same settings, start through the same hook
  // path and roll back completely when any step fails. Nothing is half-applied.
  const applyAndStart = useCallback(async (
    action: RecommendationMessageAction,
    surface: 'next_step_card' | 'right_panel' | 'welcome_banner' | 'exam_review' = 'next_step_card',
  ): Promise<RecommendedAcceptResult> => {
    const currentSnapshot = manager.recommendationPanel?.snapshotId ?? null;
    if (action.snapshotId && currentSnapshot && action.snapshotId !== currentSnapshot) {
      await manager.refreshRecommendationPlan();
      return 'stale';
    }
    const proposed = buildRecommendationSettingsPatch(action, userSettings, testVersion);
    const snapshot: Partial<UserSettings> = {};
    for (const key of Object.keys(proposed) as (keyof UserSettings)[]) {
      snapshot[key] = userSettings[key] as never;
    }
    const restore = async () => {
      if (Object.keys(snapshot).length === 0) return;
      try {
        await updateUserSettings(snapshot, { requireDatabase: true });
      } catch (error) {
        logger.error('Could not restore settings after a failed start.', undefined, {
          error: String(error),
        });
      }
    };
    if (Object.keys(proposed).length > 0) {
      try {
        await updateUserSettings(proposed, { requireDatabase: true });
      } catch {
        return 'save_failed';
      }
    }
    const started = await manager.applyRecommendedAction(action, undefined, surface);
    if (!started) {
      await restore();
      return 'start_failed';
    }
    // Mock, English practice and a resumed mock all run on the standard row,
    // even though their server action omits `params.mode`.
    const activityMode: SimulationMode = action.actionType === 'take_mock_interview'
      || action.actionType === 'resume_mock_interview'
      || action.actionType === 'practice_english'
      ? 'standard'
      : modeFromRecommendedAction(action);
    const row = await activity.startActivity({
      mode: activityMode,
      focusCategoryIds: focusFromRecommendedAction(action).focusIds,
    });
    if (!row) {
      await restore();
      return 'start_failed';
    }
    if (!isDesktop) setMobileWorkspace('interview');
    showToast(tConversation('workspace.cards.startedToast', {
      mode: tConversation(`workspace.right.${activityMode}.label`),
    }));
    return 'started';
  }, [
    activity,
    isDesktop,
    manager,
    showToast,
    tConversation,
    testVersion,
    updateUserSettings,
    userSettings,
  ]);

  const handleAcceptRecommendedAction = async (
    action: RecommendationMessageAction,
  ): Promise<RecommendedAcceptResult> => applyAndStart(action, 'right_panel');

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
    options: { confirmedReplace?: boolean; origin?: 'user' | 'recommended' | 'resume' } = {},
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
      // F-12: "Start new" over an unfinished interview ends that attempt, so
      // its earlier session needs its end-of-activity report. Nothing else
      // writes it, because the open activity is reused for the new exam.
      const supersededSessionId = action === 'new' && manager.hasUnfinishedStandardInterview
        ? manager.unfinishedStandardInterview?.session_id ?? null
        : null;
      let startedExamId: string | null = null;
      const started = await manager.startStandardInterview(action, {
        origin: action === 'resume' ? 'resume' : (options.origin ?? 'user'),
        confirmedReplace: options.confirmedReplace === true,
        onStarted: exam => { startedExamId = exam?.id ?? null; },
      });
      if (started) {
        setSimulationMode('standard');
        if (!isDesktop) setMobileWorkspace('interview');
        const openStandardActivity = activity.state === 'active' && activity.activity?.mode === 'standard'
          ? activity.activity
          : null;
        if (openStandardActivity) {
          // A-4: resume/new reuses the open Standard activity and links the
          // exam row to it instead of closing and opening a second activity.
          if (startedExamId && openStandardActivity.exam_id !== startedExamId) {
            await LearningActivityService.linkExam(openStandardActivity.id, startedExamId);
          }
        } else {
          await activity.startActivity({ mode: 'standard', examId: startedExamId });
        }
        refreshReportAfterEnd(supersededSessionId);
      } else if (action === 'new' && manager.hasUnfinishedStandardInterview) {
        // A-6/F-13: the five unconfirmed "start new" callers must say why
        // nothing happened and offer Resume instead of silently doing nothing.
        setPausedNotice({ answered: manager.unfinishedStandardInterview?.current_index ?? 0 });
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
    await activity.startActivity({
      mode,
      focusCategoryIds: parseLearningGoal(_goal, testVersion).selectedIds,
    });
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
    await activity.startActivity({
      mode: simulationMode === 'standard' ? 'practice' : simulationMode,
      focusCategoryIds: selection.selectedIds,
    });
    try {
      await updateUserSettings({ learning_goal: goal });
    } catch (error) {
      logger.warn('The focus choice started the first question, but the account goal could not be refreshed in memory.', {
        error: String(error),
      });
    }
  };

  // Speak at the Ready gate: the interview only starts once the microphone is
  // actually listening. If it cannot start, the gate stays open and the
  // microphone error is shown, so the learner can retry or choose Type.
  const [speakConsent, setSpeakConsent] = useState<{ label: string } | null>(null);
  const [speakConsentError, setSpeakConsentError] = useState<string | null>(null);

  const startReadyBySpeaking = async (label: string): Promise<void> => {
    const listening = await manager.startVoiceMode();
    if (!listening) {
      manager.stopVoiceMode();
      return;
    }
    await manager.confirmReady(label);
  };

  const acceptSpeakConsent = async () => {
    const pending = speakConsent;
    if (!pending) return;
    setSpeakConsentError(null);
    void manager.prepareVoiceCapture();
    try {
      await updateUserSettings({ mic_consent_version: MIC_CONSENT_VERSION });
    } catch (error) {
      manager.releasePreparedVoiceCapture();
      setSpeakConsentError(error instanceof Error ? error.message : tConversation('workspace.voice.consentSaveFailed'));
      return;
    }
    setSpeakConsent(null);
    await startReadyBySpeaking(pending.label);
  };

  const speakConsentModal = speakConsent ? (
    <MicConsentModal
      onAccept={() => { void acceptSpeakConsent(); }}
      onCancel={() => {
        manager.releasePreparedVoiceCapture();
        setSpeakConsent(null);
        setSpeakConsentError(null);
      }}
      error={speakConsentError}
    />
  ) : null;

  const handleWelcomeAction = async (messageId: string, action: MessageAction) => {
    if (action.kind === 'recommendation') {
      const applied = await manager.applyRecommendedAction(action, messageId);
      if (applied) {
        await activity.startActivity({
          mode: modeFromRecommendedAction(action),
          focusCategoryIds: focusFromRecommendedAction(action).focusIds,
        });
      }
      return;
    }
    if (action.kind === 'ready') {
      // Standard and Practice/Study both gate the first question behind this
      // choice. Speak opens the microphone and starts in voice mode; Type (and
      // older saved messages with a plain Ready) starts in text mode. The hook
      // sends the dedicated modeReady flag when a Learning Mode gate is pending,
      // so the server can use its latest persisted focus.
      if (action.input === 'voice') {
        analytics.track('ready_choice', { input: 'voice' });
        // The microphone prompt must start inside this tap on iOS.
        void manager.prepareVoiceCapture();
        if (!hasMicConsent(userSettings.mic_consent_version)) {
          setSpeakConsent({ label: action.label });
          return;
        }
        await startReadyBySpeaking(action.label);
        return;
      }
      if (action.input === 'text') analytics.track('ready_choice', { input: 'text' });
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
          const changed = await manager.changeMode(action.mode);
          if (changed) await activity.startActivity({ mode: action.mode, focusCategoryIds: [] });
        } else {
          await manager.startSession(true, false);
          await manager.submitFocusOnboarding({ selectedIds: [], allFocusAreas: true });
          await activity.startActivity({ mode: action.mode, focusCategoryIds: [] });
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
        await activity.startActivity({ mode: 'standard', examId: null });
      }
    } catch (error) {
      logger.error('Could not start the Standard Interview from the welcome card.', undefined, { error: String(error) });
    }
  };

  const markDailyBriefActed = () => {
    dailyBrief.markActed();
    coordinator.send({ kind: 'daily_acted' });
  };

  const applyDailyBriefAction = async (action: RecommendationMessageAction) => {
    const result = await applyAndStart(action, 'welcome_banner');
    if (result === 'started') markDailyBriefActed();
    return result === 'started';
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

  // §3.7–§3.10: once dismissed, the same card never returns for that activity
  // or day in this load. The dismiss key is derived from the resolved card id.
  const dismissActivityCard = (cardId: string) => {
    const type = cardId.split(':')[0];
    const card = type === 'session_summary'
      || type === 'activity_in_progress'
      || type === 'welcome_back'
      || type === 'interview_not_started'
      ? type
      : null;
    if (!card) return;
    if (card === 'session_summary') dismissActivitySummary();
    if (card === 'interview_not_started') setInterviewNotStarted(null);
    if (card === 'welcome_back') {
      setWelcomeBack(null);
      if (user?.id) {
        markWelcomeBackDismissed(user.id, accountDate);
        void LearningActivityService.getEndedBetween(user.id, {
          from: new Date(Date.now() - 36 * 3600 * 1000).toISOString(),
          to: new Date().toISOString(),
          limit: 10,
        }).then(rows => {
          const latest = rows.filter(row => isOnAccountDate(row.ended_at, accountDate, userSettings.account_timezone || 'UTC')).pop();
          if (latest) void LearningActivityService.markSummaryShown(latest.id);
        });
      }
    }
    coordinator.send({ kind: 'activity_dismissed', card: cardId });
  };

  const reportExamId = coordinator.cards.sheet?.type === 'interview_report'
    ? coordinator.cards.sheet.payload.examId
    : null;
  const reportSheetVisible = reportExamId !== null;
  // CardHost renders nothing when neither a sheet nor a banner exists. Passing
  // its element unconditionally would make CardStage treat the stage as
  // occupied forever, leaving the chat layer inert and hidden from assistive
  // technology even when no card is open.
  const hasStageCard = reportSheetVisible || coordinator.cards.banner !== null;
  const stageCardKey = reportExamId
    ? `interview_report:${reportExamId}`
    : coordinator.cards.banner
      ? `${coordinator.cards.banner.type}:${coordinator.cards.banner.id}`
      : null;
  const dismissStageCard = () => {
    const card = coordinator.cards.banner;
    if (!card) return;
    if (card.type === 'daily_brief') {
      dismissDailyBrief();
      return;
    }
    if (card.type === 'resume_interview') {
      dismissResumeInterview();
      return;
    }
    dismissActivityCard(card.id);
  };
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

  const applySimulationModeChange = async (mode: SimulationMode): Promise<void> => {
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
      const changed = await manager.changeMode(mode);
      if (changed) await activity.startActivity({ mode, focusCategoryIds: [] });
    }
  };

  const handleSimulationModeChange = (mode: SimulationMode): void => {
    if (mode === simulationMode) return;
    // §2.5: an active activity is exited through the same dialog as the stop
    // button, not silently switched underneath the learner.
    if (activity.state === 'active') {
      setLastExitAnswered(resumePayload?.answered ?? null);
      setExitRequest({ kind: 'switch', mode });
      return;
    }
    void applySimulationModeChange(mode);
  };

  // "Begin" beside a Learning Mode: bring the chat forward, then start that
  // mode by the same rules the rest of the app uses, looking at what the chat
  // is doing right now.
  const handleBeginMode = (mode: SimulationMode): void => {
    if (!isDesktop) setMobileWorkspace('interview');
    if (activity.state === 'ending') return;
    if (activity.state === 'active' || activity.state === 'starting') {
      // The same mode is already running: nothing to start, the chat is shown.
      if (activity.activity?.mode === mode) return;
      // A different mode is running: use the exit / switch dialog.
      handleSimulationModeChange(mode);
      return;
    }
    // An unfinished activity of this mode waits on the in-progress banner:
    // Begin continues it instead of opening a second one.
    if (activity.bannerActivity?.mode === mode) {
      void activity.continueActivity();
      return;
    }
    if (mode === 'standard') {
      void startStandardInterview('new');
      return;
    }
    void applySimulationModeChange(mode);
  };

  const confirmExitToMode = async () => {
    if (exitRequest?.kind !== 'switch' || exitBusy) return;
    setExitBusy(true);
    manager.stopVoiceMode();
    const exitedMode = activity.activity?.mode ?? simulationMode;
    const answered = lastExitAnswered ?? 0;
    const ok = await activity.endActivity('exited');
    setExitBusy(false);
    if (!ok) return;
    setExitRequest(null);
    if (exitedMode === 'standard' && answered > 0) {
      setPausedNotice({ answered });
      manager.appendSystemLine(tConversation('workspace.activity.pausedSystemLine', { count: answered }));
      if (pausedNoticeTimerRef.current !== null) window.clearTimeout(pausedNoticeTimerRef.current);
      pausedNoticeTimerRef.current = window.setTimeout(() => {
        setPausedNotice(null);
        pausedNoticeTimerRef.current = null;
      }, 15000);
    }
    await applySimulationModeChange(exitRequest.mode);
  };
  const cardHost = (
    <CardHost
      cards={coordinator.cards}
      direction={direction}
      accountDate={accountDate}
      onApplyRecommendation={applyDailyBriefAction}
      onStartStandard={startFromDailyBrief}
      onResumeInterview={() => startStandardInterview('resume', { origin: 'resume' })}
      onStartNewInterview={() => startStandardInterview('new', { confirmedReplace: true })}
      onRetryResumeLookup={() => { void manager.refreshStandardInterviewLookup(); }}
      onWarmUpInterview={applyDailyBriefAction}
      onDismissCard={dismissActivityCard}
      onContinueActivity={() => { void activity.continueActivity(); }}
      onEndActivity={() => { void activity.endActivity('exited'); }}
      onStartMode={mode => { void applySimulationModeChange(mode); }}
      onStartInterview={() => startStandardInterview('new')}
      onFinishForNow={() => { dismissActivitySummary(); setInterviewNotStarted(null); }}
      onOpenTodayReport={() => {
        const today = dailyReports.find(report => report.date === accountDate);
        if (today) setSelectedDailyReport(today);
      }}
      onDismissDailyBrief={dismissDailyBrief}
      onDismissResume={dismissResumeInterview}
      onOpenReport={openDailyReport}
      report={activeReportView}
      onCloseReport={closeExamReview}
      onSaveReportDecision={interviewReport.saveDecision}
      onContinueReportDecision={interviewReport.continueDecision}
      onRetryReport={examId => { void interviewReport.load(examId); }}
    />
  );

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
    setOnboardingFinishedThisLoad(false);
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
      const started = await manager.startSession(true, false);
      if (!started) return;
      const focusStarted = await manager.submitFocusOnboarding({
        selectedIds: focus.focusIds,
        allFocusAreas: focus.allFocusAreas,
      });
      if (!focusStarted) return;
      const goal = serializeLearningGoal(
        focus.focusIds,
        '',
        testVersion,
        focus.allFocusAreas,
      );
      await activity.startActivity({
        mode: simulationMode === 'standard' ? 'practice' : simulationMode,
        focusCategoryIds: focus.focusIds,
      });
      try {
        await updateUserSettings({ learning_goal: goal });
      } catch (error) {
        logger.warn('The focus choice started the first question, but the account goal could not be refreshed in memory.', {
          error: String(error),
        });
      }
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
    // Claim the handoff before the status flips so no card can render in the gap.
    if (status === 'completed' || status === 'skipped') setOnboardingFinishedThisLoad(true);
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
      setOnboardingFinishedThisLoad(false);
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

  useEffect(() => {
    notifyActivityEndRef.current = () => addNotification({
      type: 'session',
      title: tCommon('notifications.sessionCompleteTitle'),
      body: tCommon('notifications.sessionCompleteBody'),
    });
  }, [addNotification, tCommon]);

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

  const exitDialog = exitRequest ? (() => {
    const exitMode = activity.activity?.mode ?? simulationMode;
    const modeName = exitMode === 'practice'
      ? tConversation('workspace.activity.modePractice')
      : exitMode === 'study'
        ? tConversation('workspace.activity.modeStudy')
        : tConversation('workspace.activity.modeStandard');
    const isSwitch = exitRequest.kind === 'switch';
    const nextName = isSwitch
      ? exitRequest.mode === 'practice'
        ? tConversation('workspace.activity.modePractice')
        : exitRequest.mode === 'study'
          ? tConversation('workspace.activity.modeStudy')
          : tConversation('workspace.activity.modeStandard')
      : modeName;
    const answered = lastExitAnswered ?? resumePayload?.answered ?? 0;
    const title = isSwitch
      ? tConversation('workspace.activity.dialogSwitchTitle', { mode: modeName, nextMode: nextName })
      : exitMode === 'standard'
        ? tConversation('workspace.activity.dialogInterviewAnswersTitle')
        : exitMode === 'practice'
          ? tConversation('workspace.activity.dialogPracticeTitle')
          : tConversation('workspace.activity.dialogStudyTitle');
    const body = isSwitch
      ? exitMode === 'standard'
        ? tConversation('workspace.activity.dialogInterviewAnswersBody')
        : exitMode === 'practice'
          ? tConversation('workspace.activity.dialogPracticeBody')
          : tConversation('workspace.activity.dialogStudyBody')
      : exitMode === 'standard'
        ? answered > 0
          ? tConversation('workspace.activity.dialogInterviewAnswersBody')
          : tConversation('workspace.activity.dialogInterviewEmptyBody')
        : exitMode === 'practice'
          ? tConversation('workspace.activity.dialogPracticeBody')
          : tConversation('workspace.activity.dialogStudyBody');
    const confirmLabel = isSwitch
      ? exitMode === 'standard'
        ? tConversation('workspace.activity.pauseAndSwitch')
        : tConversation('workspace.activity.switch')
      : exitMode === 'standard'
        ? tConversation('workspace.activity.exit')
        : exitMode === 'practice'
          ? tConversation('workspace.activity.endPractice')
          : tConversation('workspace.activity.endStudy');
    return (
      <ActivityExitDialog
        title={title}
        body={body}
        confirmLabel={confirmLabel}
        cancelLabel={tConversation('workspace.activity.keepGoing')}
        variant={!isSwitch && exitMode === 'standard' && answered > 0 ? 'destructive' : 'primary'}
        busy={exitBusy}
        onConfirm={() => {
          if (isSwitch) void confirmExitToMode();
          else void confirmExit();
        }}
        onCancel={() => setExitRequest(null)}
      />
    );
  })() : null;

  // ── Mobile layout ──
  // PR-2 (§3.2, §3.11): the intro/Ready gate owns the first turn, so the stop
  // icon stays hidden until the learner can actually answer.
  const lastConversationMessage = manager.conversationHistory[manager.conversationHistory.length - 1];
  const readyActionPending = lastConversationMessage?.actions?.some(action => action.kind === 'ready') ?? false;
  // The Ready gate is read from the saved conversation. Until it has been
  // restored, treat the gate as unknown (closed) so the Exit control does not
  // flash on refresh and then vanish once the gate appears.
  const historyRestoring = manager.isHistoryHydrated === false;
  const awaitingReady = manager.modeReadyPending || readyActionPending || historyRestoring;
  const endedSituation: EndedComposerSituation | null = (() => {
    if (activity.state === 'active' || activity.state === 'starting' || activity.state === 'ending') return null;
    if (manager.focusOnboarding) return null;
    const ended = activity.lastEnded ?? (
      activity.activity?.ended_at
        ? { activity: activity.activity, answered: lastExitAnswered ?? 0 }
        : null
    );
    if (ended) {
      const mode = ended.activity.mode;
      if (mode === 'standard') {
        if (manager.postExamId) return 'interviewCompleted';
        const answered = lastExitAnswered ?? resumePayload?.answered ?? 0;
        return answered > 0 ? 'interviewPaused' : 'interviewEnded';
      }
      return mode === 'practice' ? 'practiceEnded' : 'studyEnded';
    }
    if (resumePayload) return 'interviewPaused';
    return activity.state === 'idle' ? 'chooseStart' : null;
  })();

  const resumePausedInterview = async () => {
    setPausedNotice(null);
    if (activity.state === 'active') {
      const ok = await activity.endActivity('exited');
      if (!ok) return;
    }
    await startStandardInterview('resume');
  };

  const toastElement = toastNotice ? (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-toast mx-auto w-fit max-w-[calc(100%-2rem)] rounded-full bg-deep-navy px-4 py-2 text-center text-sm font-semibold text-star-white shadow-lg md:bottom-6"
    >
      {toastNotice}
    </div>
  ) : null;

  if (!isDesktop) {
    return (
      <PanelLayoutProvider value={panelLayout}>
      <div className="flex flex-col h-dvh w-full bg-immigo-gray-50 dark:bg-gray-900 text-deep-navy dark:text-gray-100 font-sans antialiased overflow-hidden">
        {welcomeModal}
        {speakConsentModal}
        {exitDialog}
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
          <AccountSettingsPage
          onNavigateBack={() => setShowAccountSettings(false)}
          isDesktop={false}
          onOpenSubscription={() => { setShowAccountSettings(false); setShowSubscription(true); }}
        />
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
          onOpenHelpSupport={() => setShowHelpSupport(true)}
          onOpenInviteFriends={() => setShowInviteFriends(true)}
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
              weeklyGradedAnswerTarget={userSettings.weekly_graded_answer_target}
              isGeneratingProgressReport={manager.isGeneratingProgressReport}
              recommendationPanel={manager.recommendationPanel}
              onStartPractice={startProgressSimulation}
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
          stageCard={hasStageCard ? cardHost : null}
          stageCardKey={stageCardKey}
          stageDismiss={reportSheetVisible ? undefined : dismissStageCard}
          stageScrollAllowed={reportSheetVisible}
          stageNextSet={manager.dailyPlanResponse?.nextSet ?? null}
          activityProgress={activityProgress}
          standardInterviewProgress={standardInterviewProgress}
          activityState={activity.state}
          activityMode={activity.activity?.mode ?? simulationMode}
          awaitingReady={awaitingReady}
          endedSituation={endedSituation}
          onExitActivity={requestExit}
          pausedNotice={pausedNotice ? (
            <InterviewPausedNotice
              answered={pausedNotice.answered}
              onResume={() => { void resumePausedInterview(); }}
              onDismiss={() => setPausedNotice(null)}
            />
          ) : null}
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
              onBeginMode={handleBeginMode}
              runningMode={activity.state === 'active' ? activity.activity?.mode ?? null : null}
              hasUnfinishedStandardInterview={manager.hasUnfinishedStandardInterview}
              isCheckingStandardInterview={manager.isCheckingStandardInterview}
              standardInterviewLookupFailed={manager.standardInterviewLookupFailed}
              onRetryStandardInterviewLookup={() => { void manager.refreshStandardInterviewLookup(); }}
              onResumeStandardInterview={() => { void startStandardInterview('resume', { origin: 'resume' }); }}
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
              recommendationLoading={manager.isRecommendationLoading}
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
        {toastElement}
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
      {speakConsentModal}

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
        <AccountSettingsPage
          onNavigateBack={() => setShowAccountSettings(false)}
          isDesktop={isDesktop}
          onOpenSubscription={() => { setShowAccountSettings(false); setShowSubscription(true); }}
        />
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
          onPrint={(report) => void printReport(report, i18n.language, direction)}
          isMobile={!isDesktop}
        />
      )}

      {exitDialog}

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
        onOpenHelpSupport={() => setShowHelpSupport(true)}
        onOpenInviteFriends={() => setShowInviteFriends(true)}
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
          weeklyGradedAnswerTarget={userSettings.weekly_graded_answer_target}
          isGeneratingProgressReport={manager.isGeneratingProgressReport}
          recommendationPanel={manager.recommendationPanel}
          onStartPractice={startProgressSimulation}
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
          stageCard={hasStageCard ? cardHost : null}
          stageCardKey={stageCardKey}
          stageDismiss={reportSheetVisible ? undefined : dismissStageCard}
          stageScrollAllowed={reportSheetVisible}
          stageNextSet={manager.dailyPlanResponse?.nextSet ?? null}
          activityProgress={activityProgress}
          standardInterviewProgress={standardInterviewProgress}
          activityState={activity.state}
          activityMode={activity.activity?.mode ?? simulationMode}
          awaitingReady={awaitingReady}
          endedSituation={endedSituation}
          onExitActivity={requestExit}
          pausedNotice={pausedNotice ? (
            <InterviewPausedNotice
              answered={pausedNotice.answered}
              onResume={() => { void resumePausedInterview(); }}
              onDismiss={() => setPausedNotice(null)}
            />
          ) : null}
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
          onBeginMode={handleBeginMode}
          runningMode={activity.state === 'active' ? activity.activity?.mode ?? null : null}
          hasUnfinishedStandardInterview={manager.hasUnfinishedStandardInterview}
          isCheckingStandardInterview={manager.isCheckingStandardInterview}
          standardInterviewLookupFailed={manager.standardInterviewLookupFailed}
          onRetryStandardInterviewLookup={() => { void manager.refreshStandardInterviewLookup(); }}
          onResumeStandardInterview={() => { void startStandardInterview('resume', { origin: 'resume' }); }}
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
          recommendationLoading={manager.isRecommendationLoading}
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

      {toastElement}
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
  const accountDeleted = useAccountDeleted();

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

  if (accountDeleted.deleted) return <AccountDeletedPage />;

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

  if (!session) return <AuthPage startInSignUp={accountDeleted.next === 'signup'} />;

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
