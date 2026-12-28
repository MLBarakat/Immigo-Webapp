import { Maximize2, Minimize2, Send } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, KeyboardEvent, ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import { ConversationHistory } from './ConversationHistory';
import { VoiceHub } from './VoiceHub';
import { FocusOnboardingCard } from './FocusOnboardingCard';
import { CardStage } from './cards/CardStage';
import type { FocusAreaSelection } from './FocusAreaCombobox';
import type { FocusOnboardingState } from '../types/focus';
import { EnglishStageActions } from './english/EnglishStageActions';
import { ActivityExitButton } from './activity/ActivityExitButton';
import { EndedComposer, type EndedComposerSituation } from './activity/EndedComposer';
import type { ActivityState } from '../hooks/useLearningActivity';
import { AppStatus, Message, MessageAction, RecommendationMessageAction, SimulationMode, TestVersion } from '../context/conversationContextTypes';
import { DisplayUser } from '../types/user';
import { useDirection } from '../hooks/useDirection';

interface CenterPanelProps {
  conversationHistory: readonly Message[];
  displayUser: DisplayUser;
  interimTranscript: string;
  appStatus: AppStatus;
  standardInterviewElapsedSeconds?: number | null;
  isModelLoading: boolean;
  isVadReady: boolean;
  isSessionActive: boolean;
  isVoiceSessionActive: boolean;
  /** Current English reading/writing stage of the active Standard Interview. */
  englishStage: 'none' | 'reading' | 'writing' | 'complete' | null;
  /** Invoked when the learner acts on an English stage action (start voice /
   *  switch to typing / skip). */
  onEnglishAction: (action: {
    kind: 'english';
    section: 'reading' | 'writing';
    action: 'startVoice' | 'switchToTyping' | 'skip';
    label: string;
    variant?: 'primary' | 'secondary';
  }) => void;
  errorMessage: string | null;
  hasMoreHistory: boolean;
  /** Resolves once the turn has been accepted. `false` or a rejection keeps
   *  the typed text in the composer and shows an inline retry message. */
  onSendMessage: (message: string) => void | boolean | Promise<unknown>;
  onStartSession: () => void;
  onEndSession: () => void;
  onLoadOlder: () => void;
  onClearError: () => void;
  onToggleFocus?: () => void;
  isFocusMode?: boolean;
  micConsentVersion?: string | null;
  onMicConsent?: () => Promise<void>;
  onPrepareMic?: () => Promise<boolean>;
  onReleasePreparedMic?: () => void;
  micAccessError?: string | null;
  onClearMicAccessError?: () => void;
  initError?: string | null;
  isAudioRetryPending?: boolean;
  onOpenExamReview?: (examId: string) => void;
  onMessageAction?: (messageId: string, action: MessageAction) => void;
  onDismissMessageAction?: (messageId: string, action: RecommendationMessageAction) => void;
  focusOnboarding?: FocusOnboardingState | null;
  learningGoal?: string | null;
  testVersion?: TestVersion;
  /** Active learning mode, used for the composer placeholder copy. */
  simulationMode?: SimulationMode;
  onFocusOnboardingSubmit?: (selection: FocusAreaSelection) => void;
  transitionError?: string | null;
  onClearTransitionError?: () => void;
  /** Plan v4 §6 C-1: the single event card rendered in the chat stage. */
  stageCard?: ReactNode;
  /** Resets the measured tier when the card identity changes. */
  stageCardKey?: string | null;
  /** Esc = "Not now" only when the card has a dismiss action. */
  stageDismiss?: () => void;
  /** The Interview Report is the one card whose body may scroll (D-7). */
  stageScrollAllowed?: boolean;
  /** PR-C §6 C-2: Practice/Study progress for the session ring. */
  activityProgress?: { answered: number; setSize: number } | null;
  /** PR-C §6 C-2: interview question progress for the session ring. */
  standardInterviewProgress?: { done: number; total: number } | null;
  /** PR-C §6 C-1: the server next set shown on the setup card. */
  stageNextSet?: { size: number; estMinutes: number } | null;
  /** PR-2: the activity lifecycle gate. Undefined keeps the pre-PR-2 composer
   * behaviour for isolated renders and tests. */
  activityState?: ActivityState;
  activityMode?: SimulationMode;
  /** True while the intro/Ready gate owns the first turn. */
  awaitingReady?: boolean;
  /** Replaces the composer with the locked ended line (§3.2). */
  endedSituation?: EndedComposerSituation | null;
  onExitActivity?: () => void;
  /** PR-2 (§3.11): after Pause and switch, the paused interview stays visible. */
  pausedNotice?: ReactNode;
}

const STATUS_COLORS: Record<AppStatus, string> = {
  idle: 'text-immigo-gray-600 dark:text-gray-300',
  // 'connecting' = session starting, mic not confirmed. Renders as idle so a
  // consent/permission prompt never looks like "Thinking".
  connecting: 'text-immigo-gray-600 dark:text-gray-300',
  listening: 'text-emerald-700 dark:text-emerald-300',
  processing: 'text-amber-700 dark:text-amber-300',
  speaking: 'text-art-blue-700 dark:text-art-blue-200',
  error: 'text-art-red-700 dark:text-art-red-300',
  preparing: 'text-violet-700 dark:text-violet-300',
};

const STATUS_DOT_COLORS: Record<AppStatus, string> = {
  idle: 'bg-immigo-gray-400',
  connecting: 'bg-immigo-gray-400',
  listening: 'bg-green-500 animate-pulse',
  processing: 'bg-amber-500 animate-pulse',
  speaking: 'bg-art-blue-500 animate-pulse',
  error: 'bg-art-red-600',
  preparing: 'bg-violet-500 animate-pulse',
};

// A soft tint inside the glass gives each state its own "liquid" colour without
// changing the established status labels or dot colours.
const STATUS_GLOW_COLORS: Record<AppStatus, string> = {
  idle: 'bg-slate-400/25',
  connecting: 'bg-slate-400/25',
  listening: 'bg-emerald-400/30',
  processing: 'bg-amber-400/30',
  speaking: 'bg-art-blue-400/30',
  error: 'bg-art-red-500/30',
  preparing: 'bg-violet-400/30',
};

export function CenterPanel({
  conversationHistory,
  displayUser,
  interimTranscript,
  appStatus,
  standardInterviewElapsedSeconds = null,
  isModelLoading,
  isVadReady,
  isSessionActive,
  isVoiceSessionActive,
  englishStage = null,
  onEnglishAction,
  errorMessage,
  hasMoreHistory,
  onSendMessage,
  onStartSession,
  onEndSession,
  onLoadOlder,
  onClearError,
  onToggleFocus,
  isFocusMode = false,
  micConsentVersion,
  onMicConsent,
  onPrepareMic,
  onReleasePreparedMic,
  micAccessError,
  onClearMicAccessError,
  onOpenExamReview,
  onMessageAction,
  onDismissMessageAction,
  initError,
  isAudioRetryPending,
  focusOnboarding = null,
  learningGoal = null,
  testVersion = '2020',
  simulationMode = 'standard',
  onFocusOnboardingSubmit,
  transitionError = null,
  onClearTransitionError,
  stageCard,
  stageCardKey = null,
  stageDismiss,
  stageScrollAllowed = false,
  activityProgress = null,
  standardInterviewProgress = null,
  stageNextSet = null,
  activityState,
  activityMode = 'standard',
  awaitingReady = false,
  endedSituation = null,
  onExitActivity,
  pausedNotice = null,
}: CenterPanelProps) {
  const [message, setMessage] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [isStatusVisible, setIsStatusVisible] = useState(true);
  const previousStatusRef = useRef(appStatus);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const { t, i18n } = useTranslation('conversation');
  const direction = useDirection();
  const isReadyStatus = appStatus === 'idle' || appStatus === 'connecting';
  const focusLocked = Boolean(focusOnboarding);
  // A supplied lifecycle gates the composer. Before PR-2 callers omit it and
  // keep the previous always-editable composer.
  const lifecycleOwned = activityState !== undefined;
  const inputUnlocked = !focusLocked
    && (!lifecycleOwned || (activityState === 'active' && !awaitingReady));
  const exitVisible = lifecycleOwned && activityState === 'active' && !awaitingReady;
  const exitDisabled = activityState === 'ending';
  const exitProgress = activityMode === 'standard'
    ? standardInterviewProgress
    : activityProgress
      ? { done: activityProgress.answered, total: activityProgress.setSize }
      : null;
  const focusCard = focusOnboarding ? (
    <FocusOnboardingCard
      key={focusOnboarding.mode}
      mode={focusOnboarding.mode}
      testVersion={testVersion}
      initialGoal={learningGoal}
      suggestedFocus={focusOnboarding.suggestedFocus}
      submitting={focusOnboarding.submitting}
      error={focusOnboarding.error}
      onSubmit={selection => onFocusOnboardingSubmit?.(selection)}
      nextSet={stageNextSet}
    />
  ) : null;
  const activeStageCard = focusCard ?? stageCard ?? null;
  const activeStageKey = focusCard
    ? `focus-onboarding:${focusOnboarding?.mode ?? ''}`
    : stageCardKey;
  const activeStageDismiss = focusCard ? undefined : stageDismiss;
  const activeStageScroll = focusCard ? false : stageScrollAllowed;
  const showEndedComposer = Boolean(endedSituation)
    && (!lifecycleOwned || (activityState !== 'active' && activityState !== 'starting'));
  const statusLabelKeys: Record<AppStatus, string> = {
    idle: 'workspace.center.status.ready',
    connecting: 'workspace.center.status.ready',
    listening: 'workspace.center.status.listening',
    processing: 'workspace.center.status.thinking',
    speaking: 'workspace.center.status.speaking',
    error: 'workspace.center.status.error',
    preparing: 'workspace.center.status.preparing',
  };

  useEffect(() => {
    if (previousStatusRef.current === appStatus) return;
    previousStatusRef.current = appStatus;
    setIsStatusVisible(true);
  }, [appStatus]);

  const revealStatusIsland = useCallback(() => {
    setIsStatusVisible(true);
  }, []);

  const hideStatusIsland = useCallback(() => {
    setIsStatusVisible(current => (current ? false : current));
  }, []);

  const handleSend = () => {
    const text = message.trim();
    if (!text || !inputUnlocked || isVoiceSessionActive || appStatus === 'preparing' || appStatus === 'processing') return;
    setSendError(null);
    // Flush the composer as soon as the turn is submitted: the text is already
    // in the chat. If the request is rejected, restore what the learner wrote
    // (unless they have started typing something new) so nothing is lost.
    const restore = () => {
      setSendError(t('workspace.center.sendFailed'));
      setMessage(current => (current === '' ? text : current));
    };
    setMessage('');
    if (composerRef.current) {
      composerRef.current.style.height = '';
      composerRef.current.style.overflowY = 'hidden';
    }
    const result = onSendMessage(text);
    if (result && typeof (result as Promise<unknown>).then === 'function') {
      void (result as Promise<unknown>).then(
        accepted => {
          if (accepted === false) restore();
        },
        restore,
      );
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const textarea = e.currentTarget;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.max(68, Math.min(textarea.scrollHeight, 120))}px`;
    textarea.style.overflowY = textarea.scrollHeight > 120 ? 'auto' : 'hidden';
    if (sendError) setSendError(null);
    setMessage(e.target.value);
  };

  const interviewTime = standardInterviewElapsedSeconds === null
    ? null
    : (() => {
        const totalSeconds = Math.max(0, Math.floor(standardInterviewElapsedSeconds));
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;
        const number = new Intl.NumberFormat(i18n.language, {
          minimumIntegerDigits: 2,
          useGrouping: false,
        });
        return hours > 0
          ? `${number.format(hours)}:${number.format(minutes)}:${number.format(seconds)}`
          : `${number.format(Math.floor(totalSeconds / 60))}:${number.format(seconds)}`;
      })();

  const isEmpty = !message.trim();

  return (
    <main className="relative flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-immigo-gray-50 dark:bg-gray-900">
      {/* Floating status island — overlays the conversation so chat bubbles can scroll behind it. */}
      <div
        data-testid="app-status-island-wrapper"
        data-visible={isStatusVisible}
        aria-hidden={!isStatusVisible}
        aria-live="polite"
        aria-atomic="true"
        className={`pointer-events-none absolute inset-x-0 top-0 z-island flex flex-col items-center px-4 transition-transform duration-[800ms] ease-in-out motion-reduce:transition-none sm:px-6 transform-gpu will-change-transform ${
          isStatusVisible ? 'translate-y-3' : '-translate-y-full'
        }`}
      >
        <div
          data-testid="app-status-island"
          className={`relative inline-flex min-h-9 items-center justify-center overflow-hidden rounded-full border border-white/70 bg-white/60 px-4 py-2 shadow-[0_10px_35px_-12px_rgba(15,23,42,0.45),0_2px_8px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.85)] ring-1 ring-inset ring-white/50 backdrop-blur-2xl backdrop-saturate-150 transition-opacity duration-200 motion-reduce:transition-none transform-gpu will-change-transform dark:border-white/10 dark:bg-gray-900/60 dark:shadow-[0_12px_35px_-12px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.12)] dark:ring-white/10 ${
            // On hide the island stays fully opaque while it slides up, then
            // fades only once it is clipped by the panel edge (no shadow bleed
            // at rest). On show it fades in immediately while sliding down.
            isStatusVisible ? 'opacity-100' : 'opacity-0 delay-[600ms]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -left-6 top-1/2 h-12 w-28 -translate-y-1/2 rounded-full blur-2xl ${STATUS_GLOW_COLORS[appStatus]}`}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-b from-white/35 via-transparent to-white/5 dark:from-white/10 dark:to-transparent"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/95 to-transparent dark:via-white/40"
          />
          <span
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="relative flex items-center justify-center gap-2.5 whitespace-nowrap"
          >
            {/* "Ready" intentionally renders without a dot so the word itself
                sits exactly at the centre of the island. */}
            {!isReadyStatus && (
              <span aria-hidden="true" className="relative flex h-2.5 w-2.5 flex-none">
                <span className={`absolute inset-0 rounded-full opacity-30 ${STATUS_DOT_COLORS[appStatus]}`} />
                <span className={`absolute inset-[3px] rounded-full ${STATUS_DOT_COLORS[appStatus]}`} />
              </span>
            )}
            <span className={`text-[13px] font-semibold leading-none tracking-[-0.01em] ${STATUS_COLORS[appStatus]}`}>
              {t(statusLabelKeys[appStatus])}
            </span>
          </span>
        </div>
        {interviewTime !== null && (
          <span
            data-testid="standard-interview-timer"
            role="timer"
            aria-live="off"
            aria-label={t('workspace.center.interviewTimer', { time: interviewTime })}
            className="mt-1 rounded-full border border-white/60 bg-white/70 px-3 py-1 text-xs font-semibold tabular-nums text-deep-navy shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-gray-900/70 dark:text-gray-100"
          >
            {interviewTime}
          </span>
        )}
      </div>

      {onToggleFocus && (
        <button
          type="button"
          onClick={onToggleFocus}
          className="absolute end-4 top-3 z-island hidden items-center gap-1.5 rounded-full border border-white/60 bg-white/50 px-3 py-1.5 text-xs font-semibold text-immigo-gray-600 shadow-sm ring-1 ring-inset ring-white/40 backdrop-blur-xl transition-colors hover:bg-white/70 focus:outline-none focus:ring-2 focus:ring-art-blue-500 dark:border-white/10 dark:bg-gray-900/50 dark:text-gray-300 dark:ring-white/10 dark:hover:bg-gray-800/70 sm:end-6 md:flex"
          aria-label={t(isFocusMode ? 'workspace.center.exitFocusAria' : 'workspace.center.enterFocusAria')}
          title={t('workspace.center.focusTitle')}
        >
          {isFocusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span>{t(isFocusMode ? 'workspace.center.exitFocus' : 'workspace.center.focus')}</span>
        </button>
      )}

      {/* Error Banner */}
      {errorMessage && (
        <div className="mx-4 mt-14 p-3 bg-art-red-50 border-l-4 border-art-red-600 rounded text-sm text-art-red-800 flex justify-between items-center shrink-0 sm:mx-6" role="alert">
          <p className="font-medium">{errorMessage}</p>
          <button type="button" onClick={onClearError} className="text-xs underline hover:text-art-red-900 cursor-pointer ml-4 shrink-0">{t('workspace.center.dismiss')}</button>
        </div>
      )}
      {transitionError && (
        <div className="mx-4 mt-14 p-3 bg-violet-50 border-l-4 border-violet-600 rounded text-sm text-violet-800 flex justify-between items-center shrink-0 sm:mx-6" role="alert">
          <p className="font-medium">{transitionError}</p>
          {onClearTransitionError && (
            <button type="button" onClick={onClearTransitionError} className="text-xs underline hover:text-violet-900 cursor-pointer ml-4 shrink-0">{t('workspace.center.dismiss')}</button>
          )}
        </div>
      )}

      {/* Conversation stage. Every card renders here, above the composer, so
          the composer is never covered. */}
      <CardStage
        card={activeStageCard}
        cardKey={activeStageKey}
        chat={
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {(conversationHistory.length > 0 || interimTranscript) ? (
              <div className="flex-1 overflow-hidden min-h-0">
                <ConversationHistory
                  messages={conversationHistory}
                  displayUser={displayUser}
                  interimTranscript={interimTranscript}
                  onLoadOlder={onLoadOlder}
                  hasMore={hasMoreHistory}
                  onUserScroll={hideStatusIsland}
                  onOpenExamReview={onOpenExamReview}
                  onMessageAction={onMessageAction}
                  onDismissMessageAction={onDismissMessageAction}
                  actionsDisabled={focusLocked || (lifecycleOwned && activityState !== 'active')}
                />
                {(englishStage === 'reading' || englishStage === 'writing') && conversationHistory.length > 0 && (
                  <EnglishStageActions
                    section={englishStage}
                    inputMethod={isVoiceSessionActive ? 'voice' : 'text'}
                    micAvailable={isVoiceSessionActive}
                    onAction={onEnglishAction}
                    disabled={lifecycleOwned && !inputUnlocked}
                  />
                )}
              </div>
            ) : (
              <div className="flex-1 min-h-0">
                <div className="flex flex-col items-center justify-center h-full text-center p-8">
                  <div className="w-16 h-16 rounded-full bg-art-blue-50 border-2 border-art-blue-100 flex items-center justify-center mb-4">
                    <span className="text-2xl">🏛</span>
                  </div>
                  <h2 className="text-base font-bold text-deep-navy mb-2">{t('workspace.center.readyToPractice')}</h2>
                  <p className="text-sm text-immigo-gray-600 max-w-xs leading-relaxed">
                    {t('workspace.center.readyDescription')}
                  </p>
                </div>
              </div>
            )}
          </div>
        }
        onDismiss={activeStageDismiss}
        scrollAllowed={activeStageScroll}
        composerRef={composerRef}
      />

      {pausedNotice}

      {/* Input Area. While Practice/Study onboarding is pending, the card
          replaces the composer so no text or voice turn can skip the choice. */}
      {showEndedComposer && endedSituation ? (
        <div className="shrink-0 border-t border-immigo-gray-200 bg-star-white px-4 py-3 dark:border-gray-700 dark:bg-gray-800">
          <EndedComposer situation={endedSituation} />
          {activityState === 'ending' && (
            <p role="status" className="mt-2 text-xs text-immigo-gray-500 dark:text-gray-400">
              {t('workspace.activity.pausing')}
            </p>
          )}
        </div>
      ) : (
      <div
        className="shrink-0 bg-star-white dark:bg-gray-800 border-t border-immigo-gray-200 dark:border-gray-700 pb-[env(safe-area-inset-bottom)]"
        onPointerDown={revealStatusIsland}
        onFocusCapture={revealStatusIsland}
      >
        {focusLocked && (
          <p role="status" data-testid="composer-locked-announcement" className="sr-only">
            {t('workspace.center.focusOnboarding.composerLocked')}
          </p>
        )}
        <div className="px-4 py-3">
          {sendError && (
            <p role="alert" className="mb-2 text-sm font-medium text-art-red-700 dark:text-art-red-300">
              {sendError}
            </p>
          )}
          <div className="relative">
            <div className="relative min-h-[68px] rounded-xl border-2 border-immigo-gray-200 dark:border-gray-600 bg-star-white dark:bg-gray-800 transition-colors duration-150 focus-within:border-art-blue-500">
              {exitVisible && (
                <div className="absolute top-1/2 start-1.5 -translate-y-1/2">
                  <ActivityExitButton
                    mode={activityMode}
                    disabled={exitDisabled}
                    progress={exitProgress}
                    onExit={() => onExitActivity?.()}
                  />
                </div>
              )}
              <textarea
                ref={composerRef}
                rows={2}
                dir={direction}
                className={`block w-full min-h-[64px] py-3 pe-[112px] border-0 rounded-xl bg-transparent resize-none focus:outline-none focus:ring-0 disabled:bg-immigo-gray-50 disabled:dark:bg-gray-700 disabled:cursor-not-allowed text-base text-deep-navy dark:text-gray-100 placeholder-immigo-gray-400 sm:text-sm ${exitVisible ? 'ps-14' : 'ps-4'}`}
                style={{ maxHeight: '120px', overflowY: 'hidden' }}
                placeholder={t(`workspace.center.inputPlaceholders.${simulationMode}`)}
                value={message}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                disabled={!inputUnlocked || isVoiceSessionActive || appStatus === 'preparing'}
                aria-label={t('workspace.center.inputAria')} data-testid="centerpanel-input"
              />

              <div className="absolute top-1/2 end-1.5 flex -translate-y-1/2 items-center gap-1.5">
                <button type="button"
                  onClick={handleSend}
                  disabled={isEmpty || !inputUnlocked || isVoiceSessionActive || appStatus === 'preparing' || appStatus === 'processing'}
                  className="w-11 h-11 flex items-center justify-center rounded-full bg-art-blue-600 text-star-white hover:bg-art-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-150 shrink-0 shadow-sm hover:shadow-md active:scale-95"
                  aria-label={t('workspace.center.send')} data-testid="centerpanel-send"
                >
                  <Send className="w-4 h-4" />
                </button>

                <div className={inputUnlocked ? undefined : 'pointer-events-none opacity-50'} aria-disabled={!inputUnlocked || undefined}>
                  <VoiceHub
                    status={appStatus}
                    isModelLoading={isModelLoading}
                    isVadReady={isVadReady}
                    isSessionActive={isSessionActive}
                    onStartSession={onStartSession}
                    onEndSession={onEndSession}
                    micConsentVersion={micConsentVersion}
                    onMicConsent={onMicConsent}
                    onPrepareMic={onPrepareMic}
                    onReleasePreparedMic={onReleasePreparedMic}
                    micAccessError={micAccessError}
                    onClearMicAccessError={onClearMicAccessError}
                    initError={initError}
                    isAudioRetryPending={isAudioRetryPending}
                    disabled={!inputUnlocked}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      )}
    </main>
  );
}

