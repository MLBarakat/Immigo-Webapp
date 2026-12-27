import { useCallback, useRef, useEffect, useLayoutEffect, useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConversationContext } from '../context/conversationContextTypes';
import { ApiClient, ApiError } from '../services/apiClient';
import type {
  ActivityProgressPayload,
  MockExamAction,
  RecommendationEngineMode,
  RecommendationPlanResponse,
} from '../services/apiClient';
import {
  EnglishStageAction,
  Message,
  MessageAction,
  MessageVerdict,
  RecommendationMessageAction,
  SimulationMode,
  TestVersion,
} from '../context/conversationContextTypes';
import { ChatPersistenceService, buildTranscriptText } from '../services/chatPersistenceService';
import type { MessageSpeaker } from '../types/persistence';
import { fetchDailyProgressStats } from '../services/liveProgressService';
import { MockExamService } from '../services/mockExamService';
import type { InProgressMockExam } from '../services/mockExamService';
import { useWhisper } from './useWhisper';
import { analytics } from '../analytics';
import { logger } from '../logger';
import type { BargeIn, OnboardingStatus } from '../types/settings';
import {
  clearOnboardingHandoff,
  readOnboardingHandoff,
  writeOnboardingHandoff,
} from '../utils/onboardingHandoff';
import {
  buildRecommendationPanel,
  focusFromRecommendedAction,
  modeFromRecommendedAction,
  uiIntentForRecommendedAction,
  type RecommendationPanelState,
  type RecommendedUiIntent,
} from '../utils/recommendationActions';
import {
  MAX_SUSPENDED_MS,
  PAUSE_SETTLE_MS,
  SUSPENDED_RESUME_AFTER_MS,
  classifyPlaybackSpeech,
  getBargeInHoldDurationMs,
  hasEnoughBargeInSpeech,
  isWithinPlaybackEchoTail,
  pushRecentSpokenText,
} from '../utils/bargeIn';
import { unlockAudioPlayback, describeAudioEnvironment, acquirePollyPlaybackElement } from '../utils/audioUtils';
import { tokenizeAssistantReveal } from '../utils/revealTokens';
import {
  FOCUS_CATEGORY_IDS,
  serializeLearningGoal,
  type FocusTestVersion,
} from '../constants/focusCategories';
import type { FocusAreaSelection } from '../components/FocusAreaCombobox';
import type { FocusOnboardingState } from '../types/focus';

/** Engine and app use the same official slugs except across the 2008/2020 government rename. */
const ENGINE_FOCUS_ALIASES: Readonly<Record<string, string>> = {
  'principles-of-american-democracy': 'principles-of-american-government',
  'principles-of-american-government': 'principles-of-american-democracy',
};

function suggestedFocusFromPlan(
  response: RecommendationPlanResponse | null,
  version: FocusTestVersion,
): FocusAreaSelection | null {
  const focus = response?.engineMode === 'on' ? response.plan.sessionPlan?.focus : undefined;
  if (!focus || focus.all) return { selectedIds: [], allFocusAreas: true };
  const allowed = FOCUS_CATEGORY_IDS[version];
  const selectedIds = [...new Set(
    focus.categoryIds
      .map(id => ENGINE_FOCUS_ALIASES[id] ?? id)
      .filter(id => allowed.includes(id)),
  )].slice(0, 3);
  return selectedIds.length > 0
    ? { selectedIds, allFocusAreas: false }
    : { selectedIds: [], allFocusAreas: true };
}

interface UseConversationManagerProps {
  apiClient: ApiClient | null;
  userId?: string | null;
  voiceId?: string | null;
  simulationMode?: SimulationMode;
  testVersion?: TestVersion;
  includeEnglishSimulation?: boolean;
  preferredLanguage?: string;
  accountTimezone?: string;
  bargeIn?: BargeIn;
  isChatVisible?: boolean;
  /** First-run onboarding state. Defaults to completed so legacy callers keep the daily AI banner. */
  onboardingStatus?: OnboardingStatus;
  /** Suppresses the daily AI banner while the welcome modal or its save is active. */
  welcomeBannerSuppressed?: boolean;
  /** F-17: opens UI that a recommendation action asks for (settings/profile). */
  onRecommendedUiIntent?: (intent: RecommendedUiIntent) => void;
  /**
   * F-02/A-3: fired once when a Standard Interview reaches its terminal answer.
   * The activity coordinator owns the `completed` write; the conversation hook
   * never writes the activity row itself.
   */
  onExamCompleted?: (examId: string) => void;
  /** A-5: fired after every accepted turn so the coordinator can touch the activity. */
  onTurnAccepted?: () => void;
  /** §5.7: fired once when the server says the set is complete or fatigued. */
  onSetComplete?: (reason: 'set_complete' | 'fatigue_end') => void;
  /** PR-C §6 C-2: server-owned set progress for the session ring. */
  onActivityProgress?: (progress: ActivityProgressPayload) => void;
  /**
   * PR-2: the activity lifecycle gate. Undefined keeps the pre-PR-2 behaviour
   * for isolated tests. When present, text, voice and English actions are
   * refused unless the activity is active, and a lost gate drops late replies.
   */
  activityGate?: { isActive: boolean; activityId: string | null };
}

interface AssistantReveal {
  // One entry per assistant segment (the first bubble is the pending assistant
  // message; later segments are standalone bubbles). Revealing proceeds across
  // bubbles in order, so the "next question" bubble appears only once the
  // previous bubble's words are all spoken.
  bubbles: Array<{ messageId: string; tokens: string[]; created: boolean; verdict?: MessageVerdict; speaker?: MessageSpeaker; actions?: readonly MessageAction[] }>;
  /** Cumulative token count at the end of each bubble (index == bubble index). */
  wordCounts: number[];
  totalWords: number;
  revealedGlobal: number;
  timerId: number;
  audioNode: HTMLAudioElement | null;
  /** The current reveal step; reused when audio is released but text continues. */
  tick: () => void;
}

/** One queued assistant bubble from a text-mode turn (no Polly to pace it). */
interface TextModeSegment {
  assistantMessageId: string;
  content: string;
  verdict?: MessageVerdict;
  speaker?: MessageSpeaker;
}

/** Which assistant segment owns the committed verdict badge. */
interface VerdictPlacement {
  index: number;
  verdict: MessageVerdict;
}

interface TextModeSegmentQueue {
  timerId: number | null;
  pending: TextModeSegment[];
  /** Rendered only with the final bubble of the response. */
  actions?: readonly MessageAction[];
}

// Text mode has no audio track to pace consecutive bubbles, so each later
// bubble waits long enough to read as a separate AI response. Voice mode is
// unaffected; Polly playback still drives its reveal.
const TEXT_MODE_SEGMENT_DELAY_MS = 700;

const SILENCE_NUDGE_DELAY_MS = 15_000;
// Fix 2 safety net: how long a Polly turn blocked by the iOS autoplay policy
// may wait for a user gesture before it degrades to text-only (never worse
// than the previous behavior).
const GESTURE_RETRY_TIMEOUT_MS = 20_000;

/** Maps the active mode to the persisted speaker attribution used by export. */
function speakerForMode(mode: SimulationMode): MessageSpeaker {
  if (mode === 'standard') return 'officer';
  if (mode === 'study') return 'study_coach';
  return 'practice_coach';
}

function findLatestMockExamReviewId(messages: readonly Message[]): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const match = /^\[\[MOCK_EXAM_REVIEW:([0-9a-f-]+)\]\]$/i.exec(messages[index].content);
    if (match) return match[1];
    const linked = messages[index].actions?.find(action => action.kind === 'examReview');
    if (linked?.kind === 'examReview') return linked.examId;
  }
  return null;
}

/**
 * Report markers are deterministic per exam, so the cached copy and the
 * persisted row are the same logical message even when their timestamps
 * differ. Used to stop a refresh from rendering two report cards.
 */
function mockExamReviewIdOf(content: string): string | null {
  const match = /^\[\[MOCK_EXAM_REVIEW:([0-9a-f-]+)\]\]$/i.exec(content.trim());
  return match ? match[1].toLowerCase() : null;
}

const OPEN_ACTIVITY_GATE = { isActive: true, activityId: null } as const;

type ReadyMessageAction = Extract<MessageAction, { kind: 'ready' }>;

/** The Ready gate is two choices: answer by speaking or by typing. */
function buildReadyActions(t: (key: string) => string): ReadyMessageAction[] {
  return [
    {
      kind: 'ready',
      input: 'voice',
      label: t('workspace.center.readySpeak'),
      ariaLabel: t('workspace.center.readySpeakAria'),
      variant: 'primary',
    },
    {
      kind: 'ready',
      input: 'text',
      label: t('workspace.center.readyType'),
      ariaLabel: t('workspace.center.readyTypeAria'),
      variant: 'primary',
    },
  ];
}

export function useConversation({ apiClient, userId, voiceId, simulationMode = 'standard', testVersion = '2020', includeEnglishSimulation = false, preferredLanguage = 'en-US', accountTimezone = 'UTC', bargeIn = 'balanced', isChatVisible = true, onboardingStatus = 'completed', welcomeBannerSuppressed = false, onRecommendedUiIntent, onExamCompleted, onTurnAccepted, onSetComplete, onActivityProgress, activityGate }: UseConversationManagerProps) {
  const { t, i18n } = useTranslation('conversation');
  const activityGateRef = useRef(activityGate ?? OPEN_ACTIVITY_GATE);
  useEffect(() => {
    activityGateRef.current = activityGate ?? OPEN_ACTIVITY_GATE;
  }, [activityGate]);
  const context = useContext(ConversationContext);
  if (!context) {
    throw new Error('useConversation must be used within a ConversationProvider');
  }
  const { state: conversationState, dispatch } = context;
  const isChatVisibleRef = useRef(isChatVisible);
  useEffect(() => {
    isChatVisibleRef.current = isChatVisible;
  }, [isChatVisible]);
  const modeTransitionGenerationRef = useRef(0);
  const pendingTransitionRef = useRef<{
    introMessageId: string;
    segments: readonly string[];
    speaker?: MessageSpeaker;
    actions?: readonly MessageAction[];
  } | null>(null);
  const [isGeneratingProgressReport, setIsGeneratingProgressReport] = useState(false);
  const [dailySessionSettings, setDailySessionSettings] = useState<{ mode: SimulationMode; testVersion: TestVersion; includeEnglishSimulation: boolean } | null>(null);
  const [postExamId, setPostExamId] = useState<string | null>(null);
  // F-17 PR-Ib: the panel consumes the same response; an off engine keeps a null
  // view so no legacy UI is replaced while the engine is inert.
  const [recommendationEngineMode, setRecommendationEngineMode] = useState<RecommendationEngineMode>('off');
  const [recommendationPanel, setRecommendationPanel] = useState<RecommendationPanelState | null>(null);
  const [dailyPlanResponse, setDailyPlanResponse] = useState<RecommendationPlanResponse | null>(null);
  const [isRecommendationLoading, setIsRecommendationLoading] = useState(false);
  // False from mount until the saved conversation for this account has been
  // restored. The Ready gate lives in that history, so the UI must not decide
  // whether the learner can answer yet (the Exit control flashed on refresh).
  const [historyHydratedFor, setHistoryHydratedFor] = useState<string | null>(null);
  const isHistoryHydrated = !userId || historyHydratedFor === userId;
  const [isOnboardingHandoffPending, setIsOnboardingHandoffPending] = useState(() => Boolean(
    userId && readOnboardingHandoff(
      userId,
      ChatPersistenceService.getSessionDate(accountTimezone || 'UTC'),
    ),
  ));
  const onRecommendedUiIntentRef = useRef(onRecommendedUiIntent);
  useEffect(() => {
    onRecommendedUiIntentRef.current = onRecommendedUiIntent;
  }, [onRecommendedUiIntent]);
  const onExamCompletedRef = useRef(onExamCompleted);
  useEffect(() => {
    onExamCompletedRef.current = onExamCompleted;
  }, [onExamCompleted]);
  const onSetCompleteRef = useRef(onSetComplete);
  useEffect(() => {
    onSetCompleteRef.current = onSetComplete;
  }, [onSetComplete]);

  const onActivityProgressRef = useRef(onActivityProgress);
  useEffect(() => {
    onActivityProgressRef.current = onActivityProgress;
  }, [onActivityProgress]);
  const endedSetIdRef = useRef<string | null>(null);
  const onTurnAcceptedRef = useRef(onTurnAccepted);
  useEffect(() => {
    onTurnAcceptedRef.current = onTurnAccepted;
  }, [onTurnAccepted]);
  const [standardInterviewLookup, setStandardInterviewLookup] = useState<{
    key: string;
    status: 'checking' | 'ready' | 'error';
    exam: InProgressMockExam | null;
  } | null>(null);
  const standardInterviewLookupRequestRef = useRef<{
    key: string;
    promise: Promise<InProgressMockExam | null | undefined>;
  } | null>(null);
  const pendingTranscriptClearRef = useRef(false);
  const voiceIdRef = useRef<string | null>(voiceId ?? null);
  const simulationModeRef = useRef<SimulationMode>(simulationMode);
  const testVersionRef = useRef<TestVersion>(testVersion);
  const includeEnglishSimulationRef = useRef(includeEnglishSimulation);
  const preferredLanguageRef = useRef(preferredLanguage);
  const bargeInRef = useRef<BargeIn>(bargeIn);
  useEffect(() => {
    voiceIdRef.current = voiceId ?? null;
  }, [voiceId]);
  useEffect(() => {
    simulationModeRef.current = simulationMode;
  }, [simulationMode]);
  useEffect(() => { testVersionRef.current = testVersion; }, [testVersion]);
  useEffect(() => { includeEnglishSimulationRef.current = includeEnglishSimulation; }, [includeEnglishSimulation]);
  useEffect(() => {
    preferredLanguageRef.current = preferredLanguage;
  }, [preferredLanguage]);
  useEffect(() => {
    bargeInRef.current = bargeIn;
  }, [bargeIn]);
  const accountTimezoneRef = useRef(accountTimezone || 'UTC');
  const standardInterviewLookupKey = userId ?? null;
  const standardInterviewLookupMatches = standardInterviewLookupKey !== null
    && standardInterviewLookup?.key === standardInterviewLookupKey;
  const hasUnfinishedStandardInterview = standardInterviewLookupMatches
    && standardInterviewLookup?.status === 'ready'
    && standardInterviewLookup.exam !== null;
  const isCheckingStandardInterview = standardInterviewLookupKey !== null
    && (!standardInterviewLookupMatches || standardInterviewLookup?.status === 'checking');
  const standardInterviewLookupFailed = standardInterviewLookupMatches
    && standardInterviewLookup?.status === 'error';

  const refreshStandardInterviewLookup = useCallback(async (): Promise<InProgressMockExam | null | undefined> => {
    if (!userId) {
      setStandardInterviewLookup(null);
      standardInterviewLookupRequestRef.current = null;
      return null;
    }

    const key = userId;
    if (standardInterviewLookupRequestRef.current?.key === key) {
      return standardInterviewLookupRequestRef.current.promise;
    }

    setStandardInterviewLookup({ key, status: 'checking', exam: null });
    const request = MockExamService.getLatestInProgress(userId)
      .then(exam => {
        if (standardInterviewLookupRequestRef.current?.promise === request) {
          setStandardInterviewLookup({ key, status: 'ready', exam });
        }
        return exam;
      })
      .catch(() => {
        if (standardInterviewLookupRequestRef.current?.promise === request) {
          setStandardInterviewLookup({ key, status: 'error', exam: null });
        }
        return undefined;
      });
    standardInterviewLookupRequestRef.current = { key, promise: request };
    void request.then(() => {
      if (standardInterviewLookupRequestRef.current?.promise === request) {
        standardInterviewLookupRequestRef.current = null;
      }
    });
    return request;
  }, [userId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void refreshStandardInterviewLookup();
    });
    return () => {
      active = false;
    };
  }, [refreshStandardInterviewLookup]);

  const intervalRef = useRef<number | null>(null);
  const audioPlaybackRef = useRef<HTMLAudioElement | null>(null);
  const audioPlaybackUrlRef = useRef<string | null>(null);
  const audioPlaybackGenerationRef = useRef(0);
  const processedTranscriptRef = useRef<string>('');
  const activeTurnControllerRef = useRef<AbortController | null>(null);
  const activeAssistantMessageIdRef = useRef<string | null>(null);
  const turnGenerationRef = useRef(0);
  const sessionIdRef = useRef<string | null>(conversationState.sessionId);
  const localSessionDateRef = useRef<string>(ChatPersistenceService.getSessionDate(accountTimezone || 'UTC'));
  const getCurrentSessionDate = () => ChatPersistenceService.getSessionDate(accountTimezoneRef.current);
  // Tracks which bank question the server last asked, so the next answer is
  // graded against the correct item (server-owned grounded grading).
  const currentItemIdRef = useRef<string | null>(null);
  const [currentItemId, setCurrentItemId] = useState<string | null>(null);
  const updateCurrentItemId = useCallback((itemId: string | null) => {
    currentItemIdRef.current = itemId;
    setCurrentItemId(itemId);
  }, []);
  const examRunIdRef = useRef<string | null>(null);
  const completedExamIdRef = useRef<string | null>(null);
  const [standardInterviewElapsedSeconds, setStandardInterviewElapsedSeconds] = useState<number | null>(null);
  const standardInterviewTimerExamIdRef = useRef<string | null>(null);
  const standardInterviewElapsedMsRef = useRef(0);
  const standardInterviewTimerStartedAtRef = useRef<number | null>(null);
  /** Current English reading/writing stage of the active Standard Interview. */
  const [englishStage, setEnglishStage] = useState<'none' | 'reading' | 'writing' | 'complete' | null>(null);
  const standardInterviewTimerStorageKey = useCallback((examId: string) => (
    `immigo_standard_interview_timer:${userId ?? 'anonymous'}:${examId}`
  ), [userId]);
  const persistStandardInterviewElapsed = useCallback((examId: string, elapsedMs: number) => {
    try {
      localStorage.setItem(standardInterviewTimerStorageKey(examId), JSON.stringify({ elapsedMs }));
    } catch (error) {
      logger.warn('Could not persist Standard Interview elapsed time.', { error: String(error) });
    }
  }, [standardInterviewTimerStorageKey]);
  const startStandardInterviewTimer = useCallback((examId: string) => {
    if (!examId) return;
    if (standardInterviewTimerExamIdRef.current !== examId) {
      standardInterviewTimerExamIdRef.current = examId;
      standardInterviewElapsedMsRef.current = 0;
      try {
        const stored = localStorage.getItem(standardInterviewTimerStorageKey(examId));
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          if (typeof parsed === 'object' && parsed !== null
            && 'elapsedMs' in parsed
            && typeof parsed.elapsedMs === 'number'
            && Number.isFinite(parsed.elapsedMs)
            && parsed.elapsedMs >= 0) {
            standardInterviewElapsedMsRef.current = parsed.elapsedMs;
          }
        }
      } catch (error) {
        logger.warn('Could not restore Standard Interview elapsed time.', { error: String(error) });
      }
    }
    if (standardInterviewTimerStartedAtRef.current === null) {
      if (document.hidden) {
        persistStandardInterviewElapsed(examId, standardInterviewElapsedMsRef.current);
        setStandardInterviewElapsedSeconds(null);
        return;
      }
      standardInterviewTimerStartedAtRef.current = Date.now();
    }
    setStandardInterviewElapsedSeconds(Math.floor(
      (standardInterviewElapsedMsRef.current
        + Date.now() - standardInterviewTimerStartedAtRef.current) / 1000,
    ));
  }, [persistStandardInterviewElapsed, standardInterviewTimerStorageKey]);
  const pauseStandardInterviewTimer = useCallback((clear = false) => {
    const examId = standardInterviewTimerExamIdRef.current;
    const startedAt = standardInterviewTimerStartedAtRef.current;
    if (examId) {
      if (startedAt !== null) {
        standardInterviewElapsedMsRef.current += Math.max(0, Date.now() - startedAt);
        standardInterviewTimerStartedAtRef.current = null;
      }
      if (clear) {
        try {
          localStorage.removeItem(standardInterviewTimerStorageKey(examId));
          standardInterviewTimerExamIdRef.current = null;
          standardInterviewElapsedMsRef.current = 0;
        } catch (error) {
          logger.warn('Could not clear completed Standard Interview elapsed time.', { error: String(error) });
        }
      } else if (startedAt !== null) {
        persistStandardInterviewElapsed(examId, standardInterviewElapsedMsRef.current);
      }
    }
    setStandardInterviewElapsedSeconds(null);
  }, [persistStandardInterviewElapsed, standardInterviewTimerStorageKey]);
  const nextExamActionRef = useRef<MockExamAction | undefined>(undefined);
  const modeGoalPendingRef = useRef(false);
  const modeReadyPendingRef = useRef(false);
  const [modeReadyPending, setModeReadyPendingState] = useState(false);
  const setModeReadyPending = useCallback((pending: boolean) => {
    modeReadyPendingRef.current = pending;
    setModeReadyPendingState(pending);
  }, []);
  const modeIntroMessageIdRef = useRef<string | null>(null);
  const [focusOnboarding, setFocusOnboarding] = useState<FocusOnboardingState | null>(null);
  const focusOnboardingRef = useRef<FocusOnboardingState | null>(null);
  const suggestedFocusRef = useRef<FocusAreaSelection | null>(null);
  const updateFocusOnboarding = useCallback((next: FocusOnboardingState | null) => {
    focusOnboardingRef.current = next;
    setFocusOnboarding(next);
  }, []);
  const openingResponseRef = useRef(false);
  const reportCatchUpKeyRef = useRef<string | null>(null);
  const hydratedHistoryUserIdRef = useRef<string | null>(null);
  const skipNextHistoryCacheWriteRef = useRef(false);
  const historyChangedBeforeHydrationRef = useRef(false);
  const historyClearedBeforeHydrationRef = useRef(false);
  const latestConversationHistoryRef = useRef(conversationState.conversationHistory);
  const voiceSessionRef = useRef(conversationState.isSessionActive);
  const sessionStartGenerationRef = useRef(0);
  const [isVoiceSessionActive, setIsVoiceSessionActive] = useState(conversationState.isSessionActive);
  // True while a Polly turn is parked waiting for a user gesture to replay it
  // (Fix 2 safety net); drives the "tap anywhere to hear" banner.
  const [isAudioRetryPending, setIsAudioRetryPending] = useState(false);
  // One-shot flag: set when the server asks the user to confirm/repeat an
  // answer or complete a multi-part one (turn-policy's needs_confirmation).
  // While set (and matching the current item), the next answer is sent as a
  // confirmation retry so the server commits the honest final verdict.
  const awaitingConfirmationRef = useRef<string | null>(null);
  // PR-3: first attempt's client message id for the item awaiting
  // confirmation, so the retry can send both turns to the server (§4.3).
  const pendingAnswerMessageIdRef = useRef<string | null>(null);
  const assistantReplyPendingRef = useRef(false);
  const assistantRequestPendingRef = useRef(false);
  const assistantRequestGenerationRef = useRef(0);
  const progressReportGenerationRef = useRef(false);
  const pendingProgressReportSessionRef = useRef<string | null>(null);
  // Fetches the daily recommendation plan once per authenticated user on this
  // app load, independent of history or session state.
  const hasFetchedDailyPlanRef = useRef(false);
  // Tracking the owner lets a different user get a fresh plan without
  // duplicating POSTs on incidental effect runs or StrictMode remounts.
  const recommendationOwnerUserIdRef = useRef<string | null>(userId ?? null);
  const onboardingHandoffPendingRef = useRef(isOnboardingHandoffPending);
  // First-run handoff: the deterministic continuation is dispatched once per
  // page load. The localStorage marker survives a refresh so a failed or
  // abandoned mode start can recover the same continuation.
  const onboardingContinuationShownRef = useRef(false);
  const pendingOnboardingContinuationRef = useRef<{ content: string; actions?: MessageAction[] } | null>(null);
  // True while Polly audio is actively playing; paired with the playback node
  // to constrain interruption handling to audible assistant speech.
  const isPollyPlayingRef = useRef<boolean>(false);
  const isAssistantAudioActiveRef = useRef(false);
  // Timer handle for the post-playback AEC settle window (clears on unmount).
  const pollyMuteGateTimerRef = useRef<number | null>(null);
  const interruptionTimerRef = useRef<number | null>(null);
  const silenceNudgeTimerRef = useRef<number | null>(null);
  const silenceNudgeControllerRef = useRef<AbortController | null>(null);
  const hasSentSilenceNudgeRef = useRef(false);
  // What the assistant said aloud, newest first. An echo transcript can finish
  // after the next response has begun, so more than the current text is kept.
  const recentPollyTextsRef = useRef<string[]>([]);
  // When assistant audio last stopped (ended, or cut). Speech onsets shortly
  // after still belong to the assistant's voice tail.
  const playbackEndedAtRef = useRef<number | null>(null);
  const speechStartedDuringPollyRef = useRef(false);
  // Whether each VAD segment began during playback, keyed by its trace id. The
  // single flag above is overwritten by every later onset, which may land
  // before an earlier segment's transcript is ready.
  const segmentPlaybackOriginRef = useRef(new Map<string, boolean>());
  // A suspected interruption pauses the node instead of destroying the turn.
  const suspendedPlaybackRef = useRef<{
    node: HTMLAudioElement;
    generation: number;
    /** The transcript the pause was decided on; later changes mean continued speech. */
    transcript: string;
    startedAt: number;
    resumeTimerId: number | null;
  } | null>(null);
  const transcriptionStateRef = useRef<string>('IDLE');
  const committedSegmentTraceRef = useRef<string | null>(null);
  const assistantRevealRef = useRef<AssistantReveal | null>(null);
  const textModeSegmentQueueRef = useRef<TextModeSegmentQueue | null>(null);
  const isLoadingOlderRef = useRef(false);

  /**
   * Settles a completed assistant turn. Voice mode drives the typewriter; when
   * the mic is already off by the time the turn ends, settle to 'idle' instead
   * of falsely advertising 'listening'.
   */
  const finishAssistantTurn = useCallback(() => {
    assistantReplyPendingRef.current = false;
    dispatch({ type: 'FINISH_ASSISTANT_RESPONSE' });
    // FINISH restores 'listening' whenever the session is active; if voice
    // mode was deactivated mid-response that would misrepresent the mic state.
    if (!voiceSessionRef.current) {
      dispatch({ type: 'SET_STATUS', payload: 'idle' });
    }
  }, [dispatch]);

  /** Drops queued text-mode bubbles without rendering them (unmount/clear). */
  const cancelTextModeSegments = useCallback(() => {
    const queue = textModeSegmentQueueRef.current;
    if (!queue) return;
    if (queue.timerId !== null) window.clearTimeout(queue.timerId);
    textModeSegmentQueueRef.current = null;
  }, []);

  /**
   * Renders every bubble that is still waiting in the queue right away, then
   * settles the turn. Used when the user barges in with another message: the
   * remaining content must not appear on top of the new turn.
   */
  const flushTextModeSegments = useCallback(() => {
    const queue = textModeSegmentQueueRef.current;
    if (!queue) return;
    if (queue.timerId !== null) window.clearTimeout(queue.timerId);
    textModeSegmentQueueRef.current = null;
    queue.pending.forEach((segment, index) => {
      const isLast = index === queue.pending.length - 1;
      dispatch({
        type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
        payload: { ...segment, ...(isLast && queue.actions?.length ? { actions: queue.actions } : {}) },
      });
    });
    finishAssistantTurn();
  }, [dispatch, finishAssistantTurn]);

  /**
   * Presents a full assistant response in text mode. The first bubble appears
   * immediately; each later bubble follows after a short readable delay so a
   * multi-part answer does not pop in as one block. The turn stays pending
   * until the last bubble is on screen, which also holds back progress
   * summaries that would otherwise interleave.
   */
  const presentTextModeSegments = useCallback((
    assistantMessageId: string,
    segments: readonly string[],
    actions?: readonly MessageAction[],
    speaker?: MessageSpeaker,
    verdictPlacement?: VerdictPlacement,
  ) => {
    cancelTextModeSegments();
    const [first, ...rest] = segments;
    if (first === undefined) {
      finishAssistantTurn();
      return;
    }

    dispatch({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: {
        assistantMessageId,
        content: first,
        ...(rest.length === 0 && actions?.length ? { actions } : {}),
        ...(verdictPlacement?.index === 0 ? { verdict: verdictPlacement.verdict } : {}),
        ...(speaker ? { speaker } : {}),
      },
    });
    if (rest.length === 0) {
      finishAssistantTurn();
      return;
    }

    const queue: TextModeSegmentQueue = {
      timerId: null,
      pending: rest.map((content, index) => ({
        assistantMessageId: `asst-msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        content,
        ...(verdictPlacement?.index === index + 1 ? { verdict: verdictPlacement.verdict } : {}),
        ...(speaker ? { speaker } : {}),
      })),
      actions,
    };
    textModeSegmentQueueRef.current = queue;

    const presentNext = () => {
      if (textModeSegmentQueueRef.current !== queue) return;
      const next = queue.pending.shift();
      if (!next) {
        textModeSegmentQueueRef.current = null;
        finishAssistantTurn();
        return;
      }

      dispatch({
        type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
        payload: { ...next, ...(queue.pending.length === 0 && queue.actions?.length ? { actions: queue.actions } : {}) },
      });
      if (queue.pending.length === 0) {
        queue.timerId = null;
        textModeSegmentQueueRef.current = null;
        finishAssistantTurn();
        return;
      }
      queue.timerId = window.setTimeout(presentNext, TEXT_MODE_SEGMENT_DELAY_MS);
    };

    queue.timerId = window.setTimeout(presentNext, TEXT_MODE_SEGMENT_DELAY_MS);
  }, [cancelTextModeSegments, dispatch, finishAssistantTurn]);

  const presentModeTransitionSegments = useCallback((
    introMessageId: string,
    segments: readonly string[],
    speaker?: MessageSpeaker,
    actions?: readonly MessageAction[],
  ) => {
    cancelTextModeSegments();
    const [first, ...rest] = segments;
    if (first === undefined) {
      finishAssistantTurn();
      return;
    }

    dispatch({
      type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
      payload: {
        assistantMessageId: introMessageId,
        content: first,
        ...(speaker ? { speaker } : {}),
        ...(rest.length === 0 && actions?.length ? { actions } : {}),
      },
    });
    if (rest.length === 0) {
      finishAssistantTurn();
      return;
    }

    const queue: TextModeSegmentQueue = {
      timerId: null,
      pending: rest.map(content => ({
        assistantMessageId: `mode-goal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        content,
        ...(speaker ? { speaker } : {}),
      })),
      actions,
    };
    textModeSegmentQueueRef.current = queue;

    const presentNext = () => {
      if (textModeSegmentQueueRef.current !== queue) return;
      const next = queue.pending.shift();
      if (!next) {
        textModeSegmentQueueRef.current = null;
        finishAssistantTurn();
        return;
      }

      dispatch({
        type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
        payload: next,
      });
      if (queue.pending.length === 0) {
        queue.timerId = null;
        textModeSegmentQueueRef.current = null;
        finishAssistantTurn();
        return;
      }
      queue.timerId = window.setTimeout(presentNext, TEXT_MODE_SEGMENT_DELAY_MS);
    };

    queue.timerId = window.setTimeout(presentNext, TEXT_MODE_SEGMENT_DELAY_MS);
  }, [cancelTextModeSegments, dispatch, finishAssistantTurn]);

  const flushPendingTransition = useCallback(() => {
    const pending = pendingTransitionRef.current;
    if (!pending) return;
    pendingTransitionRef.current = null;
    presentModeTransitionSegments(pending.introMessageId, pending.segments, pending.speaker, pending.actions);
  }, [presentModeTransitionSegments]);

  useEffect(() => {
    if (isChatVisible) {
      flushPendingTransition();
    }
  }, [isChatVisible, flushPendingTransition]);

  const stopAssistantReveal = useCallback((complete = false) => {
    const reveal = assistantRevealRef.current;
    if (!reveal) return;
    window.clearInterval(reveal.timerId);
    if (complete) {
      // Flush whatever remains of every bubble so no assistant bubble is left
      // truncated when the turn is forced to finish early (audio ended,
      // autoplay-blocked, gesture-retry cancelled, …).
      for (let i = 0; i < reveal.bubbles.length; i += 1) {
        const bubble = reveal.bubbles[i];
        const startIdx = i === 0 ? 0 : reveal.wordCounts[i - 1];
        const revealedInBubble = Math.max(0, Math.min(bubble.tokens.length, reveal.revealedGlobal - startIdx));
        const remaining = bubble.tokens.slice(revealedInBubble);
        if (remaining.length === 0) continue;
        if (!bubble.created) {
          bubble.created = true;
          if (i === 0) {
            dispatch({ type: 'ADD_ASSISTANT_MESSAGE', payload: { assistantMessageId: bubble.messageId, content: remaining.join(''), ...(bubble.speaker ? { speaker: bubble.speaker } : {}) } });
          } else {
            dispatch({ type: 'ADD_STANDALONE_ASSISTANT_MESSAGE', payload: { assistantMessageId: bubble.messageId, content: remaining.join(''), ...(bubble.speaker ? { speaker: bubble.speaker } : {}) } });
          }
        } else {
          dispatch({ type: 'RECEIVE_ASSISTANT_CHUNK', payload: { assistantMessageId: bubble.messageId, content: remaining.join('') } });
        }
      }
    }
    assistantRevealRef.current = null;
  }, [dispatch]);

  const startAssistantReveal = useCallback((messageId: string, segments: readonly string[], audioNode: HTMLAudioElement | null = null, speaker?: MessageSpeaker, verdictPlacement?: VerdictPlacement, lastBubbleActions?: readonly MessageAction[]) => {
    stopAssistantReveal();
    const bubbles: Array<{ messageId: string; tokens: string[]; created: boolean; verdict?: MessageVerdict; speaker?: MessageSpeaker; actions?: readonly MessageAction[] }> = segments
      .map((segment, index) => ({
        messageId: index === 0 ? messageId : `asst-msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        tokens: tokenizeAssistantReveal(segment),
        created: false,
        ...(verdictPlacement?.index === index ? { verdict: verdictPlacement.verdict } : {}),
        ...(speaker ? { speaker } : {}),
      }))
      .filter(bubble => bubble.tokens.length > 0);
    if (bubbles.length === 0) return;
    if (lastBubbleActions?.length) bubbles[bubbles.length - 1].actions = lastBubbleActions;

    let cumulative = 0;
    const wordCounts = bubbles.map(bubble => (cumulative += bubble.tokens.length));
    const reveal: AssistantReveal = {
      bubbles,
      wordCounts,
      totalWords: cumulative,
      revealedGlobal: 0,
      timerId: 0,
      audioNode,
      tick: () => {},
    };

    // Reveal the next word across the ordered bubbles. The bubble is created on
    // its first word, so a later "next question" bubble does not exist in the
    // chat until its turn in the speech comes up.
    const commitNextWord = () => {
      const globalIndex = reveal.revealedGlobal;
      const bubbleIndex = reveal.wordCounts.findIndex(end => globalIndex < end);
      const startIdx = bubbleIndex === 0 ? 0 : reveal.wordCounts[bubbleIndex - 1];
      const bubble = reveal.bubbles[bubbleIndex];
      const token = bubble.tokens[globalIndex - startIdx];
      if (!bubble.created) {
        bubble.created = true;
        if (bubbleIndex === 0) {
          dispatch({ type: 'ADD_ASSISTANT_MESSAGE', payload: { assistantMessageId: bubble.messageId, content: token, ...(bubble.actions ? { actions: bubble.actions } : {}), ...(bubble.verdict ? { verdict: bubble.verdict } : {}), ...(bubble.speaker ? { speaker: bubble.speaker } : {}) } });
        } else {
          dispatch({ type: 'ADD_STANDALONE_ASSISTANT_MESSAGE', payload: { assistantMessageId: bubble.messageId, content: token, ...(bubble.actions ? { actions: bubble.actions } : {}), ...(bubble.verdict ? { verdict: bubble.verdict } : {}), ...(bubble.speaker ? { speaker: bubble.speaker } : {}) } });
        }
      } else {
        dispatch({ type: 'RECEIVE_ASSISTANT_CHUNK', payload: { assistantMessageId: bubble.messageId, content: token } });
      }
      reveal.revealedGlobal = globalIndex + 1;
    };

    const runTick = () => {
      if (assistantRevealRef.current !== reveal) return;
      let targetWordCount: number;
      if (reveal.audioNode) {
        const audio = reveal.audioNode;
        // Hold the reveal until the track is genuinely advancing. A parked or
        // blocked turn (the first word is already on screen) must never type
        // ahead of the voice, and a buffering stall must not race it either.
        if (audio.paused || audio.currentTime <= 0) return;
        const duration = audio.duration;
        if (Number.isFinite(duration) && duration > 0) {
          // Reveal each word when its spoken interval begins, proportional to
          // how much of the shared track has played. The word count spans all
          // bubbles, so a later next-question bubble no longer stretches the
          // first bubble's words across the whole track.
          targetWordCount = Math.min(
            reveal.totalWords,
            Math.max(1, Math.floor((audio.currentTime / duration) * reveal.totalWords) + 1)
          );
        } else {
          // Metadata can lag behind playback; keep words flowing steadily
          // until the duration is known, then resync on the next tick.
          targetWordCount = reveal.revealedGlobal + 1;
        }
      } else {
        targetWordCount = reveal.revealedGlobal + 1;
      }

      while (reveal.revealedGlobal < targetWordCount && reveal.revealedGlobal < reveal.totalWords) {
        commitNextWord();
      }

      // Without audio the reveal is self-terminating; with audio, onended owns
      // the finish (so the last words are never cut short).
      if (!reveal.audioNode && reveal.revealedGlobal >= reveal.totalWords) {
        stopAssistantReveal();
        finishAssistantTurn();
        if (activeAssistantMessageIdRef.current === messageId) activeAssistantMessageIdRef.current = null;
      }
    };
    reveal.tick = runTick;
    reveal.timerId = window.setInterval(runTick, audioNode ? 50 : 80);
    assistantRevealRef.current = reveal;
    // Create the first bubble (with its first word) immediately; later words
    // and bubbles wait for the voice to reach them.
    commitNextWord();
  }, [dispatch, stopAssistantReveal, finishAssistantTurn]);

  // At most one Polly turn may be parked awaiting a gesture replay; the ref
  // holds its cancel function so any playback teardown (barge-in, session
  // end, unmount, a newer parked turn) can dismiss it first.
  const pendingAudioRetryRef = useRef<((reason: string) => void) | null>(null);

  const dismissPendingAudioRetry = useCallback((reason: string) => {
    const cancel = pendingAudioRetryRef.current;
    pendingAudioRetryRef.current = null;
    cancel?.(reason);
  }, []);

  /**
   * Releases every Polly playback resource without touching the text reveal.
   * Used when the mic is turned off mid-response: the voice stops immediately
   * while the answer keeps typing itself out.
   */
  const releaseAudioPlayback = useCallback((reason: string) => {
    // A parked gesture-retry turn belongs to the playback being released.
    dismissPendingAudioRetry(reason);
    // A paused turn that is being replaced or torn down must never resume later.
    const suspension = suspendedPlaybackRef.current;
    if (suspension) {
      if (suspension.resumeTimerId !== null) window.clearTimeout(suspension.resumeTimerId);
      suspendedPlaybackRef.current = null;
    }
    audioPlaybackGenerationRef.current += 1;
    if (interruptionTimerRef.current !== null) {
      window.clearTimeout(interruptionTimerRef.current);
      interruptionTimerRef.current = null;
    }

    if (pollyMuteGateTimerRef.current !== null) {
      window.clearTimeout(pollyMuteGateTimerRef.current);
      pollyMuteGateTimerRef.current = null;
    }

    const audioPlayback = audioPlaybackRef.current;
    if (audioPlayback) {
      playbackEndedAtRef.current = Date.now();
      audioPlayback.onended = null;
      audioPlayback.onerror = null;
      audioPlayback.pause();
      audioPlayback.currentTime = 0;
    }
    audioPlaybackRef.current = null;

    if (audioPlaybackUrlRef.current) {
      URL.revokeObjectURL(audioPlaybackUrlRef.current);
      audioPlaybackUrlRef.current = null;
    }

    isPollyPlayingRef.current = false;
    isAssistantAudioActiveRef.current = false;
  }, [dismissPendingAudioRetry]);

  const clearAudioPlayback = useCallback(() => {
    releaseAudioPlayback('playback cleared');
    stopAssistantReveal();
  }, [releaseAudioPlayback, stopAssistantReveal]);

  /**
   * Converts the in-flight reveal to a text-paced finish after its audio has
   * been released. The remaining words keep appearing at a readable rhythm and
   * the turn settles itself when the last word lands.
   */
  const continueRevealWithoutAudio = useCallback(() => {
    const reveal = assistantRevealRef.current;
    if (!reveal || !reveal.audioNode) return;
    window.clearInterval(reveal.timerId);
    reveal.audioNode = null;
    reveal.timerId = window.setInterval(reveal.tick, 80);
  }, []);

  /**
   * Logs a Polly playback readiness snapshot: payload size + the exact
   * autoplay/policy signals (userActivation, gesture recency, visibility,
   * element state). Temporary [AUDIO-DIAG] instrumentation for the
   * mobile-only NotAllowedError investigation.
   */
  const describePollyPlayback = useCallback((
    scope: string,
    traceId: string,
    node: HTMLAudioElement,
    audioByteLength: number,
    responseTextLength: number,
  ) => {
    logger.info(`[AUDIO-DIAG] ${scope}: audio element created; payload ready for playback.`, {
      traceId,
      audioByteLength,
      responseTextLength,
      elementReadyState: node.readyState,
      elementNetworkState: node.networkState,
      elementCurrentSrc: node.currentSrc || '(none yet)',
      ...describeAudioEnvironment(),
    });
  }, []);

  /**
   * Completes an assistant turn as text-only when its audio cannot be heard
   * (mobile autoplay block or media decode failure). This is not a turn
   * failure: the text response is already revealed, so flush it fully and
   * settle the FSM exactly as a natural playback end would — without any
   * user-facing error. No audio ever played, so no AEC settle window needed.
   */
  const completeBlockedAudioTurnAsText = useCallback((traceId: string, error: unknown) => {
    const errorName = error instanceof Error ? error.name : 'UnknownError';
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.warn('Assistant audio unavailable; completing turn as text.', {
      traceId,
      errorName,
      errorMessage,
      ...describeAudioEnvironment(),
    });
    isAssistantAudioActiveRef.current = false;
    isPollyPlayingRef.current = false;
    stopAssistantReveal(true);
    finishAssistantTurn();
    clearAudioPlayback();
  }, [stopAssistantReveal, finishAssistantTurn, clearAudioPlayback]);

  /**
   * Fix 2 safety net (iOS autoplay): when play() is rejected with
   * NotAllowedError the audio is NOT lost — the turn is parked (reveal held
   * on the first word, blob kept alive, status stays 'speaking') and a
   * one-time capture listener replays it synchronously inside the user's next
   * touch, which is where iOS re-authorizes media playback. Falls back to the
   * previous text-only completion on replay failure, timeout, or dismissal.
   */
  const parkTurnForGestureRetry = useCallback((params: {
    scope: string;
    traceId: string;
    node: HTMLAudioElement;
    blobUrl: string;
    playbackGeneration: number;
    blockedError: Error;
  }) => {
    const { scope, traceId, node, blobUrl, playbackGeneration, blockedError } = params;

    // Only one parked turn may exist at a time.
    dismissPendingAudioRetry('superseded by a newer parked turn');

    logger.warn(`[AUDIO-DIAG] ${scope}: autoplay block — turn parked, awaiting next user gesture.`, {
      traceId,
      errorName: blockedError.name,
      errorMessage: blockedError.message,
      ...describeAudioEnvironment(),
    });
    setIsAudioRetryPending(true);

    let settled = false;
    let timeoutId: number | null = null;

    function finishCleanup(): boolean {
      if (settled) return false;
      settled = true;
      document.removeEventListener('pointerup', handleGesture, true);
      document.removeEventListener('touchend', handleGesture, true);
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (pendingAudioRetryRef.current === cancel) pendingAudioRetryRef.current = null;
      setIsAudioRetryPending(false);
      return true;
    }

    // Dismissal path (barge-in / session end / unmount / supersede): flush
    // the parked bubble's remaining words so it never stays truncated, but
    // leave the FSM to whoever is dismissing us (they are already settling).
    function cancel(reason: string) {
      if (!finishCleanup()) return;
      stopAssistantReveal(true);
      logger.info(`[AUDIO-DIAG] ${scope}: parked turn cancelled (${reason}).`, {
        traceId,
        ...describeAudioEnvironment(),
      });
    }

    function handleGesture() {
      if (playbackGeneration !== audioPlaybackGenerationRef.current) {
        finishCleanup();
        logger.info(`[AUDIO-DIAG] ${scope}: parked turn superseded by a newer turn; discarding gesture retry.`, { traceId });
        return;
      }
      if (!finishCleanup()) return;
      logger.info(`[AUDIO-DIAG] ${scope}: replaying parked audio inside user gesture.`, {
        traceId,
        ...describeAudioEnvironment(),
      });
      // Re-point the shared element at the parked blob (the silent unlock
      // may have overwritten src) and replay synchronously inside this
      // gesture — a play() from within the gesture IS the iOS authorization,
      // so no separate unlock step is needed (and running it here would
      // clobber the blob src with the silent WAV).
      node.src = blobUrl;
      if (typeof node.load === 'function') {
        try {
          node.load();
        } catch {
          // Best-effort; play() below is the authoritative attempt.
        }
      }
      node.play().then(() => {
        logger.info(`[AUDIO-DIAG] ${scope}: gesture replay RESOLVED — playback recovered.`, {
          traceId,
          ...describeAudioEnvironment(),
        });
      }).catch((retryError: unknown) => {
        logger.warn(`[AUDIO-DIAG] ${scope}: gesture replay REJECTED — completing turn as text.`, {
          traceId,
          errorName: retryError instanceof Error ? retryError.name : 'Unknown',
          errorMessage: retryError instanceof Error ? retryError.message : String(retryError),
          ...describeAudioEnvironment(),
        });
        completeBlockedAudioTurnAsText(traceId, retryError);
      });
    }

    document.addEventListener('pointerup', handleGesture, true);
    document.addEventListener('touchend', handleGesture, true);
    timeoutId = window.setTimeout(() => {
      if (!finishCleanup()) return;
      logger.info(`[AUDIO-DIAG] ${scope}: gesture-retry timeout — completing parked turn as text.`, {
        traceId,
        ...describeAudioEnvironment(),
      });
      completeBlockedAudioTurnAsText(traceId, blockedError);
    }, GESTURE_RETRY_TIMEOUT_MS);

    pendingAudioRetryRef.current = cancel;
  }, [dismissPendingAudioRetry, completeBlockedAudioTurnAsText, stopAssistantReveal]);

  // Never leave a parked turn (listeners, timer, banner) behind on unmount.
  useEffect(() => {
    return () => {
      const cancel = pendingAudioRetryRef.current;
      pendingAudioRetryRef.current = null;
      cancel?.('hook unmount');
    };
  }, []);

  // Dual-Track Speculative Merger orchestration hook (lazy init on Start tap).
  const {
    currentState,
    displayTranscript,
    finalTranscript,
    isModelLoading,
    isVadReady,
    isTranscribing,
    isInitializing,
    initError,
    ensureInitialized,
    prepareMicrophoneAccess,
    releasePreparedMicrophone,
    startRecording,
    stopRecording,
    pauseVAD,
    resumeVAD,
    clearTranscript,
    micError,
    clearMicError,
    echoCancellationActive,
  } = useWhisper({
    onSpeechStart: (segmentTraceId) => {
      // The assistant's voice does not stop at `ended`: output latency and room
      // reverberation carry it into the mic for a moment after playback ends.
      const startedDuringPlayback = isAssistantAudioActiveRef.current
        || isWithinPlaybackEchoTail(Date.now(), playbackEndedAtRef.current);
      speechStartedDuringPollyRef.current = startedDuringPlayback;
      const origins = segmentPlaybackOriginRef.current;
      origins.set(segmentTraceId, startedDuringPlayback);
      // Segments that never commit (misfires, quality rejects) leave entries; cap them.
      if (origins.size > 24) origins.delete(origins.keys().next().value as string);
    },
    onSegmentCommitted: (segmentTraceId) => {
      committedSegmentTraceRef.current = segmentTraceId;
    },
  });

  // Read by the committed-transcript effect without re-running it on change.
  const echoCancellationRef = useRef<boolean | null>(null);
  useLayoutEffect(() => {
    echoCancellationRef.current = echoCancellationActive ?? null;
  }, [echoCancellationActive]);

  /**
   * Microphone-gated transition into 'listening'. The conversation status may
   * only advertise listening after capture has provably started — the mic was
   * acquired inside the gesture chain and the VAD is running on a live
   * stream. A failed acquisition surfaces the mic error and parks the session
   * in 'error' instead of pretending to listen on a dead mic.
   */
  const startListeningWithMicGate = useCallback(async (): Promise<boolean> => {
    const started = await startRecording();
    // Classifies "status went to error right after micVAD started" from the
    // console alone: this line lands immediately before the dispatch.
    logger.info('Mic gate outcome.', { started, voiceSessionActive: voiceSessionRef.current });
    if (started) {
      dispatch({ type: 'SET_STATUS', payload: 'listening' });
    } else if (voiceSessionRef.current) {
      logger.warn('Mic gate parking the session in error: capture did not start.');
      dispatch({ type: 'SET_STATUS', payload: 'error' });
    }
    return started;
  }, [startRecording, dispatch]);

  /**
   * Invariant enforcement: 'listening' must never stand while the microphone
   * is known to be unavailable. Reducer paths that settle a turn (e.g.
   * FINISH_ASSISTANT_RESPONSE during a text-only fallback) restore listening
   * unconditionally; if mic acquisition has since failed, demote to error so
   * the UI can explain why nothing is being heard.
   */
  useEffect(() => {
    if (micError && conversationState.appStatus === 'listening') {
      dispatch({ type: 'SET_STATUS', payload: 'error' });
    }
  }, [micError, conversationState.appStatus, dispatch]);

  useEffect(() => {
    sessionIdRef.current = conversationState.sessionId;
  }, [conversationState.sessionId]);
  useLayoutEffect(() => {
    accountTimezoneRef.current = accountTimezone || 'UTC';
  }, [accountTimezone]);

  useLayoutEffect(() => {
    latestConversationHistoryRef.current = conversationState.conversationHistory;
  }, [conversationState.conversationHistory]);

  // While Polly is speaking, the recognizer mostly hears Polly herself (echo) or
  // hallucinated filler (noise). Showing that as the learner's "speaking" bubble
  // is misleading, so only text that could be a real interruption is surfaced.
  const [isInterimEchoOrNoise, setIsInterimEchoOrNoise] = useState(false);

  // Sync live interim transcript modifications to viewport UI
  useEffect(() => {
    const transcript = displayTranscript.trim();
    if (pendingTranscriptClearRef.current) {
      if (!transcript) pendingTranscriptClearRef.current = false;
      return;
    }
    let hide = false;
    if (transcript && isAssistantAudioActiveRef.current) {
      const evidence = currentState === 'SPECULATIVE' || currentState === 'VERIFYING' ? 'interim' : 'committed';
      const verdict = classifyPlaybackSpeech(transcript, recentPollyTextsRef.current, evidence, echoCancellationActive ?? null);
      hide = verdict === 'echo' || verdict === 'noise';
    }
    setIsInterimEchoOrNoise(hide);
    if (hide) {
      dispatch({ type: 'CLEAR_INTERIM_TRANSCRIPT' });
      return;
    }
    dispatch({ type: 'SET_INTERIM_TRANSCRIPT', payload: displayTranscript });
  }, [displayTranscript, currentState, echoCancellationActive, dispatch]);

  useEffect(() => {
    if (!userId) {
      dispatch({ type: 'SET_LIVE_STATS', payload: null });
      return;
    }

    let isMounted = true;
    const refreshDailyStats = async () => {
      const stats = await fetchDailyProgressStats(userId, accountTimezoneRef.current);
      if (isMounted && stats) dispatch({ type: 'SET_LIVE_STATS', payload: stats });
    };
    const handleVisibilityChange = () => {
      if (!document.hidden) void refreshDailyStats();
    };

    void refreshDailyStats();
    const refreshTimer = window.setInterval(() => void refreshDailyStats(), 30_000);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      isMounted = false;
      window.clearInterval(refreshTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [userId, dispatch, updateCurrentItemId]);

  useLayoutEffect(() => {
    transcriptionStateRef.current = currentState;
  }, [currentState]);

  /** Ends the turn for real: the learner is speaking. */
  const confirmInterruption = useCallback((reason: string) => {
    const suspension = suspendedPlaybackRef.current;
    logger.info('[BARGE-IN] interruption confirmed.', { reason, wasSuspended: suspension !== null });
    clearAudioPlayback();
    dispatch({ type: 'FINISH_ASSISTANT_RESPONSE' });
  }, [clearAudioPlayback, dispatch]);

  /** Puts Polly back where she stopped: it was a false alarm. */
  const resumeSuspendedPlayback = useCallback((reason: string) => {
    const suspension = suspendedPlaybackRef.current;
    if (!suspension) return;
    if (suspension.resumeTimerId !== null) window.clearTimeout(suspension.resumeTimerId);
    suspendedPlaybackRef.current = null;
    if (audioPlaybackRef.current !== suspension.node
      || audioPlaybackGenerationRef.current !== suspension.generation
      || !isAssistantAudioActiveRef.current) return;
    logger.info('[BARGE-IN] false alarm; resuming playback.', { reason, suspendedMs: Date.now() - suspension.startedAt });
    suspension.node.play().catch((error: unknown) => {
      if (audioPlaybackGenerationRef.current !== suspension.generation) return;
      // The browser will not restart audio outside a gesture: degrade to a
      // normal interruption instead of leaving the turn silent and stuck.
      logger.warn('[BARGE-IN] resume refused; ending the turn instead.', {
        errorName: error instanceof Error ? error.name : 'Unknown',
      });
      clearAudioPlayback();
      dispatch({ type: 'FINISH_ASSISTANT_RESPONSE' });
    });
  }, [clearAudioPlayback, dispatch]);

  /** Pauses Polly on a suspected interruption and arms the false-alarm timer. */
  const suspendPlayback = useCallback((node: HTMLAudioElement, transcript: string) => {
    const startedAt = Date.now();
    const suspension = {
      node,
      generation: audioPlaybackGenerationRef.current,
      transcript,
      startedAt,
      resumeTimerId: null as number | null,
    };
    const armResumeTimer = (delayMs: number) => {
      suspension.resumeTimerId = window.setTimeout(() => {
        if (suspendedPlaybackRef.current !== suspension) return;
        const recognitionBusy = transcriptionStateRef.current === 'SPECULATIVE'
          || transcriptionStateRef.current === 'VERIFYING';
        // Recognition still working on the interruption: give it time, within a cap.
        if (recognitionBusy && Date.now() - startedAt < MAX_SUSPENDED_MS) {
          armResumeTimer(500);
          return;
        }
        resumeSuspendedPlayback('no further speech');
      }, delayMs);
    };
    suspendedPlaybackRef.current = suspension;
    logger.info('[BARGE-IN] suspected interruption; pausing playback.');
    node.pause();
    armResumeTimer(SUSPENDED_RESUME_AFTER_MS);
  }, [resumeSuspendedPlayback]);

  useEffect(() => {
    const activePlayback = audioPlaybackRef.current;
    const recognizedSpeech = displayTranscript.trim();
    if (!activePlayback || !isAssistantAudioActiveRef.current || !recognizedSpeech) return;

    if (!hasEnoughBargeInSpeech(recognizedSpeech)) return;
    // While a segment is still being recognized the text is a revisable guess.
    const evidence = currentState === 'SPECULATIVE' || currentState === 'VERIFYING' ? 'interim' : 'committed';
    const verdict = classifyPlaybackSpeech(recognizedSpeech, recentPollyTextsRef.current, evidence, echoCancellationActive ?? null);
    const suspension = suspendedPlaybackRef.current;
    if (verdict === 'echo' || verdict === 'noise') {
      if (interruptionTimerRef.current !== null) {
        window.clearTimeout(interruptionTimerRef.current);
        interruptionTimerRef.current = null;
      }
      if (suspension) resumeSuspendedPlayback(verdict);
      return;
    }

    if (suspension) {
      if (verdict === 'command' || evidence === 'committed') {
        confirmInterruption(verdict === 'command' ? 'command' : 'verified speech');
      } else if (recognizedSpeech !== suspension.transcript) {
        if (Date.now() - suspension.startedAt < PAUSE_SETTLE_MS) {
          // Audio played before the pause is still draining through the recognizer.
          suspension.transcript = recognizedSpeech;
        } else {
          // Polly is silent, so speech that carries on is not her.
          confirmInterruption('speech continued after pause');
        }
      }
      return;
    }

    if (interruptionTimerRef.current !== null) return;
    interruptionTimerRef.current = window.setTimeout(() => {
      interruptionTimerRef.current = null;
      if (audioPlaybackRef.current !== activePlayback || !isAssistantAudioActiveRef.current) return;
      // Only a revisable guess needs the pause-and-see step; a command or
      // verified speech that is not Polly's is already certain.
      if (verdict === 'command' || evidence === 'committed') {
        confirmInterruption(verdict === 'command' ? 'command' : 'verified speech');
        return;
      }
      suspendPlayback(activePlayback, recognizedSpeech);
    }, getBargeInHoldDurationMs(bargeInRef.current));
  }, [displayTranscript, currentState, echoCancellationActive, dispatch, clearAudioPlayback, confirmInterruption, resumeSuspendedPlayback, suspendPlayback]);

  // Restore this tab's latest conversation immediately; fetch the database
  // history when no local snapshot exists, or to retain its pagination cursor.
  useLayoutEffect(() => {
    hydratedHistoryUserIdRef.current = null;
    if (!userId) return;

    let isMounted = true;
    const estimatedDate = getCurrentSessionDate();

    void ChatPersistenceService.getOrCreateDailySession(userId, estimatedDate, accountTimezoneRef.current).then(async dailySession => {
      if (!isMounted) return;
      if (!dailySession) {
        setHistoryHydratedFor(userId);
        return;
      }
      // The database clock is authoritative for the session day. Read the
      // local snapshot only after resolving that date, so skewed device clocks
      // cannot briefly show another day's cached conversation.
      const localDate = dailySession.local_date ?? estimatedDate;
      localSessionDateRef.current = localDate;
      const cacheKey = `immigo_conversation_${userId}_${localDate}`;
      let cachedMessages: Message[] | null = null;
      try {
        const stored = sessionStorage.getItem(cacheKey);
        if (stored !== null) {
          const parsed: unknown = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.every((entry): entry is Message =>
            typeof entry === 'object' && entry !== null && typeof entry.id === 'string'
            && (entry.role === 'user' || entry.role === 'assistant')
            && typeof entry.content === 'string' && typeof entry.timestamp === 'string'
          )) {
            cachedMessages = parsed.slice(-100);
          } else {
            logger.warn('Ignoring invalid per-tab conversation cache.', { userId });
          }
        }
      } catch (error: unknown) {
        logger.error('Failed to read per-tab conversation cache.', undefined, {
          userId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      if (cachedMessages !== null) {
        const readyPendingForCache = dailySession.mode_ready_pending === true
          || (dailySession.current_mode === 'standard' && dailySession.current_item_id === null);
        cachedMessages = cachedMessages.map(m => {
          if (!m.actions?.length) return m;
          const actions = m.actions.filter(action => action.kind !== 'ready' || readyPendingForCache);
          return { ...m, actions: actions.length ? actions : undefined };
        });
        const cachedReviewId = findLatestMockExamReviewId(cachedMessages);
        if (cachedReviewId) {
          completedExamIdRef.current = cachedReviewId;
        }
        skipNextHistoryCacheWriteRef.current = true;
        dispatch({
          type: 'LOAD_HISTORICAL_MESSAGES',
          payload: { messages: cachedMessages, hasMore: false, oldestCursor: null, replace: true },
        });
      }
      hydratedHistoryUserIdRef.current = userId;
      sessionIdRef.current = dailySession.id;
      updateCurrentItemId(dailySession.current_item_id);
      modeGoalPendingRef.current = dailySession.mode_goal_pending;
      setModeReadyPending(dailySession.mode_ready_pending === true);
      if (dailySession.mode_goal_pending
        && (dailySession.current_mode === 'practice' || dailySession.current_mode === 'study')) {
        updateFocusOnboarding({
          mode: dailySession.current_mode,
          suggestedFocus: suggestedFocusRef.current,
          submitting: false,
          error: null,
        });
      } else {
        updateFocusOnboarding(null);
      }
      if (['standard', 'practice', 'study'].includes(dailySession.current_mode)
        && (dailySession.test_version === '2008' || dailySession.test_version === '2020')) {
        setDailySessionSettings({ mode: dailySession.current_mode as SimulationMode, testVersion: dailySession.test_version, includeEnglishSimulation: dailySession.include_english_simulation });
      }
      dispatch({ type: 'SET_SESSION_ID', payload: dailySession.id });
      const payload = await ChatPersistenceService.loadRecentMessages(userId, 50);
      if (!isMounted) return;
      const readyPendingForHistory = dailySession.mode_ready_pending === true
        || (dailySession.current_mode === 'standard' && dailySession.current_item_id === null);
      const formattedMessages: Message[] = payload.messages.map(m => ({
        id: m.id,
        role: m.role,
        content: m.content,
        timestamp: m.created_at,
        ...(m.speaker ? { speaker: m.speaker } : {}),
        ...(() => {
          const actions = (m.actions ?? []).filter(action => action.kind !== 'ready' || readyPendingForHistory);
          return actions.length ? { actions } : {};
        })(),
        ...(m.client_message_id ? { client_message_id: m.client_message_id } : {}),
      }));
      const persistedReviewId = findLatestMockExamReviewId(formattedMessages);
      if (persistedReviewId) {
        completedExamIdRef.current = persistedReviewId;
      }
      // The database page is authoritative for the window it covers. When a
      // cache painted first, replace it instead of appending the same rows
      // under freshly generated local IDs (the refresh-duplication defect).
      // Keep only locally displayed turns that the page cannot contain yet:
      // strictly newer than its newest row and not already present.
      const dedupeKey = (m: Message) => m.client_message_id ?? m.id;
      if (cachedMessages === null && !historyChangedBeforeHydrationRef.current && !historyClearedBeforeHydrationRef.current) {
        dispatch({
          type: 'LOAD_HISTORICAL_MESSAGES',
          payload: { messages: formattedMessages, hasMore: payload.hasMore, oldestCursor: payload.oldestCursor, replace: true },
        });
      } else {
        const newestDbTime = formattedMessages.reduce(
          (newest, message) => Math.max(newest, +new Date(message.timestamp)),
          Number.NEGATIVE_INFINITY
        );
        const dbKeys = new Set(formattedMessages.map(dedupeKey));
        const dbMarkerIds = new Set(
          formattedMessages
            .map(message => mockExamReviewIdOf(message.content))
            .filter((id): id is string => id !== null)
        );
        const pendingTail = latestConversationHistoryRef.current
          .filter(m => {
            if (dbKeys.has(dedupeKey(m))) return false;
            const markerId = mockExamReviewIdOf(m.content);
            if (markerId && dbMarkerIds.has(markerId)) return false;
            return +new Date(m.timestamp) > newestDbTime;
          })
          .sort((a, b) => +new Date(a.timestamp) - +new Date(b.timestamp));
        dispatch({
          type: 'LOAD_HISTORICAL_MESSAGES',
          payload: {
            messages: [...formattedMessages, ...pendingTail],
            hasMore: payload.hasMore,
            oldestCursor: payload.oldestCursor,
            replace: true,
          },
        });
      }
      setHistoryHydratedFor(userId);
    }).catch(err => {
      logger.error('Failed to hydrate chat history:', undefined, { error: String(err) });
      if (isMounted) setHistoryHydratedFor(userId);
    });

    return () => {
      isMounted = false;
    };
  }, [userId, accountTimezone, dispatch, updateCurrentItemId, updateFocusOnboarding, setModeReadyPending]);

  useEffect(() => {
    if (!userId || hydratedHistoryUserIdRef.current !== userId) return;
    if (skipNextHistoryCacheWriteRef.current) {
      skipNextHistoryCacheWriteRef.current = false;
      return;
    }
    try {
      sessionStorage.setItem(
        `immigo_conversation_${userId}_${localSessionDateRef.current}`,
        JSON.stringify(conversationState.conversationHistory.slice(-100))
      );
    } catch (error: unknown) {
      logger.error('Failed to persist per-tab conversation cache.', undefined, {
        userId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }, [conversationState.conversationHistory, userId]);

  const loadOlderMessages = useCallback(async () => {
    if (!userId || !conversationState.oldestMessageCursor || !conversationState.hasMoreHistory) return;
    // The IntersectionObserver can fire repeatedly while a page is in flight;
    // coalesce so scroll gestures never issue duplicate cursor queries.
    if (isLoadingOlderRef.current) return;
    isLoadingOlderRef.current = true;

    try {
      // No session filter: scrolling keeps walking back across previous days.
      const payload = await ChatPersistenceService.loadOlderMessages(
        userId,
        conversationState.oldestMessageCursor,
        25
      );
      const formattedMessages: Message[] = payload.messages.map(m => ({
        id: m.id,
        role: m.role,
        content: m.content,
        timestamp: m.created_at,
        ...(m.speaker ? { speaker: m.speaker } : {}),
        ...(m.actions?.length ? { actions: m.actions } : {}),
        ...(m.client_message_id ? { client_message_id: m.client_message_id } : {}),
      }));
      // Guard against duplicate rows at the cursor boundary.
      const dedupeKey = (m: Message) => m.client_message_id ?? m.id;
      const existingKeys = new Set(latestConversationHistoryRef.current.map(dedupeKey));
      const freshMessages = formattedMessages.filter(m => !existingKeys.has(dedupeKey(m)));

      dispatch({
        type: 'LOAD_HISTORICAL_MESSAGES',
        payload: {
          messages: freshMessages,
          hasMore: payload.hasMore,
          oldestCursor: payload.oldestCursor,
          replace: false
        }
      });
    } catch (err) {
      logger.error('Failed to load older messages:', undefined, { error: String(err) });
    } finally {
      isLoadingOlderRef.current = false;
    }
  }, [userId, conversationState.oldestMessageCursor, conversationState.hasMoreHistory, dispatch]);

  const generatePeriodicProgressReport = useCallback(async (activeSessionId: string) => {
    if (!apiClient) return;
    if (progressReportGenerationRef.current) {
      pendingProgressReportSessionRef.current = activeSessionId;
      return;
    }
    progressReportGenerationRef.current = true;
    setIsGeneratingProgressReport(true);
    let sessionId: string | null = activeSessionId;
    try {
      while (sessionId) {
        pendingProgressReportSessionRef.current = null;
        try {
          // F-12: this function is now a read-mostly safety net. `viewed`
          // regenerates only when an answer is newer than the stored report.
          const { reportMarkdown } = await apiClient.completeSession(sessionId, { reason: 'viewed' });
          if (!reportMarkdown.trim()) {
            throw new Error('The report service completed without returning a progress report.');
          }
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : String(error);
          logger.error('Periodic progress report generation failed.', undefined, {
            sessionId,
            error: message,
          });
        }
        sessionId = pendingProgressReportSessionRef.current;
      }
    } finally {
      progressReportGenerationRef.current = false;
      setIsGeneratingProgressReport(false);
    }
  }, [apiClient]);

  // PR-2 catch-up: once per user and account-local day, refresh a report that
  // is older than today's latest completed simulation. An unfinished
  // simulation suppresses it; the next terminal event retries the same row.
  useEffect(() => {
    if (!userId || isCheckingStandardInterview || hasUnfinishedStandardInterview) return;
    const localDate = ChatPersistenceService.getSessionDate(accountTimezoneRef.current);
    const key = `${userId}:${localDate}`;
    if (reportCatchUpKeyRef.current === key) return;
    reportCatchUpKeyRef.current = key;
    void ChatPersistenceService.getReportCatchUpSession(userId, localDate).then((sessionId) => {
      if (sessionId) void generatePeriodicProgressReport(sessionId);
    });
  }, [userId, isCheckingStandardInterview, hasUnfinishedStandardInterview, generatePeriodicProgressReport]);

  /** Reopens the microphone after the AEC settle window when voice is active. */
  const resumeListeningAfterPlayback = useCallback(() => {
    if (voiceSessionRef.current
      && !assistantReplyPendingRef.current
      && !assistantRequestPendingRef.current) {
      resumeVAD();
    }
  }, [resumeVAD]);

  /**
   * PR-2: a non-interactive transcript line (for example the Interview paused
   * notice). It is never sent to the server and carries no actions.
   */
  const appendSystemLine = useCallback((content: string) => {
    if (!content.trim()) return;
    const assistantMessageId = `system-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    dispatch({
      type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
      payload: { assistantMessageId, content, speaker: 'system' },
    });
  }, [dispatch]);

  const sendTextMessage = useCallback(async (
    text: string,
    inputMethod: 'text' | 'voice' = 'text',
    options: { modeReady?: boolean } = {},
  ): Promise<boolean> => {
    // The focus card is a blocking onboarding step. Keyboard, voice, and
    // programmatic sends stay closed until the learner presses Continue.
    if (focusOnboardingRef.current || modeGoalPendingRef.current) return false;
    // PR-2 §2.2: outside an active activity, typed input is refused here as
    // well as in the composer. The gate is the only authority.
    if (!activityGateRef.current.isActive) return false;
    // Unlock audible playback while still inside the user gesture — play()
    // calls below happen after an async gap where the gesture is long gone.
    // Text-only turns never create audio, so skip the unlock there.
    if (voiceSessionRef.current || conversationState.isSessionActive) unlockAudioPlayback();
    const validatedText = text.replace(/\s+/g, ' ').trim();
    if (!validatedText) return false;
    const requestGeneration = ++assistantRequestGenerationRef.current;
    const releaseAssistantRequestHold = () => {
      if (assistantRequestGenerationRef.current !== requestGeneration) return;
      assistantRequestPendingRef.current = false;
    };
    assistantRequestPendingRef.current = true;
    const submittedMode = simulationModeRef.current;
    pendingTranscriptClearRef.current = true;
    const isModeReadyRequest = options.modeReady === true;
    const isOpeningResponse = !isModeReadyRequest
      && (openingResponseRef.current || !currentItemIdRef.current);
    openingResponseRef.current = false;
    silenceNudgeControllerRef.current?.abort();
    silenceNudgeControllerRef.current = null;
    if (silenceNudgeTimerRef.current !== null) {
      window.clearTimeout(silenceNudgeTimerRef.current);
      silenceNudgeTimerRef.current = null;
    }
    hasSentSilenceNudgeRef.current = false;
    historyChangedBeforeHydrationRef.current = true;

    // Sending text while the assistant is still speaking counts as a
    // barge-in: cut Polly and freeze the answer where it was revealed, then
    // process the user's new turn. A text-mode response still waiting between
    // bubbles is flushed so its remaining content is not lost or overlaid on
    // top of the new turn.
    if (isPollyPlayingRef.current || isAssistantAudioActiveRef.current || assistantRevealRef.current) {
      clearAudioPlayback();
      finishAssistantTurn();
    } else if (textModeSegmentQueueRef.current) {
      flushTextModeSegments();
    }

    const traceId = `trace-id-${performance.now()}-${Math.random().toString(36).substr(2, 5)}`;
    const secureUserMessageId = `user-msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const secureAssistantMessageId = `asst-msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const userClientMessageId = `client-msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    if (!apiClient) {
      releaseAssistantRequestHold();
      dispatch({ 
        type: 'SEND_MESSAGE_FAILURE', 
        payload: { 
          error: t('systemTurns.runtimeInitializing'), 
          userMessageId: secureUserMessageId,
          assistantMessageId: secureAssistantMessageId
        } 
      });
      dispatch({ type: 'SET_STATUS', payload: 'idle' });
      return false;
    }

    if (activeTurnControllerRef.current) {
      activeTurnControllerRef.current.abort();
      if (activeAssistantMessageIdRef.current) {
        dispatch({
          type: 'REMOVE_PENDING_ASSISTANT_MESSAGE',
          payload: { assistantMessageId: activeAssistantMessageIdRef.current },
        });
      }
    }
    const turnController = new AbortController();
    activeTurnControllerRef.current = turnController;
    const turnGeneration = ++turnGenerationRef.current;
    activeAssistantMessageIdRef.current = secureAssistantMessageId;

    const userMessage: Message = { 
      id: secureUserMessageId, 
      role: 'user', 
      content: validatedText, 
      timestamp: new Date().toISOString(),
      client_message_id: userClientMessageId
    };
    let activeSessionId = sessionIdRef.current || conversationState.sessionId;
    const requestedSessionDate = getCurrentSessionDate();
    if (userId) {
      const previousSessionId = activeSessionId;
      const previousSessionDate = localSessionDateRef.current;
      const isOngoingConversation = Boolean(
        activeSessionId && (
          conversationState.isSessionActive ||
          latestConversationHistoryRef.current.length > 0 ||
          examRunIdRef.current !== null ||
          currentItemIdRef.current !== null
        )
      );
      const dailySession = await ChatPersistenceService.getOrCreateDailySession(
        userId,
        requestedSessionDate,
        accountTimezoneRef.current
      ).catch((error: unknown) => {
        releaseAssistantRequestHold();
        throw error;
      });
      const localDate = dailySession?.local_date ?? requestedSessionDate;
      if (!isOngoingConversation || !activeSessionId) {
        activeSessionId = dailySession?.id ?? null;
      }
      if (turnGeneration !== turnGenerationRef.current) {
        releaseAssistantRequestHold();
        return false;
      }
      if (activeSessionId) {
        if (previousSessionDate !== localDate && !isOngoingConversation) {
          dispatch({ type: 'CLEAR_CONVERSATION' });
          historyClearedBeforeHydrationRef.current = true;
        }
        if (!isOngoingConversation) {
          localSessionDateRef.current = localDate;
          sessionIdRef.current = activeSessionId;
          updateCurrentItemId(dailySession?.current_item_id ?? null);
          modeGoalPendingRef.current = dailySession?.mode_goal_pending ?? false;
          setModeReadyPending(dailySession?.mode_ready_pending === true);
          if (dailySession?.mode_goal_pending
            && (dailySession.current_mode === 'practice' || dailySession.current_mode === 'study')) {
            updateFocusOnboarding({
          mode: dailySession.current_mode,
          suggestedFocus: suggestedFocusRef.current,
          submitting: false,
          error: null,
        });
          }
          dispatch({ type: 'SET_SESSION_ID', payload: activeSessionId });
        }
        if (previousSessionId !== activeSessionId || previousSessionDate !== localDate) {
          if (!isOngoingConversation) {
            analytics.track('session_started', { mode: 'text' });
          }
        }
      }
    }

    if (conversationState.isSessionActive) stopRecording();
    dispatch({ type: 'SEND_MESSAGE_START', payload: { userMessage, assistantMessageId: secureAssistantMessageId } });
    dispatch({ type: 'SET_STATUS', payload: 'processing' });
    clearTranscript?.();

    // Persist User Message to Supabase
    if (userId && activeSessionId) {
      void ChatPersistenceService.persistMessage(
        activeSessionId,
        userId,
        'user',
        validatedText,
        undefined,
        undefined,
        userClientMessageId
      );
    }

    // Build 6-turn sliding window from recent conversation history
    const slidingWindow = conversationState.conversationHistory
      .filter(m => !m.id.startsWith('progress-report-')
        && !m.id.startsWith('progress-summary-')
        && !m.id.startsWith('progress-card-')
        && m.presentation !== 'progress'
        && !/^\[\[MOCK_EXAM_REVIEW:[0-9a-f-]+\]\]$/i.test(m.content))
      .slice(-6)
      .map(m => ({ role: m.role, content: m.content }));

    try {
      const maxRetryAttemptsCeiling = 3;
      let currentAttempt = 0;
      let accumulatedLastError: unknown = null;
      let responseText: string | null = null;
      let audioData: ArrayBuffer | null = null;
      let nextItemId: string | null = null;
      let needsConfirmation = false;
      let verdict: 'correct' | 'incorrect' | 'partial' | null = null;
      let verdictSegmentIndex: number | null = null;
      let examCompleted = false;
      let activityProgress: ActivityProgressPayload | null | undefined = null;
      let completedExamIdForActivity: string | null = null;
      let examReviewAction: MessageAction | null = null;
      let assistantSegments: string[] = [];

      // If we're mid-confirmation/mid-multi-part-answer on THIS item, tell the
      // server this is the follow-up turn so it commits a final verdict.
      const isConfirmationRetry = awaitingConfirmationRef.current !== null
        && awaitingConfirmationRef.current === currentItemIdRef.current;

      while (currentAttempt < maxRetryAttemptsCeiling) {
        try {
          currentAttempt++;
          const res = await apiClient.postTranscript(
            validatedText,
            slidingWindow,
            activeSessionId,
            currentItemIdRef.current,
            isConfirmationRetry,
              { headers: { 'x-correlation-trace-id': traceId }, signal: turnController.signal, voiceId: voiceIdRef.current ?? undefined, simulationMode: simulationModeRef.current, preferredLanguage: preferredLanguageRef.current, openingResponse: isOpeningResponse, testVersion: testVersionRef.current, includeEnglishSimulation: includeEnglishSimulationRef.current, examRunId: examRunIdRef.current, modeGoalResponse: modeGoalPendingRef.current, modeReady: isModeReadyRequest, examAction: nextExamActionRef.current, inputMethod, requestId: traceId, postExamId: simulationModeRef.current === 'standard' && !examRunIdRef.current ? completedExamIdRef.current : null, clientMessageId: userClientMessageId, answerMessageIds: isConfirmationRetry && pendingAnswerMessageIdRef.current ? [pendingAnswerMessageIdRef.current, userClientMessageId] : [userClientMessageId], activityId: activityGateRef.current.activityId ?? undefined }
          );
          responseText = res.responseText;
          activityProgress = res.activityProgress ?? null;
          assistantSegments = Array.isArray(res.assistantSegments) ? res.assistantSegments : [];
          audioData = res.audioData;
          nextItemId = res.nextItemId;
          needsConfirmation = res.needsConfirmation;
          verdict = res.verdict;
          verdictSegmentIndex = res.verdictSegmentIndex;
          examCompleted = res.examCompleted;
          if (res.examRunId !== null) {
            examRunIdRef.current = res.examRunId;
          }
          if (res.examCompleted) examRunIdRef.current = null;
          setEnglishStage(res.examStage ?? null);
          if (res.examCompleted && res.examReviewId) {
            // A replayed completion event must not refresh the day's report a
            // second time; the stored report is keyed by user and date.
            const alreadyCompleted = completedExamIdRef.current === res.examReviewId;
            completedExamIdRef.current = res.examReviewId;
            setPostExamId(res.examReviewId);
            if (!alreadyCompleted) {
              completedExamIdForActivity = res.examReviewId;
              // The report link rides on the last feedback bubble; it is never
              // a bubble of its own and never opens the report by itself.
              examReviewAction = {
                kind: 'examReview',
                examId: res.examReviewId,
                label: t('workspace.examReview.openReview'),
                variant: 'secondary',
              };
              // F-12: completion ends the activity as `completed`, and that
              // end writes the day's report (`activity_ended`). No legacy
              // report call is made here.
            }
          }
          modeGoalPendingRef.current = res.modeGoalPending;
          setModeReadyPending(res.modeReadyPending);
          if (isOpeningResponse) nextExamActionRef.current = undefined;
          break;
        } catch (err: unknown) {
          accumulatedLastError = err;
          if (err instanceof ApiError && err.status >= 500 && err.status < 600 && currentAttempt < maxRetryAttemptsCeiling) {
            const exponentialBackoffMs = 500 * Math.pow(2, currentAttempt - 1);
            logger.warn('Transient server proxy exception intercepted. Triggering backoff sequence retry path.', { 
              attempt: currentAttempt, 
              exponentialBackoffMs, 
              status: err.status,
              traceId 
            });
            await new Promise(resolve => setTimeout(resolve, exponentialBackoffMs));
            continue;
          }
          throw err;
        }
      }

      if (!responseText || !audioData) {
        throw accumulatedLastError || new Error('Structural Exception: Inbound gateway transmission payload properties missing.');
      }
      if (turnGeneration !== turnGenerationRef.current) return false;

      // A-3/F-02: a terminal Standard turn ends the activity through the App's
      // coordinator. Replayed completion events are deduped above.
      if (completedExamIdForActivity) {
        onExamCompletedRef.current?.(completedExamIdForActivity);
      }
      if (activityProgress) onActivityProgressRef.current?.(activityProgress);
      // §5.7: a server-marked set end closes the activity exactly once.
      if (activityProgress?.complete) {
        const activityId = activityGateRef.current.activityId;
        if (activityId && endedSetIdRef.current !== activityId) {
          endedSetIdRef.current = activityId;
          onSetCompleteRef.current?.(activityProgress.endReason ?? 'set_complete');
        }
        // A text-only set has no live voice session to stop; close the active
        // text session so the Session Summary card can take the stage.
        if (!voiceSessionRef.current) {
          dispatch({ type: 'END_SESSION' });
        }
      }
      onTurnAcceptedRef.current?.();

      // Remember the question the server just asked; the NEXT answer is graded against it.
      updateCurrentItemId(nextItemId);
      if (activeSessionId) {
        void ChatPersistenceService.saveDailySessionState(activeSessionId, {
          current_item_id: nextItemId,
          current_mode: simulationModeRef.current,
          test_version: testVersionRef.current,
          include_english_simulation: includeEnglishSimulationRef.current,
        });
      }

      // Confirmation state machine (one-shot):
      //  - server asked to confirm/complete -> arm the retry flag for this item
      //  - otherwise                        -> clear it (the round is over)
      awaitingConfirmationRef.current = needsConfirmation ? nextItemId : null;
      pendingAnswerMessageIdRef.current = needsConfirmation ? userClientMessageId : null;

      // PR-2 (I-2): answers never trigger a report or a chat progress summary.
      // The day's report is written at the first activity start and at every
      // activity end by the lifecycle coordinator. Practice/Study still refresh
      // today's live stats so any on-screen counters stay honest.
      if (verdict !== null && userId && submittedMode !== 'standard') {
        void fetchDailyProgressStats(userId, accountTimezoneRef.current).then((stats) => {
          if (stats) dispatch({ type: 'SET_LIVE_STATS', payload: stats });
        }).catch((error: unknown) => {
          logger.error('Daily progress refresh failed after a committed answer.', undefined, {
            error: error instanceof Error ? error.message : String(error),
          });
        });
      }

      // Persist Assistant Message to Supabase
      const displaySegments = assistantSegments.length > 0 ? assistantSegments : [responseText];
      const verdictPlacement: VerdictPlacement | undefined = verdict && verdictSegmentIndex !== null
        ? { index: verdictSegmentIndex, verdict }
        : undefined;
      const turnSpeaker = speakerForMode(submittedMode);
      const speakerForSegment = (segment: string): MessageSpeaker =>
        /^\[\[MOCK_EXAM_REVIEW:[0-9a-f-]+\]\]$/i.test(segment.trim()) ? 'report' : turnSpeaker;
      const turnActions: readonly MessageAction[] | undefined = examReviewAction ? [examReviewAction] : undefined;
      if (userId && activeSessionId) {
        void (async () => {
          for (const [segmentIndex, segment] of displaySegments.entries()) {
            const isLastSegment = segmentIndex === displaySegments.length - 1;
            await ChatPersistenceService.persistMessage(activeSessionId, userId, 'assistant', segment, isLastSegment ? turnActions : undefined, speakerForSegment(segment));
          }
        })();
      }

      if (!conversationState.isSessionActive || !voiceSessionRef.current) {
        // Text mode renders each bubble whole; consecutive bubbles are spaced
        // out so they read as separate AI responses. The word-by-word
        // typewriter remains reserved for voice mode where it tracks Polly.
        assistantReplyPendingRef.current = true;
        presentTextModeSegments(secureAssistantMessageId, displaySegments, turnActions, turnSpeaker, verdictPlacement);
        if (examCompleted) {
          pauseStandardInterviewTimer(true);
        } else if (submittedMode === 'standard' && nextItemId && examRunIdRef.current) {
          startStandardInterviewTimer(examRunIdRef.current);
        }
        activeTurnControllerRef.current = null;
        activeAssistantMessageIdRef.current = null;
        return true;
      }

      const audioBlob = new Blob([audioData], { type: 'audio/mpeg' });
      const audioBlobUrl = URL.createObjectURL(audioBlob);
      const audioPlaybackNode = acquirePollyPlaybackElement(audioBlobUrl);
      const playbackGeneration = ++audioPlaybackGenerationRef.current;
      describePollyPlayback('Turn response', traceId, audioPlaybackNode, audioData.byteLength, responseText.length);
      audioPlaybackNode.onerror = () => {
        if (playbackGeneration !== audioPlaybackGenerationRef.current) return;
        completeBlockedAudioTurnAsText(traceId, new Error(`media decode failure (code ${audioPlaybackNode.error?.code ?? 'unknown'})`));
      };
      audioPlaybackRef.current = audioPlaybackNode;
      audioPlaybackUrlRef.current = audioBlobUrl;
      recentPollyTextsRef.current = pushRecentSpokenText(recentPollyTextsRef.current, responseText);
      assistantReplyPendingRef.current = true;
      dispatch({ type: 'SET_STATUS', payload: 'speaking' });
      // One shared Polly track covers every segment; the reveal walks bubbles
      // in order so the next-question bubble only appears once the previous
      // bubble's words have been spoken.
      startAssistantReveal(secureAssistantMessageId, displaySegments, audioPlaybackNode, turnSpeaker, verdictPlacement, turnActions);
      if (examCompleted) {
        pauseStandardInterviewTimer(true);
      } else if (submittedMode === 'standard' && nextItemId && examRunIdRef.current) {
        startStandardInterviewTimer(examRunIdRef.current);
      }

      // Keep capture active during playback so VAD can recognize a real
      // interruption; browser echo cancellation and the barge-in holdoff
      // suppress speaker bleed.
      isPollyPlayingRef.current = true;
      isAssistantAudioActiveRef.current = true;
      // Pause VAD during AI audio playback to prevent VAD from detecting its own
      // output as user speech. This prevents the crash cycle of repeated VAD
      // detections, correlation ID mismatches, and worker OOM on mobile.
      pauseVAD();
      void startRecording();
      if (pollyMuteGateTimerRef.current !== null) {
        window.clearTimeout(pollyMuteGateTimerRef.current);
        pollyMuteGateTimerRef.current = null;
      }

      logger.info('[AUDIO-DIAG] Turn response: calling audio.play().', { traceId, ...describeAudioEnvironment() });
      audioPlaybackNode.play().then(() => {
        logger.info('[AUDIO-DIAG] Turn response: audio.play() RESOLVED — audible playback started.', {
          traceId,
          ...describeAudioEnvironment(),
        });
      }).catch((error: unknown) => {
        logger.warn('[AUDIO-DIAG] Turn response: audio.play() REJECTED.', {
          traceId,
          errorName: error instanceof Error ? error.name : 'Unknown',
          errorMessage: error instanceof Error ? error.message : String(error),
          ...describeAudioEnvironment(),
        });
        if (playbackGeneration !== audioPlaybackGenerationRef.current) return;
        // Mobile autoplay policy block (iOS) — park the turn; it replays
        // inside the user's next gesture, or degrades to text on timeout.
        if (error instanceof Error && error.name === 'NotAllowedError') {
          parkTurnForGestureRetry({ scope: 'Turn response', traceId, node: audioPlaybackNode, blobUrl: audioBlobUrl, playbackGeneration, blockedError: error });
          return;
        }
        logger.error('Audio node hardware playback initialization failure exceptions handled:', undefined, { 
          errorMessage: error instanceof Error ? error.message : String(error),
          traceId
        });
        // Lower the mute gate immediately if playback failed.
        clearAudioPlayback();
        dispatch({ 
          type: 'SEND_MESSAGE_FAILURE', 
          payload: { 
            error: t('systemTurns.playbackRestricted'), 
            userMessageId: secureUserMessageId,
            assistantMessageId: secureAssistantMessageId
          } 
        });
        assistantReplyPendingRef.current = false;
        void startRecording();
      });

      audioPlaybackNode.onended = () => {
        if (playbackGeneration !== audioPlaybackGenerationRef.current) return;
        isAssistantAudioActiveRef.current = false;
        stopAssistantReveal(true);
        finishAssistantTurn();
        clearAudioPlayback();

        // Keep the mute gate active for a short debounce period after playback
        // ends so residual AEC / speaker-bleed frames are discarded before we
        // open the microphone for real user input.
        pollyMuteGateTimerRef.current = window.setTimeout(() => {
          isPollyPlayingRef.current = false;
          pollyMuteGateTimerRef.current = null;
          resumeListeningAfterPlayback();
        }, 300); // 300 ms AEC settle window
      };
      activeTurnControllerRef.current = null;
      activeAssistantMessageIdRef.current = null;
      return true;
    } catch (error: unknown) {
      if (turnController.signal.aborted || turnGeneration !== turnGenerationRef.current) return false;
      if (isOpeningResponse) openingResponseRef.current = true;
      activeAssistantMessageIdRef.current = null;
      const parsedErrorMessage = error instanceof Error ? error.message : t('systemTurns.syncFailed');
      
      dispatch({ type: 'SET_STATUS', payload: 'error' });
      dispatch({ 
        type: 'SEND_MESSAGE_FAILURE', 
        payload: { 
          error: parsedErrorMessage, 
          userMessageId: secureUserMessageId, 
          assistantMessageId: secureAssistantMessageId 
        } 
      });
      
      logger.error('Failed to dispatch prompt sequence transactions down server boundaries:', undefined, { 
        errorMessage: parsedErrorMessage,
        traceId 
      });
      
      if (conversationState.isSessionActive && voiceSessionRef.current) {
        void startRecording();
      }
      return false;
    } finally {
      if (activeTurnControllerRef.current === turnController) {
        activeTurnControllerRef.current = null;
      }
      releaseAssistantRequestHold();
    }
  }, [apiClient, userId, conversationState.sessionId, conversationState.conversationHistory, dispatch, startRecording, stopRecording, clearTranscript, clearAudioPlayback, conversationState.isSessionActive, startAssistantReveal, stopAssistantReveal, finishAssistantTurn, presentTextModeSegments, flushTextModeSegments, completeBlockedAudioTurnAsText, describePollyPlayback, parkTurnForGestureRetry, pauseVAD, resumeListeningAfterPlayback, updateCurrentItemId, updateFocusOnboarding, startStandardInterviewTimer, pauseStandardInterviewTimer, t, setModeReadyPending]);

  const requestSilenceNudge = useCallback(async () => {
    const currentItemId = currentItemIdRef.current;
    const activeSessionId = sessionIdRef.current || conversationState.sessionId;
    if (!apiClient || !currentItemId || !voiceSessionRef.current) return;

    const traceId = `trace-id-${performance.now()}-${Math.random().toString(36).substr(2, 5)}`;
    const assistantMessageId = `asst-msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const controller = new AbortController();
    silenceNudgeControllerRef.current = controller;
    try {
      const response = await apiClient.postSilenceNudge(activeSessionId, currentItemId, {
        headers: { 'x-correlation-trace-id': traceId },
        signal: controller.signal,
        voiceId: voiceIdRef.current ?? undefined,
        simulationMode: simulationModeRef.current,
        preferredLanguage: preferredLanguageRef.current,
        testVersion: testVersionRef.current,
        includeEnglishSimulation: includeEnglishSimulationRef.current,
      });
      if (controller.signal.aborted) return;
      if (!voiceSessionRef.current || !response.responseText || response.audioData.byteLength === 0) return;

      openingResponseRef.current = false;
      updateCurrentItemId(response.nextItemId ?? currentItemId);
      const nudgeSpeaker = speakerForMode(simulationModeRef.current);
      if (userId && activeSessionId) {
        void ChatPersistenceService.persistMessage(activeSessionId, userId, 'assistant', response.responseText, undefined, nudgeSpeaker);
      }

      const audioUrl = URL.createObjectURL(new Blob([response.audioData], { type: 'audio/mpeg' }));
      const audioNode = acquirePollyPlaybackElement(audioUrl);
      const playbackGeneration = ++audioPlaybackGenerationRef.current;
      describePollyPlayback('Silence nudge', traceId, audioNode, response.audioData.byteLength, response.responseText.length);
      audioNode.onerror = () => {
        if (playbackGeneration !== audioPlaybackGenerationRef.current) return;
        completeBlockedAudioTurnAsText(traceId, new Error(`media decode failure (code ${audioNode.error?.code ?? 'unknown'})`));
      };
      audioPlaybackRef.current = audioNode;
      audioPlaybackUrlRef.current = audioUrl;
      recentPollyTextsRef.current = pushRecentSpokenText(recentPollyTextsRef.current, response.responseText);
      dispatch({ type: 'SET_STATUS', payload: 'speaking' });
      startAssistantReveal(assistantMessageId, [response.responseText], audioNode, nudgeSpeaker);
      isPollyPlayingRef.current = true;
      isAssistantAudioActiveRef.current = true;
      void startRecording();
      audioNode.onended = () => {
        if (playbackGeneration !== audioPlaybackGenerationRef.current) return;
        isAssistantAudioActiveRef.current = false;
        stopAssistantReveal(true);
        finishAssistantTurn();
        clearAudioPlayback();
        pollyMuteGateTimerRef.current = window.setTimeout(() => {
          isPollyPlayingRef.current = false;
          pollyMuteGateTimerRef.current = null;
        }, 300);
      };
      logger.info('[AUDIO-DIAG] Silence nudge: calling audio.play().', { traceId, ...describeAudioEnvironment() });
      audioNode.play().then(() => {
        logger.info('[AUDIO-DIAG] Silence nudge: audio.play() RESOLVED — audible playback started.', {
          traceId,
          ...describeAudioEnvironment(),
        });
      }).catch((error: unknown) => {
        logger.warn('[AUDIO-DIAG] Silence nudge: audio.play() REJECTED.', {
          traceId,
          errorName: error instanceof Error ? error.name : 'Unknown',
          errorMessage: error instanceof Error ? error.message : String(error),
          ...describeAudioEnvironment(),
        });
        if (playbackGeneration !== audioPlaybackGenerationRef.current) return;
        // Mobile autoplay policy block (iOS) — park the turn; it replays
        // inside the user's next gesture, or degrades to text on timeout.
        if (error instanceof Error && error.name === 'NotAllowedError') {
          parkTurnForGestureRetry({ scope: 'Silence nudge', traceId, node: audioNode, blobUrl: audioUrl, playbackGeneration, blockedError: error });
          return;
        }
        logger.error('Silence reminder audio playback failed.', undefined, {
          error: error instanceof Error ? error.message : String(error),
          traceId,
        });
        clearAudioPlayback();
        void startListeningWithMicGate();
      });
    } catch (error: unknown) {
      if (controller.signal.aborted) return;
      logger.error('Unable to return the conversation to its current question after silence.', undefined, {
        error: error instanceof Error ? error.message : String(error),
        traceId,
      });
      if (voiceSessionRef.current) dispatch({ type: 'SET_STATUS', payload: 'error' });
    } finally {
      if (silenceNudgeControllerRef.current === controller) silenceNudgeControllerRef.current = null;
    }
  }, [apiClient, conversationState.sessionId, userId, dispatch, startAssistantReveal, stopAssistantReveal, finishAssistantTurn, startRecording, startListeningWithMicGate, clearAudioPlayback, completeBlockedAudioTurnAsText, describePollyPlayback, parkTurnForGestureRetry, updateCurrentItemId]);

  useEffect(() => {
    if (displayTranscript.trim()) {
      silenceNudgeControllerRef.current?.abort();
      silenceNudgeControllerRef.current = null;
      hasSentSilenceNudgeRef.current = false;
      return;
    }
    if (!conversationState.isSessionActive
      || !isVoiceSessionActive
      || !currentItemIdRef.current
      // 'connecting' = mic not confirmed yet; no capture is running, so there
      // is nothing to nudge.
      || conversationState.appStatus === 'connecting'
      || conversationState.appStatus === 'processing'
      || conversationState.appStatus === 'speaking'
      || conversationState.appStatus === 'error'
      || hasSentSilenceNudgeRef.current) {
      if (silenceNudgeTimerRef.current !== null) {
        window.clearTimeout(silenceNudgeTimerRef.current);
        silenceNudgeTimerRef.current = null;
      }
      return;
    }

    silenceNudgeTimerRef.current = window.setTimeout(() => {
      silenceNudgeTimerRef.current = null;
      hasSentSilenceNudgeRef.current = true;
      void requestSilenceNudge();
    }, SILENCE_NUDGE_DELAY_MS);

    return () => {
      if (silenceNudgeTimerRef.current !== null) {
        window.clearTimeout(silenceNudgeTimerRef.current);
        silenceNudgeTimerRef.current = null;
      }
    };
  }, [conversationState.isSessionActive, conversationState.appStatus, isVoiceSessionActive, displayTranscript, requestSilenceNudge]);

  // Word-boundary comparison for live audio transcription handoff
  useEffect(() => {
    // A new recording starts with an empty committed transcript. Clear the
    // previous utterance baseline so the next utterance is sent in full.
    if (!finalTranscript.trim()) {
      processedTranscriptRef.current = '';
      return;
    }

    const historicalString = processedTranscriptRef.current.trim();
    const activeConfirmedString = finalTranscript.trim();

    if (activeConfirmedString && activeConfirmedString !== historicalString) {
      let freshUtteranceChunk = '';

      if (!historicalString) {
        freshUtteranceChunk = activeConfirmedString;
      } else if (activeConfirmedString.startsWith(historicalString)) {
        freshUtteranceChunk = activeConfirmedString.substring(historicalString.length).trim();
      } else {
        const historicalTokens = historicalString.split(' ');
        const activeTokens = activeConfirmedString.split(' ');
        const deltaTokens = activeTokens.slice(historicalTokens.length);
        freshUtteranceChunk = deltaTokens.join(' ').trim();
      }

      if (freshUtteranceChunk) {
        // Whether this text came from speech that began during (or just after)
        // the assistant's own audio. Judged per segment: a later onset must not
        // change where an earlier segment's transcript came from.
        const committedTrace = committedSegmentTraceRef.current;
        const origin = committedTrace === null ? undefined : segmentPlaybackOriginRef.current.get(committedTrace);
        if (committedTrace !== null) segmentPlaybackOriginRef.current.delete(committedTrace);
        committedSegmentTraceRef.current = null;
        const startedDuringPlayback = origin ?? speechStartedDuringPollyRef.current;
        const verdict = startedDuringPlayback
          ? classifyPlaybackSpeech(freshUtteranceChunk, recentPollyTextsRef.current, 'committed', echoCancellationRef.current)
          : 'interrupt';
        // Echo and recognizer noise are never a learner turn.
        if (verdict !== 'echo' && verdict !== 'noise') void sendTextMessage(freshUtteranceChunk, 'voice');
      }
      processedTranscriptRef.current = activeConfirmedString;
    }
  }, [finalTranscript, sendTextMessage]);

  const initiateSession = useCallback(async (forceSessionStart = false, activateVoice = true): Promise<boolean> => {
    const sessionStartGeneration = ++sessionStartGenerationRef.current;
    // Unlock audible playback while still inside the Start-tap gesture.
    if (activateVoice) {
      unlockAudioPlayback();
    } else if (voiceSessionRef.current) {
      stopRecording();
      clearAudioPlayback();
    }
    historyChangedBeforeHydrationRef.current = true;
    const requestedSessionDate = getCurrentSessionDate();
    const previousLocalDate = localSessionDateRef.current;
    const storedSessionId = sessionIdRef.current || conversationState.sessionId;
    const isOngoingConversation = Boolean(
      storedSessionId && (
        conversationState.isSessionActive ||
        latestConversationHistoryRef.current.length > 0 ||
        examRunIdRef.current !== null ||
        currentItemIdRef.current !== null
      )
    );
    const dailySession = userId ? await ChatPersistenceService.getOrCreateDailySession(userId, requestedSessionDate, accountTimezoneRef.current) : null;
    if (sessionStartGeneration !== sessionStartGenerationRef.current) return false;
    const localDate = dailySession?.local_date ?? requestedSessionDate;
    const existingSessionId = (previousLocalDate === localDate || isOngoingConversation) ? storedSessionId : null;
    let newSessionId: string | null = (isOngoingConversation && storedSessionId) ? storedSessionId : (dailySession?.id ?? existingSessionId);
    const continuingTextSession = Boolean(newSessionId && existingSessionId === newSessionId && !conversationState.isSessionActive);
    if (previousLocalDate !== localDate && !isOngoingConversation) {
      dispatch({ type: 'CLEAR_CONVERSATION' });
      historyClearedBeforeHydrationRef.current = true;
      updateCurrentItemId(null);
      awaitingConfirmationRef.current = null;
    }
    localSessionDateRef.current = localDate;
    voiceSessionRef.current = activateVoice;
    setIsVoiceSessionActive(activateVoice);
    dispatch({ type: 'START_SESSION' });
    // The first-run handoff belongs before the mode's opening bubble. Queue it
    // here (after any day-boundary CLEAR_CONVERSATION, before the session-start
    // response) so the learner sees the continuation first.
    const pendingOnboardingContinuation = pendingOnboardingContinuationRef.current;
    if (pendingOnboardingContinuation) {
      pendingOnboardingContinuationRef.current = null;
      historyChangedBeforeHydrationRef.current = true;
      dispatch({
        type: 'ADD_ASSISTANT_MESSAGE',
        payload: {
          assistantMessageId: `onboarding-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          content: pendingOnboardingContinuation.content,
          ...(pendingOnboardingContinuation.actions?.length
            ? { actions: pendingOnboardingContinuation.actions }
            : {}),
          speaker: 'system',
        },
      });
      // The continuation was shown: clear the marker so it does not resurface
      // after a later refresh while no session is active.
      if (userId) clearOnboardingHandoff(userId);
      onboardingHandoffPendingRef.current = false;
      setIsOnboardingHandoffPending(false);
    } else if (userId && simulationModeRef.current === 'standard') {
      // Standard suppresses the generic handoff bubble because its own intro
      // is the first message. Clear the marker anyway, or a refresh could
      // resurrect a bubble the learner never saw.
      clearOnboardingHandoff(userId);
      onboardingHandoffPendingRef.current = false;
      setIsOnboardingHandoffPending(false);
    }
    if (!continuingTextSession) analytics.track('session_started', { mode: activateVoice ? 'voice' : 'text' });
    processedTranscriptRef.current = '';
    pendingTranscriptClearRef.current = false;
    if (!continuingTextSession) {
      sessionIdRef.current = null;
      updateCurrentItemId(null);
      awaitingConfirmationRef.current = null;
      openingResponseRef.current = true;
    }

    if (newSessionId && dailySession) {
      sessionIdRef.current = newSessionId;
      updateCurrentItemId(currentItemIdRef.current ?? dailySession.current_item_id);
      dispatch({ type: 'SET_SESSION_ID', payload: newSessionId });
    }
    if (!newSessionId && userId) {
      const fallbackSession = await ChatPersistenceService.getOrCreateDailySession(userId, localDate, accountTimezoneRef.current);
      newSessionId = fallbackSession?.id ?? null;
      if (sessionStartGeneration !== sessionStartGenerationRef.current
        || (activateVoice && !voiceSessionRef.current)) {
        return false;
      }
      sessionIdRef.current = newSessionId;
      dispatch({ type: 'SET_SESSION_ID', payload: newSessionId });
    }

    if (continuingTextSession && currentItemIdRef.current && !forceSessionStart) {
      if (activateVoice) await startListeningWithMicGate();
      return true;
    }

    // Select the current question before opening the microphone, but leave
    // the first response to the user rather than speaking another opener.
    if (!apiClient) {
      if (activateVoice) await startListeningWithMicGate();
      return false;
    }

    if (completedExamIdRef.current) {
      nextExamActionRef.current = undefined;
      if (activateVoice) await startListeningWithMicGate();
      return true;
    }

    const traceId = `trace-id-${performance.now()}-${Math.random().toString(36).substr(2, 5)}`;
    const secureAssistantMessageId = `asst-msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const startedSpeaker = speakerForMode(simulationModeRef.current);

    // One quick retry before giving up: the single most common cause of a
    // sessionStart failure is a brand-new account hitting a transient,
    // self-resolving race (cold Lambda start, freshly-inserted rows that RLS/
    // triggers are still catching up on) — a short retry fixes the majority
    // of these without ever reaching the fallback path below.
    const attemptSessionStart = async () => {
      const sessionOptions = {
        headers: { 'x-correlation-trace-id': traceId },
        voiceId: voiceIdRef.current ?? undefined,
        simulationMode: simulationModeRef.current,
        preferredLanguage: preferredLanguageRef.current,
        testVersion: testVersionRef.current,
        includeEnglishSimulation: includeEnglishSimulationRef.current,
        examAction: nextExamActionRef.current,
        // The Standard greeting follows the device clock, not the account
        // timezone, so a traveller sees the hour in front of them.
        localHour: new Date().getHours(),
      };
      try {
        return await apiClient!.postSessionStart(newSessionId, sessionOptions);
      } catch (firstError) {
        logger.warn('postSessionStart failed once; retrying shortly.', { error: String(firstError), traceId });
        await new Promise((resolve) => setTimeout(resolve, 800));
        return await apiClient!.postSessionStart(newSessionId, sessionOptions);
      }
    };

    try {
      const res = await attemptSessionStart();
      if (sessionStartGeneration !== sessionStartGenerationRef.current
        || (activateVoice && !voiceSessionRef.current)) return false;

      updateCurrentItemId(res.nextItemId);
      modeGoalPendingRef.current = res.modeGoalPending === true;
      setModeReadyPending(res.modeReadyPending === true);
      if (simulationModeRef.current !== 'standard') {
        if (res.modeGoalPending) {
          updateFocusOnboarding({ mode: simulationModeRef.current, submitting: false, error: null });
        } else {
          updateFocusOnboarding(null);
        }
      }
      examRunIdRef.current = res.examRunId;
      nextExamActionRef.current = undefined;
      awaitingConfirmationRef.current = res.needsConfirmation ? res.nextItemId : null;
      if (newSessionId) {
        void ChatPersistenceService.saveDailySessionState(newSessionId, {
          current_item_id: res.nextItemId,
          current_mode: simulationModeRef.current,
          test_version: testVersionRef.current,
          include_english_simulation: includeEnglishSimulationRef.current,
        });
      }

      if (!activateVoice) {
        if (!res.responseText.trim()) {
          throw new Error('Standard Interview session start returned no opening response.');
        }
        // Text mode never owns the microphone. If the user explicitly started
        // voice during this request, leave that choice alone.
        openingResponseRef.current = false;
        const displaySegments = res.assistantSegments.length > 0
          ? res.assistantSegments
          : [res.responseText];
        // Standard and Practice/Study both wait for an explicit Ready. The
        // first question is requested only after the learner confirms.
        const readyGate = (res.examIntro !== null && res.nextItemId === null)
          || res.modeReadyPending === true;
        const readyActions = readyGate
          ? buildReadyActions(t)
          : undefined;
        if (userId && newSessionId) {
          void (async () => {
            for (const [index, segment] of displaySegments.entries()) {
              const actions = readyActions && index === displaySegments.length - 1 ? readyActions : undefined;
              await ChatPersistenceService.persistMessage(newSessionId, userId, 'assistant', segment, actions, startedSpeaker);
            }
          })();
        }
        presentTextModeSegments(
          secureAssistantMessageId,
          displaySegments,
          readyActions,
          startedSpeaker,
        );
        if (simulationModeRef.current === 'standard' && res.nextItemId && res.examRunId) {
          startStandardInterviewTimer(res.examRunId);
        }
        return true;
      }

      // Nothing to show or speak: keep the active voice session listening.
      if (!res.responseText && res.audioData.byteLength === 0) {
        logger.info('[AUDIO-DIAG] Session start returned no greeting audio; skipping greeting playback.', {
          traceId,
          audioByteLength: res.audioData.byteLength,
          responseTextLength: res.responseText?.length ?? 0,
          ...describeAudioEnvironment(),
        });
        if (activateVoice) await startListeningWithMicGate();
        return true;
      }

      if ((res.examIntro !== null && res.nextItemId === null) || res.modeReadyPending === true) {
        // Standard and Practice/Study rules are text-first. Keep the microphone
        // closed until the learner chooses Ready, then ask for the first question.
        const displaySegments = res.assistantSegments.length > 0
          ? res.assistantSegments
          : [res.responseText];
        const readyActions = buildReadyActions(t);
        if (userId && newSessionId) {
          void (async () => {
            for (const [index, segment] of displaySegments.entries()) {
              await ChatPersistenceService.persistMessage(
                newSessionId, userId, 'assistant', segment,
                index === displaySegments.length - 1 ? readyActions : undefined,
                startedSpeaker,
              );
            }
          })();
        }
        displaySegments.forEach((content, index) => {
          dispatch({
            type: 'ADD_STANDALONE_ASSISTANT_MESSAGE',
            payload: {
              assistantMessageId: index === 0
                ? secureAssistantMessageId
                : `asst-msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              content,
              speaker: startedSpeaker,
              ...(index === displaySegments.length - 1
                ? { actions: readyActions }
                : {}),
            },
          });
        });
        openingResponseRef.current = false;
        finishAssistantTurn();
        dispatch({ type: 'SET_STATUS', payload: 'idle' });
        return true;
      }

      if (userId && newSessionId) {
        void ChatPersistenceService.persistMessage(newSessionId, userId, 'assistant', res.responseText, undefined, startedSpeaker);
      }

      // Voice mode prefers Polly, but a text-only opening must still appear in
      // the chat area instead of being dropped because audio is unavailable.
      if (res.audioData.byteLength === 0) {
        logger.info('[AUDIO-DIAG] Session start returned text without greeting audio; showing it as text.', {
          traceId,
          responseTextLength: res.responseText.length,
          ...describeAudioEnvironment(),
        });
        dispatch({
          type: 'ADD_ASSISTANT_MESSAGE',
          payload: { assistantMessageId: secureAssistantMessageId, content: res.responseText, speaker: startedSpeaker },
        });
        openingResponseRef.current = false;
        finishAssistantTurn();
        if (activateVoice) await startListeningWithMicGate();
        return true;
      }

      // Keep capture active during playback for barge-in. The assistant bubble
      // is created with its first word only after the response is ready.
      const audioBlob = new Blob([res.audioData], { type: 'audio/mpeg' });
      const audioBlobUrl = URL.createObjectURL(audioBlob);
      const audioPlaybackNode = acquirePollyPlaybackElement(audioBlobUrl);
      const playbackGeneration = ++audioPlaybackGenerationRef.current;
      describePollyPlayback('Greeting', traceId, audioPlaybackNode, res.audioData.byteLength, res.responseText.length);
      audioPlaybackNode.onerror = () => {
        if (playbackGeneration !== audioPlaybackGenerationRef.current) return;
        completeBlockedAudioTurnAsText(traceId, new Error(`media decode failure (code ${audioPlaybackNode.error?.code ?? 'unknown'})`));
      };
      audioPlaybackRef.current = audioPlaybackNode;
      audioPlaybackUrlRef.current = audioBlobUrl;
      recentPollyTextsRef.current = pushRecentSpokenText(recentPollyTextsRef.current, res.responseText);
      dispatch({ type: 'SET_STATUS', payload: 'speaking' });
      activeAssistantMessageIdRef.current = secureAssistantMessageId;
      // The opening has been delivered; the next user turn is an answer, not
      // another opening/greeting.
      openingResponseRef.current = false;
      startAssistantReveal(secureAssistantMessageId, [res.responseText], audioPlaybackNode, startedSpeaker);
      if (simulationModeRef.current === 'standard' && res.nextItemId && res.examRunId) {
        startStandardInterviewTimer(res.examRunId);
      }

      isPollyPlayingRef.current = true;
      isAssistantAudioActiveRef.current = true;
      // Pause VAD during AI audio playback to prevent VAD from detecting its own
      // output as user speech. This prevents the crash cycle of repeated VAD
      // detections, correlation ID mismatches, and worker OOM on mobile.
      pauseVAD();
      void startRecording();
      if (pollyMuteGateTimerRef.current !== null) {
        window.clearTimeout(pollyMuteGateTimerRef.current);
        pollyMuteGateTimerRef.current = null;
      }

      logger.info('[AUDIO-DIAG] Greeting: calling audio.play().', { traceId, ...describeAudioEnvironment() });
      audioPlaybackNode.play().then(() => {
        logger.info('[AUDIO-DIAG] Greeting: audio.play() RESOLVED — audible playback started.', {
          traceId,
          ...describeAudioEnvironment(),
        });
      }).catch((error: unknown) => {
        logger.warn('[AUDIO-DIAG] Greeting: audio.play() REJECTED.', {
          traceId,
          errorName: error instanceof Error ? error.name : 'Unknown',
          errorMessage: error instanceof Error ? error.message : String(error),
          ...describeAudioEnvironment(),
        });
        if (playbackGeneration !== audioPlaybackGenerationRef.current) return;
        // Mobile autoplay policy block (iOS) — park the turn; it replays
        // inside the user's next gesture, or degrades to text on timeout.
        if (error instanceof Error && error.name === 'NotAllowedError') {
          parkTurnForGestureRetry({ scope: 'Greeting', traceId, node: audioPlaybackNode, blobUrl: audioBlobUrl, playbackGeneration, blockedError: error });
          return;
        }
        logger.error('Greeting audio playback initialization failure:', undefined, {
          errorMessage: error instanceof Error ? error.message : String(error),
          traceId,
        });
        // Playback failed after the response was already paid for: degrade to
        // the complete text answer (never a truncated or missing bubble) and
        // hand the turn back to the still-active voice session.
        completeBlockedAudioTurnAsText(traceId, error);
        if (voiceSessionRef.current) {
          resumeVAD();
          void startRecording();
        }
      });

      audioPlaybackNode.onended = () => {
        if (playbackGeneration !== audioPlaybackGenerationRef.current) return;
        isAssistantAudioActiveRef.current = false;
        stopAssistantReveal(true);
        finishAssistantTurn();
        clearAudioPlayback();
        pollyMuteGateTimerRef.current = window.setTimeout(() => {
          isPollyPlayingRef.current = false;
          pollyMuteGateTimerRef.current = null;
          // Re-enable VAD listening so user can speak after AI response ends
          resumeVAD();
        }, 300);
      };
      return true;
    } catch (error: unknown) {
      if (sessionStartGeneration !== sessionStartGenerationRef.current
        || (activateVoice && !voiceSessionRef.current)) return false;
      logger.error('Silent session question setup failed after retry; continuing to listen without a startup response.', undefined, {
        error: error instanceof Error ? error.message : String(error),
        traceId,
      });
      if (!activateVoice) {
        dispatch({ type: 'SET_STATUS', payload: 'error' });
        return false;
      }
      await startListeningWithMicGate();
      return false;
    }
  }, [userId, conversationState.sessionId, conversationState.isSessionActive, dispatch, startRecording, startListeningWithMicGate, apiClient, clearAudioPlayback, stopRecording, startAssistantReveal, stopAssistantReveal, finishAssistantTurn, completeBlockedAudioTurnAsText, describePollyPlayback, parkTurnForGestureRetry, pauseVAD, resumeVAD, updateCurrentItemId, updateFocusOnboarding, presentTextModeSegments, startStandardInterviewTimer, t, setModeReadyPending]);

  const terminateSession = useCallback(async () => {
    pauseStandardInterviewTimer();
    sessionStartGenerationRef.current += 1;
    if (silenceNudgeTimerRef.current !== null) {
      window.clearTimeout(silenceNudgeTimerRef.current);
      silenceNudgeTimerRef.current = null;
    }
    silenceNudgeControllerRef.current?.abort();
    silenceNudgeControllerRef.current = null;
    activeTurnControllerRef.current?.abort();
    activeTurnControllerRef.current = null;
    cancelTextModeSegments();
    if (activeAssistantMessageIdRef.current) {
      dispatch({
        type: 'REMOVE_PENDING_ASSISTANT_MESSAGE',
        payload: { assistantMessageId: activeAssistantMessageIdRef.current },
      });
      activeAssistantMessageIdRef.current = null;
    }
    clearAudioPlayback();
    stopRecording();
    const activeSessionId = sessionIdRef.current || conversationState.sessionId;
    dispatch({ type: 'END_SESSION' });
    pendingTranscriptClearRef.current = false;
    sessionIdRef.current = null;
    updateCurrentItemId(null);
    openingResponseRef.current = false;
    voiceSessionRef.current = false;
    setIsVoiceSessionActive(false);
    awaitingConfirmationRef.current = null;
    dispatch({ type: 'SET_SESSION_ID', payload: null });
    analytics.track('session_ended', { duration_seconds: conversationState.sessionTime, mode: 'voice' });

    if (activeSessionId) {
      try {
        await ChatPersistenceService.closeSession(activeSessionId);
      } catch (error: unknown) {
        logger.error('Closing the interview session failed.', undefined, {
          sessionId: activeSessionId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      // F-12: ending a conversation is not an activity end. The report comes
      // from the activity path (`activity_ended`) or from `viewed`, so no
      // legacy `completeSession` call is written here.
    }
  }, [conversationState.sessionId, conversationState.sessionTime, dispatch, stopRecording, clearAudioPlayback, cancelTextModeSegments, updateCurrentItemId, pauseStandardInterviewTimer]);

  /**
   * Microphone control: activate voice capture only. It deliberately does not
   * call postSessionStart, resume/abandon a mock exam, grade anything, or move
   * the current question. The first spoken utterance is still a normal turn.
   */
  const startVoiceMode = useCallback(async (): Promise<boolean> => {
    // PR-2: voice capture is another input path and obeys the same gate.
    if (!activityGateRef.current.isActive) return false;
    unlockAudioPlayback();
    historyChangedBeforeHydrationRef.current = true;
    if (!voiceSessionRef.current) {
      voiceSessionRef.current = true;
      setIsVoiceSessionActive(true);
      processedTranscriptRef.current = '';
      pendingTranscriptClearRef.current = false;
      if (!conversationState.isSessionActive) dispatch({ type: 'START_SESSION' });
      openingResponseRef.current = !currentItemIdRef.current;
    }
    const started = await startListeningWithMicGate();
    if (!started && voiceSessionRef.current) {
      // A denied or failed microphone must not leave the learner parked in
      // voice mode with the text composer disabled.
      voiceSessionRef.current = false;
      setIsVoiceSessionActive(false);
      dispatch({ type: 'END_SESSION' });
    }
    return started;
  }, [conversationState.isSessionActive, dispatch, startListeningWithMicGate]);

  /**
   * Microphone control: deactivate voice capture only. The conversation, the
   * active mock exam, its current question, and all scoring state stay intact.
   * If Polly is speaking, its voice is silenced immediately; the in-flight
   * answer keeps revealing word by word and then settles the turn as idle.
   */
  const stopVoiceMode = useCallback(() => {
    if (silenceNudgeTimerRef.current !== null) {
      window.clearTimeout(silenceNudgeTimerRef.current);
      silenceNudgeTimerRef.current = null;
    }
    silenceNudgeControllerRef.current?.abort();
    silenceNudgeControllerRef.current = null;

    const hadParkedRetry = pendingAudioRetryRef.current !== null;
    const hadPollyPlayback = isPollyPlayingRef.current
      || isAssistantAudioActiveRef.current
      || audioPlaybackRef.current !== null
      || Boolean(assistantRevealRef.current?.audioNode);

    stopRecording();
    voiceSessionRef.current = false;
    setIsVoiceSessionActive(false);

    if (hadPollyPlayback || hadParkedRetry) {
      // Muting the mic must mute Polly right away, but the current answer is
      // not truncated: its remaining words continue as a paced typewriter.
      releaseAudioPlayback('voice mode deactivated');
    }
    if (assistantRevealRef.current) {
      continueRevealWithoutAudio();
    } else if (hadPollyPlayback || hadParkedRetry) {
      // A parked retry is flushed to full text when released; settle the turn.
      finishAssistantTurn();
    }

    const hasConversation = latestConversationHistoryRef.current.length > 0
      || currentItemIdRef.current !== null
      || examRunIdRef.current !== null
      || completedExamIdRef.current !== null
      || Boolean(sessionIdRef.current || conversationState.sessionId);
    if (!hasConversation) {
      dispatch({ type: 'END_SESSION' });
    } else if (conversationState.appStatus === 'listening' || conversationState.appStatus === 'connecting') {
      dispatch({ type: 'SET_STATUS', payload: 'idle' });
    }
  }, [conversationState.appStatus, conversationState.sessionId, dispatch, stopRecording, releaseAudioPlayback, continueRevealWithoutAudio, finishAssistantTurn]);

  /**
   * Welcome-card choice: explicitly resume today's unfinished exam or abandon
   * it in favour of a fresh one. This is the only path that changes exam
   * identity; the microphone never does.
   *
   * `origin` governs whether a user-chosen new start is challenged when an
   * unfinished Standard Interview exists:
   *   - 'user' (default, fail-safe): challenged; does not start, signals
   *     the Resume card's inline 'start new' confirmation.
   *   - 'recommended': never challenged (the server already considered the
   *     unfinished interview).
   *   - 'resume': never challenged (the learner explicitly chose resume).
   */
  const startStandardInterview = useCallback(async (
    examAction: MockExamAction,
    options: {
      origin?: 'user' | 'recommended' | 'resume';
      confirmedReplace?: boolean;
      /** A-4: called with the exam row once the start/resume has resolved. */
      onStarted?: (exam: InProgressMockExam | null) => void;
    } = {},
  ): Promise<boolean> => {
    const origin = options.origin ?? 'user';
    if (!apiClient || !userId) return false;

    // A user-chosen new Standard Interview must not silently abandon an
    // unfinished one. Recommended and resume starts are never challenged, and
    // entry points that already showed A-2 confirmation pass confirmedReplace.
    if (origin === 'user' && hasUnfinishedStandardInterview && !options.confirmedReplace) {
      return false;
    }

    pauseStandardInterviewTimer();
    // Capturing the resume/new decision must never change the user's chosen
    // input mode: a text conversation stays text, an active voice session
    // stays voice (and keeps its microphone and Polly playback).
    const preserveVoiceMode = voiceSessionRef.current;
    const previousMode = simulationModeRef.current;
    simulationModeRef.current = 'standard';
    nextExamActionRef.current = examAction;
    completedExamIdRef.current = null;
    setPostExamId(null);
    try {
      const started = await initiateSession(true, preserveVoiceMode);
      if (!started) {
        simulationModeRef.current = previousMode;
        nextExamActionRef.current = undefined;
        return false;
      }
      standardInterviewLookupRequestRef.current = null;
      const exam = await refreshStandardInterviewLookup();
      options.onStarted?.(exam ?? null);
      return true;
    } catch (error) {
      simulationModeRef.current = previousMode;
      nextExamActionRef.current = undefined;
      throw error;
    }
  }, [apiClient, userId, hasUnfinishedStandardInterview, initiateSession, refreshStandardInterviewLookup, pauseStandardInterviewTimer]);

  const chooseWelcomeAction = useCallback(async (examAction: MockExamAction, messageId: string): Promise<boolean> => {
    // The returning message presents Start new as an explicit second choice
    // next to Continue, so its Start new is already confirmed.
    const started = await startStandardInterview(examAction, {
      origin: 'user',
      confirmedReplace: examAction === 'new',
    });
    if (started) dispatch({ type: 'RESOLVE_MESSAGE_ACTIONS', payload: { messageId } });
    return started;
  }, [dispatch, startStandardInterview]);

  useEffect(() => {
    if (conversationState.isSessionActive) {
      intervalRef.current = window.setInterval(() => dispatch({ type: 'TICK_SESSION_TIMER' }), 1000);
    } else if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    return () => {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [conversationState.isSessionActive, dispatch]);

  const isStandardInterviewTimerRunning = standardInterviewElapsedSeconds !== null;
  useEffect(() => {
    if (!isStandardInterviewTimerRunning) return undefined;
    const timerId = window.setInterval(() => {
      const examId = standardInterviewTimerExamIdRef.current;
      const startedAt = standardInterviewTimerStartedAtRef.current;
      if (!examId || startedAt === null) return;
      const elapsedMs = standardInterviewElapsedMsRef.current + Math.max(0, Date.now() - startedAt);
      setStandardInterviewElapsedSeconds(Math.floor(elapsedMs / 1000));
      persistStandardInterviewElapsed(examId, elapsedMs);
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [isStandardInterviewTimerRunning, persistStandardInterviewElapsed]);

  useEffect(() => {
    const resumeTimer = () => {
      const examId = standardInterviewTimerExamIdRef.current;
      if (!document.hidden && examId && examRunIdRef.current && simulationModeRef.current === 'standard') {
        startStandardInterviewTimer(examId);
      }
    };
    const pauseTimer = () => pauseStandardInterviewTimer();
    document.addEventListener('visibilitychange', resumeTimer);
    window.addEventListener('pagehide', pauseTimer);
    window.addEventListener('pageshow', resumeTimer);
    return () => {
      document.removeEventListener('visibilitychange', resumeTimer);
      window.removeEventListener('pagehide', pauseTimer);
      window.removeEventListener('pageshow', resumeTimer);
      pauseStandardInterviewTimer();
    };
  }, [pauseStandardInterviewTimer, startStandardInterviewTimer]);

  const buildOnboardingHandoffMessage = useCallback((
    mode: SimulationMode,
    skipped: boolean,
    actionable: boolean,
  ): { content: string; actions?: MessageAction[] } => {
    const modeLabel = t(`workspace.right.${mode}.label`);
    const content = skipped
      ? t('workspace.welcome.onboarding.skipped', { mode: modeLabel })
      : t('workspace.welcome.onboarding.continuing', { mode: modeLabel });
    if (!actionable) return { content };
    const actions: MessageAction[] = skipped
      ? [{
          kind: 'exam',
          examAction: 'new',
          label: t('workspace.welcome.startMockExam'),
          variant: 'primary',
        }]
      : [{
          kind: 'mode',
          mode,
          label: t('workspace.welcome.onboarding.startMode', { mode: modeLabel }),
          variant: 'primary',
        }];
    return { content, actions };
  }, [t]);

  /**
   * Called by the app once the learner finishes or skips the welcome. A mode
   * choice queues one short continuation that `initiateSession` places before
   * the mode's opening bubble; a skip posts the continuation immediately with
   * an explicit Standard Interview start action. The same marker powers the
   * refresh fallback in the banner effect below.
   */
  const beginOnboardingHandoff = useCallback((mode: SimulationMode, skipped: boolean) => {
    if (!userId) return;
    // Claim the banner owner here. App persists onboarding_status after this
    // call; without this, the first terminal render looks like a user change
    // and clears the queued continuation before the session starts.
    recommendationOwnerUserIdRef.current = userId;
    onboardingHandoffPendingRef.current = true;
    setIsOnboardingHandoffPending(true);
    const localDate = localSessionDateRef.current
      || ChatPersistenceService.getSessionDate(accountTimezoneRef.current);
    writeOnboardingHandoff(userId, { mode, skipped, date: localDate });
    onboardingContinuationShownRef.current = true;

    // Standard's own intro bubble is the first message, so the generic
    // handoff would duplicate it. The marker stays for the refresh recovery
    // path until initiateSession consumes it.
    if (mode === 'standard' && !skipped) return;

    const message = buildOnboardingHandoffMessage(mode, skipped, skipped);
    if (skipped) {
      historyChangedBeforeHydrationRef.current = true;
      dispatch({
        type: 'ADD_ASSISTANT_MESSAGE',
        payload: {
          assistantMessageId: `onboarding-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          content: message.content,
          ...(message.actions?.length ? { actions: message.actions } : {}),
          speaker: 'system',
        },
      });
      return;
    }
    pendingOnboardingContinuationRef.current = message;
  }, [userId, buildOnboardingHandoffMessage, dispatch]);

  /** F-17: events are server-validated and non-fatal to the learner. */
  const recordRecommendationEvent = useCallback(async (
    action: RecommendationMessageAction,
    event: 'shown' | 'accepted' | 'dismissed' | 'overridden' | 'completed',
    surface: 'next_step_card' | 'right_panel' | 'welcome_banner' | 'exam_review' = 'next_step_card',
  ): Promise<void> => {
    if (!apiClient || !action.snapshotId) return;
    try {
      await apiClient.postRecommendationEvent({
        snapshotId: action.snapshotId,
        actionId: action.actionId,
        event,
        surface,
      });
    } catch (error) {
      logger.warn('Recommendation event could not be recorded.', { event, error: String(error) });
    }
  }, [apiClient]);

  /** F-17 PR-Ib: one gate and one narrow panel view for every plan response. */
  const applyRecommendationResponse = useCallback((response: RecommendationPlanResponse | null): void => {
    setRecommendationEngineMode(response?.engineMode ?? 'off');
    setRecommendationPanel(buildRecommendationPanel(response, key => t(key)));
    suggestedFocusRef.current = suggestedFocusFromPlan(
      response,
      testVersionRef.current as FocusTestVersion,
    );
  }, [t]);

  const refreshRecommendationPlan = useCallback(async (): Promise<void> => {
    if (!apiClient || !userId) return;
    try {
      const response = await apiClient.postRecommendationPlan({
        trigger: 'profile_change',
        testVersion: testVersionRef.current,
      });
      if (recommendationOwnerUserIdRef.current !== userId) return;
      applyRecommendationResponse(response);
    } catch (error) {
      logger.warn('Recommendation plan refresh failed (non-fatal).', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }, [apiClient, userId, applyRecommendationResponse]);

  useEffect(() => {
    if (recommendationOwnerUserIdRef.current === userId) return;
    recommendationOwnerUserIdRef.current = userId ?? null;
    hasFetchedDailyPlanRef.current = false;
    onboardingContinuationShownRef.current = false;
    pendingOnboardingContinuationRef.current = null;
    onboardingHandoffPendingRef.current = false;
    setIsOnboardingHandoffPending(false);
    setDailyPlanResponse(null);
    setIsRecommendationLoading(false);
    setRecommendationEngineMode('off');
    setRecommendationPanel(null);
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const localDate = localSessionDateRef.current
      || ChatPersistenceService.getSessionDate(accountTimezoneRef.current);
    const handoff = readOnboardingHandoff(userId, localDate);
    const pending = Boolean(handoff);
    onboardingHandoffPendingRef.current = pending;
    setIsOnboardingHandoffPending(pending);
    if (
      !handoff
      || welcomeBannerSuppressed
      || onboardingStatus === 'not_started'
      || onboardingStatus === 'in_progress'
      || onboardingContinuationShownRef.current
    ) {
      return;
    }

    onboardingContinuationShownRef.current = true;
    const message = buildOnboardingHandoffMessage(handoff.mode, handoff.skipped, true);
    historyChangedBeforeHydrationRef.current = true;
    dispatch({
      type: 'ADD_ASSISTANT_MESSAGE',
      payload: {
        assistantMessageId: `onboarding-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        content: message.content,
        ...(message.actions?.length ? { actions: message.actions } : {}),
        speaker: 'system',
      },
    });
    clearOnboardingHandoff(userId);
    onboardingHandoffPendingRef.current = false;
    setIsOnboardingHandoffPending(false);
  }, [
    userId,
    accountTimezone,
    onboardingStatus,
    welcomeBannerSuppressed,
    buildOnboardingHandoffMessage,
    dispatch,
  ]);

  useEffect(() => {
    if (!apiClient || !userId || hasFetchedDailyPlanRef.current) return;
    hasFetchedDailyPlanRef.current = true;
    const requestUserId = userId;
    setIsRecommendationLoading(true);
    void apiClient.postRecommendationPlan({
      trigger: 'daily_first_open',
      testVersion: testVersionRef.current,
    }).then(response => {
      if (recommendationOwnerUserIdRef.current !== requestUserId) return;
      setDailyPlanResponse(response);
      applyRecommendationResponse(response);
      setIsRecommendationLoading(false);
    }).catch((error: unknown) => {
      if (recommendationOwnerUserIdRef.current !== requestUserId) return;
      logger.warn('Recommendation plan fetch failed (non-fatal).', {
        error: error instanceof Error ? error.message : String(error),
      });
      setDailyPlanResponse(null);
      applyRecommendationResponse(null);
      setIsRecommendationLoading(false);
    });
  }, [apiClient, userId, applyRecommendationResponse]);

  const stopRecordingRef = useRef(stopRecording);
  useEffect(() => {
    stopRecordingRef.current = stopRecording;
  }, [stopRecording]);

  useEffect(() => {
    return () => {
      if (silenceNudgeTimerRef.current !== null) window.clearTimeout(silenceNudgeTimerRef.current);
      silenceNudgeControllerRef.current?.abort();
      cancelTextModeSegments();
      clearAudioPlayback();
      stopRecordingRef.current();
    };
  }, [cancelTextModeSegments, clearAudioPlayback]);

  const wipeConversationHistory = useCallback(async () => {
    pauseStandardInterviewTimer();
    sessionStartGenerationRef.current += 1;
    completedExamIdRef.current = null;
    setPostExamId(null);
    examRunIdRef.current = null;
    assistantRequestGenerationRef.current += 1;
    assistantRequestPendingRef.current = false;
    assistantReplyPendingRef.current = false;
    cancelTextModeSegments();
    historyChangedBeforeHydrationRef.current = true;
    historyClearedBeforeHydrationRef.current = true;
    const activeSessionId = sessionIdRef.current || conversationState.sessionId;
    if (conversationState.isSessionActive) {
      clearAudioPlayback();
      stopRecording();
      dispatch({ type: 'END_SESSION' });
    }
    if (activeSessionId && !conversationState.isSessionActive) {
      analytics.track('session_ended', { mode: 'text' });
    }

    pendingTranscriptClearRef.current = false;
    sessionIdRef.current = null;
    updateCurrentItemId(null);
    openingResponseRef.current = false;
    voiceSessionRef.current = false;
    setIsVoiceSessionActive(false);
    awaitingConfirmationRef.current = null;
    dispatch({ type: 'SET_SESSION_ID', payload: null });
    dispatch({ type: 'CLEAR_CONVERSATION' });
    analytics.track('conversation_cleared');
    if (activeSessionId) {
      try {
        await ChatPersistenceService.closeSession(activeSessionId);
      } catch (error: unknown) {
        logger.error('Closing the interview session after clearing failed.', undefined, {
          sessionId: activeSessionId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      // F-12: clearing is not an activity end and writes no report. Answers
      // given before the clear are still covered by `activity_ended`, or by
      // `viewed`, which regenerates when newer answers exist.
    }
  }, [conversationState.isSessionActive, conversationState.sessionId, clearAudioPlayback, cancelTextModeSegments, stopRecording, dispatch, updateCurrentItemId, pauseStandardInterviewTimer]);

  // PR-2 §2.2: when the activity ends, bump the request generation so every
  // in-flight response is dropped, abort the active turn, stop voice and clear
  // queued text bubbles. A reply that started before the end never lands.
  const previousGateActiveRef = useRef<boolean | null>(null);
  useEffect(() => {
    const wasActive = previousGateActiveRef.current;
    const isActive = activityGate?.isActive ?? true;
    previousGateActiveRef.current = isActive;
    if (wasActive === null || !wasActive || isActive) return;
    assistantRequestGenerationRef.current += 1;
    assistantRequestPendingRef.current = false;
    assistantReplyPendingRef.current = false;
    activeTurnControllerRef.current?.abort();
    activeTurnControllerRef.current = null;
    if (completedExamIdRef.current) {
      flushTextModeSegments();
    } else {
      cancelTextModeSegments();
      finishAssistantTurn();
    }
    clearAudioPlayback();
    stopRecording();
  }, [activityGate?.isActive, cancelTextModeSegments, clearAudioPlayback, finishAssistantTurn, flushTextModeSegments, stopRecording]);

  const exportTranscriptFile = useCallback(() => {
    const exportedAt = new Date();
    const transcriptText = buildTranscriptText(
      conversationState.conversationHistory.map((msg: Message) => ({
        id: msg.id,
        role: msg.role,
        content: msg.content,
        created_at: msg.timestamp,
        ...(msg.speaker ? { speaker: msg.speaker } : {}),
        ...(msg.actions?.length ? { actions: msg.actions } : {}),
        ...(msg.presentation ? { presentation: msg.presentation } : {}),
      })),
      { locale: i18n.language, hasMoreHistory: conversationState.hasMoreHistory },
    );

    const textBlob = new Blob([transcriptText], { type: 'text/plain;charset=utf-8' });
    const downloadBlobUrl = URL.createObjectURL(textBlob);
    const hiddenAnchorElement = document.createElement('a');
    hiddenAnchorElement.href = downloadBlobUrl;
    hiddenAnchorElement.download = `immigo_transcript_${exportedAt.toISOString().replace(/[:.]/g, '-')}.txt`;
    hiddenAnchorElement.style.display = 'none';
    document.body.appendChild(hiddenAnchorElement);
    hiddenAnchorElement.click();
    hiddenAnchorElement.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadBlobUrl), 0);
    analytics.track('transcript_downloaded');
  }, [conversationState.conversationHistory, conversationState.hasMoreHistory, i18n.language]);

  /**
   * Presents the focus confirmation and, when required, the Ready gate. The
   * first question is only requested after the learner chooses Ready.
   */
  const presentModeGoalResponse = useCallback((
    response: Awaited<ReturnType<ApiClient['postTranscript']>>,
    activeMode: SimulationMode,
    activeSessionId: string,
  ) => {
    modeGoalPendingRef.current = response.modeGoalPending;
    setModeReadyPending(response.modeReadyPending);
    updateCurrentItemId(response.nextItemId);
    updateFocusOnboarding(null);
    if (modeIntroMessageIdRef.current) {
      dispatch({
        type: 'RESOLVE_MESSAGE_ACTIONS',
        payload: { messageId: modeIntroMessageIdRef.current },
      });
    }
    void ChatPersistenceService.saveDailySessionState(activeSessionId, {
      current_item_id: response.nextItemId,
      current_mode: activeMode,
      test_version: testVersionRef.current,
      include_english_simulation: includeEnglishSimulationRef.current,
    });

    const segments = response.assistantSegments.length > 0
      ? response.assistantSegments
      : [response.responseText];
    const focusSpeaker = speakerForMode(activeMode);
    const readyActions = response.modeReadyPending
      ? buildReadyActions(t)
      : undefined;
    segments.forEach((content, index) => {
      const isLast = index === segments.length - 1;
      dispatch({ type: 'ADD_STANDALONE_ASSISTANT_MESSAGE', payload: {
        assistantMessageId: `focus-onboarding-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        content,
        speaker: focusSpeaker,
        ...(isLast && readyActions ? { actions: readyActions } : {}),
      } });
      if (content.trim()) {
        void ChatPersistenceService.persistMessage(
          activeSessionId, userId ?? '', 'assistant', content,
          isLast ? readyActions : undefined, focusSpeaker,
        );
      }
    });
    if (voiceSessionRef.current && response.audioData.byteLength > 0) {
      const url = URL.createObjectURL(new Blob([response.audioData], { type: 'audio/mpeg' }));
      const player = acquirePollyPlaybackElement(url);
      player.onended = () => URL.revokeObjectURL(url);
      void player.play().catch(() => URL.revokeObjectURL(url));
    }
  }, [dispatch, t, updateCurrentItemId, updateFocusOnboarding, userId, setModeReadyPending]);

  const playTransitionAudio = useCallback((
    messageId: string,
    segments: readonly string[],
    audioData: ArrayBuffer,
    actions?: readonly MessageAction[],
    speaker?: MessageSpeaker,
  ) => {
    const traceId = `trace-id-${performance.now()}-${Math.random().toString(36).substr(2, 5)}`;
    const audioBlob = new Blob([audioData], { type: 'audio/mpeg' });
    const audioBlobUrl = URL.createObjectURL(audioBlob);
    const audioPlaybackNode = acquirePollyPlaybackElement(audioBlobUrl);
    const playbackGeneration = ++audioPlaybackGenerationRef.current;
    describePollyPlayback('Mode transition', traceId, audioPlaybackNode, audioData.byteLength, segments.join(' ').length);

    audioPlaybackNode.onerror = () => {
      if (playbackGeneration !== audioPlaybackGenerationRef.current) return;
      completeBlockedAudioTurnAsText(traceId, new Error(`media decode failure (code ${audioPlaybackNode.error?.code ?? 'unknown'})`));
      if (actions?.length) {
        dispatch({
          type: 'UPDATE_ASSISTANT_MESSAGE',
          payload: { messageId, content: segments[0] ?? '', actions },
        });
      }
      if (voiceSessionRef.current) void startListeningWithMicGate();
    };

    audioPlaybackRef.current = audioPlaybackNode;
    audioPlaybackUrlRef.current = audioBlobUrl;
    recentPollyTextsRef.current = pushRecentSpokenText(recentPollyTextsRef.current, segments.join(' '));
    assistantReplyPendingRef.current = true;
    dispatch({ type: 'SET_STATUS', payload: 'speaking' });
    startAssistantReveal(messageId, segments, audioPlaybackNode, speaker);
    isPollyPlayingRef.current = true;
    isAssistantAudioActiveRef.current = true;
    pauseVAD();

    audioPlaybackNode.onended = () => {
      if (playbackGeneration !== audioPlaybackGenerationRef.current) return;
      isAssistantAudioActiveRef.current = false;
      stopAssistantReveal(true);
      if (actions?.length) {
        dispatch({
          type: 'UPDATE_ASSISTANT_MESSAGE',
          payload: { messageId, content: segments[0] ?? '', actions },
        });
      }
      finishAssistantTurn();
      clearAudioPlayback();
      pollyMuteGateTimerRef.current = window.setTimeout(() => {
        isPollyPlayingRef.current = false;
        pollyMuteGateTimerRef.current = null;
      }, 300);
      if (voiceSessionRef.current) {
        void startListeningWithMicGate();
      }
    };

    audioPlaybackNode.play().catch(error => {
      if (playbackGeneration !== audioPlaybackGenerationRef.current) return;
      if (error instanceof Error && error.name === 'NotAllowedError') {
        parkTurnForGestureRetry({
          scope: 'Mode transition',
          traceId,
          node: audioPlaybackNode,
          blobUrl: audioBlobUrl,
          playbackGeneration,
          blockedError: error,
        });
        return;
      }
      completeBlockedAudioTurnAsText(traceId, error);
      if (actions?.length) {
        dispatch({
          type: 'UPDATE_ASSISTANT_MESSAGE',
          payload: { messageId, content: segments[0] ?? '', actions },
        });
      }
      if (voiceSessionRef.current) void startListeningWithMicGate();
    });
  }, [
    completeBlockedAudioTurnAsText,
    describePollyPlayback,
    dispatch,
    finishAssistantTurn,
    parkTurnForGestureRetry,
    pauseVAD,
    startAssistantReveal,
    startListeningWithMicGate,
    stopAssistantReveal,
    clearAudioPlayback,
  ]);

  const changeMode = useCallback(async (mode: SimulationMode) => {
    const activeSessionId = sessionIdRef.current;
    if (!apiClient || !userId || !activeSessionId) return false;
    if (simulationModeRef.current === 'standard') {
      pauseStandardInterviewTimer();
    }
    const generation = ++modeTransitionGenerationRef.current;
    simulationModeRef.current = mode;
    completedExamIdRef.current = null;
    setPostExamId(null);
    modeGoalPendingRef.current = mode !== 'standard';
    modeIntroMessageIdRef.current = null;
    updateFocusOnboarding(null);

    const wasVoiceActive = voiceSessionRef.current;
    if (wasVoiceActive) {
      stopRecording();
      clearAudioPlayback();
    }
    dispatch({ type: 'CLEAR_TRANSITION_ERROR' });
    dispatch({ type: 'SET_STATUS', payload: 'preparing' });

    void ChatPersistenceService.saveDailySessionState(activeSessionId, {
      current_item_id: currentItemIdRef.current,
      current_mode: mode,
      test_version: testVersionRef.current,
      include_english_simulation: includeEnglishSimulationRef.current,
    });

    try {
      const response = await apiClient.postModeTransition(activeSessionId, currentItemIdRef.current, {
        voiceId: wasVoiceActive ? voiceIdRef.current ?? undefined : undefined,
        simulationMode: mode,
        preferredLanguage: preferredLanguageRef.current,
        testVersion: testVersionRef.current,
        includeEnglishSimulation: includeEnglishSimulationRef.current,
      });

      if (modeTransitionGenerationRef.current !== generation || simulationModeRef.current !== mode) {
        return true;
      }

      modeGoalPendingRef.current = response.modeGoalPending;
      setModeReadyPending(response.modeReadyPending);
      if (response.modeGoalPending && mode !== 'standard') {
        updateFocusOnboarding({ mode, submitting: false, error: null });
      } else {
        updateFocusOnboarding(null);
      }
      updateCurrentItemId(
        response.modeGoalPending || response.modeReadyPending
          ? null
          : response.nextItemId ?? currentItemIdRef.current,
      );

      const segments = Array.isArray(response.assistantSegments) && response.assistantSegments.length
        ? response.assistantSegments
        : [response.responseText];

      const introMessageId = `mode-goal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      modeIntroMessageIdRef.current = introMessageId;

      // F8: the card is the only action surface — no intro Continue/Edit
      // focus actions. Practice/Study onboarding actions live on the
      // post-report card instead, not on the intro bubble.
      const readyActions = response.modeReadyPending
        ? buildReadyActions(t)
        : undefined;

      const modeSpeaker = speakerForMode(mode);
      segments.forEach((content, index) => {
        if (content.trim()) {
          const isLast = index === segments.length - 1;
          void ChatPersistenceService.persistMessage(
            activeSessionId, userId, 'assistant', content,
            isLast ? readyActions : undefined, modeSpeaker,
          );
        }
      });

      const shouldRevealNow = isChatVisibleRef.current;
      if (wasVoiceActive && response.audioData.byteLength > 0) {
        playTransitionAudio(introMessageId, segments, response.audioData, readyActions, modeSpeaker);
      } else if (shouldRevealNow) {
        presentModeTransitionSegments(introMessageId, segments, modeSpeaker, readyActions);
      } else {
        pendingTransitionRef.current = {
          introMessageId,
          segments,
          speaker: modeSpeaker,
          actions: readyActions,
        };
        dispatch({ type: 'SET_STATUS', payload: wasVoiceActive ? 'listening' : 'idle' });
        if (wasVoiceActive) void startListeningWithMicGate();
      }

      return true;
    } catch (error) {
      if (modeTransitionGenerationRef.current !== generation || simulationModeRef.current !== mode) {
        return true;
      }
      logger.warn('Could not start the mode goal conversation.', { error: String(error) });
      dispatch({ type: 'SET_STATUS', payload: wasVoiceActive ? 'listening' : 'idle' });
      dispatch({ type: 'SET_TRANSITION_ERROR', payload: t('workspace.center.status.preparingFailed') });
      if (wasVoiceActive) void startListeningWithMicGate();
      return false;
    }
  }, [
    apiClient,
    clearAudioPlayback,
    dispatch,
    pauseStandardInterviewTimer,
    playTransitionAudio,
    presentModeTransitionSegments,
    startListeningWithMicGate,
    stopRecording,
    setModeReadyPending,
    t,
    updateCurrentItemId,
    updateFocusOnboarding,
    userId,
  ]);

  /** F8 removed: the card is the only action surface; no intro Edit action. */
  const openFocusEditor = useCallback(() => {
    // Intentionally no-op: intro Continue/Edit focus actions removed in F8.
  }, []);

  /** F8 removed: continue-with-focus now starts from the post-report card. */
  const confirmModeFocus = useCallback(async (): Promise<boolean> => {
    // Intentionally no-op: focus confirmation lives on the post-report card in F8.
    return false;
  }, []);

  const submitFocusOnboarding = useCallback(async (selection: FocusAreaSelection): Promise<boolean> => {
    const activeMode = focusOnboardingRef.current?.mode;
    const activeSessionId = sessionIdRef.current || conversationState.sessionId;
    if (!apiClient || !userId || !activeMode || !activeSessionId) return false;
    if (focusOnboardingRef.current?.submitting) return false;

    const focusGoal = serializeLearningGoal(
      selection.selectedIds,
      '',
      testVersionRef.current as FocusTestVersion,
      selection.allFocusAreas,
    );
    updateFocusOnboarding({ mode: activeMode, submitting: true, error: null });
    const traceId = `trace-id-${performance.now()}-${Math.random().toString(36).substr(2, 5)}`;
    try {
      const response = await apiClient.postTranscript(
        focusGoal,
        [],
        activeSessionId,
        currentItemIdRef.current,
        {
          headers: { 'x-correlation-trace-id': traceId },
          voiceId: voiceIdRef.current ?? undefined,
          simulationMode: activeMode,
          preferredLanguage: preferredLanguageRef.current,
          testVersion: testVersionRef.current,
          includeEnglishSimulation: includeEnglishSimulationRef.current,
          modeGoalResponse: true,
          focusAreaIds: selection.allFocusAreas ? [] : selection.selectedIds,
          allFocusAreas: selection.allFocusAreas,
        },
      );

      presentModeGoalResponse(response, activeMode, activeSessionId);
      return true;
    } catch (error) {
      logger.warn('Could not submit the Practice/Study focus selection.', { error: String(error) });
      updateFocusOnboarding({
        mode: activeMode,
        submitting: false,
        error: t('workspace.center.focusOnboarding.error'),
      });
      return false;
    }
  }, [apiClient, userId, conversationState.sessionId, presentModeGoalResponse, updateFocusOnboarding, t]);

  /** The Ready action shared by the Standard intro and the Practice/Study gate. */
  const confirmReady = useCallback(async (label: string): Promise<void> => {
    const inputMethod = voiceSessionRef.current ? 'voice' : 'text';
    await sendTextMessage(label, inputMethod, { modeReady: modeReadyPendingRef.current });
  }, [sendTextMessage]);

  /**
   * Shared mode-start + focus-submit path. Used by the server-plan action
   * handler (`applyRecommendedAction`) to start a session and apply focus.
   */
  const startModeWithFocus = useCallback(async (
    mode: SimulationMode,
    focusIds: string[],
    allFocusAreas: boolean,
  ): Promise<boolean> => {
    if (!apiClient || !userId) return false;
    const previousMode = simulationModeRef.current;
    simulationModeRef.current = mode;
    try {
      const started = await initiateSession(true, false);
      if (!started) {
        simulationModeRef.current = previousMode;
        return false;
      }
      // Practice/Study need a focus applied before the first question. An
      // empty selection is never a deliberate "no focus" choice — onboarding
      // and the handoff action both use it to mean all focus areas.
      if (mode !== 'standard') {
        modeGoalPendingRef.current = true;
        updateFocusOnboarding({ mode, submitting: false, error: null });
        await submitFocusOnboarding({
          selectedIds: focusIds,
          allFocusAreas: allFocusAreas || focusIds.length === 0,
        });
      }
      return true;
    } catch {
      simulationModeRef.current = previousMode;
      return false;
    }
  }, [apiClient, userId, initiateSession, submitFocusOnboarding, updateFocusOnboarding]);

  /**
   * F-17 PR-Ia: the single entry point for a server-owned next-step action.
   * It reuses the legacy mode-start/focus paths and records `accepted` on click.
   * UI-only actions delegate through `onRecommendedUiIntent`.
   */
  const applyRecommendedAction = useCallback(async (
    action: RecommendationMessageAction,
    messageId?: string,
    surface: 'next_step_card' | 'right_panel' | 'welcome_banner' | 'exam_review' = 'next_step_card',
  ): Promise<boolean> => {
    let applied = false;
    switch (action.actionType) {
      case 'start_mode':
      case 'review_due': {
        const { focusIds, allFocusAreas } = focusFromRecommendedAction(action);
        applied = await startModeWithFocus(modeFromRecommendedAction(action), focusIds, allFocusAreas);
        break;
      }
      case 'take_mock_interview':
        applied = await startStandardInterview('new', { origin: 'recommended' });
        break;
      case 'resume_mock_interview': {
        const examId = action.params?.examId;
        applied = await startStandardInterview(typeof examId === 'string' && examId ? 'resume' : 'new', { origin: 'resume' });
        break;
      }
      case 'practice_english': {
        // Affects this session immediately and asks the app to mirror the flag.
        includeEnglishSimulationRef.current = true;
        onRecommendedUiIntentRef.current?.({ kind: 'enable_english' });
        applied = await startStandardInterview('new', { origin: 'recommended' });
        break;
      }
      default: {
        const intent = uiIntentForRecommendedAction(action);
        if (intent) {
          onRecommendedUiIntentRef.current?.(intent);
          applied = true;
        }
      }
    }
    // Record `accepted` only after the start resolves successfully. On failure
    // record nothing; the caller surfaces cards.applyFailed via the false return.
    if (applied) {
      await recordRecommendationEvent(action, 'accepted', surface);
    }
    if (applied && messageId) {
      dispatch({ type: 'RESOLVE_MESSAGE_ACTIONS', payload: { messageId } });
    }
    return applied;
  }, [
    dispatch,
    recordRecommendationEvent,
    startModeWithFocus,
    startStandardInterview,
  ]);

  /** F-17 PR-Ia: close the next-step card and record the dismissed event. */
  const dismissRecommendedAction = useCallback(async (
    messageId: string,
    action: RecommendationMessageAction,
  ): Promise<void> => {
    void recordRecommendationEvent(action, 'dismissed');
    dispatch({ type: 'RESOLVE_MESSAGE_ACTIONS', payload: { messageId } });
  }, [dispatch, recordRecommendationEvent]);

  /** D4c: handle a one-tap action on an English reading/writing task message. */
  const handleEnglishAction = useCallback(async (action: EnglishStageAction) => {
    if (!activityGateRef.current.isActive) return;
    switch (action.action) {
      case 'startVoice':
        await startVoiceMode();
        break;
      case 'switchToTyping':
        await stopVoiceMode();
        break;
      case 'skip': {
        if (!apiClient || !userId || !examRunIdRef.current) return;
        void apiClient.postTranscript('', [], userId, currentItemIdRef.current, false, {
          simulationMode: 'standard',
          inputMethod: voiceSessionRef.current ? 'voice' : 'text',
          requestId: `skip-${Date.now()}`,
          skipEnglishExercise: true,
          examRunId: examRunIdRef.current,
        });
        break;
      }
    }
  }, [apiClient, userId, startVoiceMode, stopVoiceMode]);

  return {
    ...conversationState,
    isVoiceSessionActive: conversationState.isSessionActive && isVoiceSessionActive,
    isGeneratingProgressReport,
    dailySessionSettings,
    standardInterviewElapsedSeconds,
    postExamId,
    currentItemId,
    hasUnfinishedStandardInterview,
    unfinishedStandardInterview: standardInterviewLookupMatches
      && standardInterviewLookup?.status === 'ready'
      ? standardInterviewLookup.exam
      : null,
    isCheckingStandardInterview,
    standardInterviewLookupFailed,
    refreshStandardInterviewLookup,
    startStandardInterview,
    changeMode,
    focusOnboarding,
    openFocusEditor,
    confirmModeFocus,
    confirmReady,
    submitFocusOnboarding,
    isAudioRetryPending,
    currentState,
    interimTranscript: isInterimEchoOrNoise ? '' : conversationState.interimTranscript || displayTranscript,
    finalTranscript,
    isModelLoading,
    isVadReady,
    isTranscribing,
    isInitializing: isInitializing ?? false,
    initError: initError ?? null,
    micError: micError ?? null,
    clearMicError,
    setMockExamAction: (action: MockExamAction) => {
      nextExamActionRef.current = action;
      if (action === 'new' || action === 'resume') {
        completedExamIdRef.current = null;
        setPostExamId(null);
      }
    },
    chooseWelcomeAction,
    startVoiceMode,
    stopVoiceMode,
    appendSystemLine,
    ensureVoiceInitialized: ensureInitialized,
    prepareVoiceCapture: prepareMicrophoneAccess,
    releasePreparedVoiceCapture: releasePreparedMicrophone,
    startSession: initiateSession,
    endSession: terminateSession,
    sendTextMessage,
    loadOlderMessages,
    clearConversation: wipeConversationHistory,
    downloadTranscript: exportTranscriptFile,
    clearError: () => dispatch({ type: 'CLEAR_ERROR' }),
    clearTransitionError: () => dispatch({ type: 'CLEAR_TRANSITION_ERROR' }),
    flushPendingTransition,
    applyRecommendedAction,
    dismissRecommendedAction,
    recommendationEngineMode,
    recommendationPanel,
    isRecommendationLoading,
    dailyPlanResponse,
    refreshRecommendationPlan,
    recordRecommendationEvent,
    isOnboardingHandoffPending,
    isHistoryHydrated,
    beginOnboardingHandoff,
    englishStage,
    handleEnglishAction,
    modeReadyPending,
  };
}
