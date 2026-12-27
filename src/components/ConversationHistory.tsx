import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Keyboard, Mic } from 'lucide-react';
import { Message, MessageAction, RecommendationMessageAction } from '../context/conversationContextTypes';
import { DisplayUser } from '../types/user';
import { ChatMessageContent } from './ChatMessageContent';
import ImmigoLogo from '../assets/immigo_logo.png';

// Threshold in pixels below the bottom at which we still consider the user
// "at the latest message". Accounts for sub-pixel rounding and rubber-band
// overshoot on touch devices.
const BOTTOM_THRESHOLD = 8;

/**
 * Silent full-width activity card. It is a visual summary only: no officer
 * avatar, no actions, and no spoken playback.
 */
function ProgressActivityCard({ message, accuracyLabel }: { message: Message; accuracyLabel: string }): JSX.Element {
  const accuracyPct = Math.min(100, Math.max(0, Math.round(message.progress?.accuracyPct ?? 0)));
  return (
    <div
      data-testid="progress-card"
      className="w-full rounded-2xl border border-art-blue-100 bg-art-blue-50/60 px-4 py-3 shadow-sm dark:border-gray-700 dark:bg-gray-800"
    >
      <p className="text-sm leading-relaxed text-deep-navy dark:text-white">{message.content}</p>
      <div
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-immigo-gray-200 dark:bg-gray-700"
        role="progressbar"
        aria-label={accuracyLabel}
        aria-valuenow={accuracyPct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-art-blue-600 transition-all"
          style={{ width: `${accuracyPct}%` }}
        />
      </div>
    </div>
  );
}

interface ConversationHistoryProps {
  messages: readonly Message[];
  displayUser: DisplayUser;
  interimTranscript: string;
  onLoadOlder?: () => void;
  hasMore?: boolean;
  onUserScroll?: () => void;
  onOpenExamReview?: (examId: string) => void;
  onMessageAction?: (messageId: string, action: MessageAction) => void;
  onDismissMessageAction?: (messageId: string, action: RecommendationMessageAction) => void;
  /** PR-2 §3.2: old message actions are disabled once the activity ended. */
  actionsDisabled?: boolean;
}

export function ConversationHistory({
  messages,
  displayUser,
  interimTranscript,
  onLoadOlder,
  hasMore = false,
  onUserScroll,
  onOpenExamReview,
  onMessageAction,
  onDismissMessageAction,
  actionsDisabled = false,
}: ConversationHistoryProps): JSX.Element {
  const { t, i18n } = useTranslation('conversation');
  const conversationRef = useRef<HTMLDivElement>(null);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const previousLastMessageRef = useRef<{ id: string; content: string } | null>(null);
  const previousFirstIdRef = useRef<string | null>(null);
  const previousHeightRef = useRef<number>(0);
  const [isAtBottom, setIsAtBottom] = useState(true);
  // Render messages in strict chronological order so the display order is
  // deterministic on every device, regardless of how upstream hydration or
  // concurrent assistant responses arrived.
  const sortedMessages = useMemo(
    () =>
      [...messages].sort((a, b) => {
        const timeDiff = +new Date(a.timestamp) - +new Date(b.timestamp);
        if (timeDiff !== 0) return timeDiff;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      }),
    [messages],
  );
  const lastMessage = sortedMessages.at(-1) ?? null;
  const firstMessage = sortedMessages.at(0) ?? null;

  const checkIfAtBottom = useCallback(() => {
    const viewport = conversationRef.current;
    if (!viewport) return;
    const distanceFromBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
    setIsAtBottom(distanceFromBottom <= BOTTOM_THRESHOLD);
  }, []);

  const jumpToLatest = useCallback(() => {
    const viewport = conversationRef.current;
    if (!viewport) return;
    viewport.scrollTo({ top: viewport.scrollHeight, behavior: 'smooth' });
    setIsAtBottom(true);
  }, []);

  useLayoutEffect(() => {
    const viewport = conversationRef.current;
    const hasNewLatestMessage = lastMessage?.id !== previousLastMessageRef.current?.id
      || lastMessage?.content !== previousLastMessageRef.current?.content;
    const prependedOlder = firstMessage && previousFirstIdRef.current !== null
      && firstMessage.id !== previousFirstIdRef.current
      && !hasNewLatestMessage;
    if (viewport && prependedOlder) {
      // Infinite-scroll prepend: keep the user's viewport anchored instead
      // of yanking content down. User controls scrolling.
      viewport.scrollTop += viewport.scrollHeight - previousHeightRef.current;
    } else if (hasNewLatestMessage || interimTranscript) {
      if (viewport) viewport.scrollTop = viewport.scrollHeight;
    }
    previousLastMessageRef.current = lastMessage
      ? { id: lastMessage.id, content: lastMessage.content }
      : null;
    previousFirstIdRef.current = firstMessage?.id ?? null;
    if (viewport) previousHeightRef.current = viewport.scrollHeight;
  }, [lastMessage, firstMessage, interimTranscript]);

  useEffect(() => {
    if (!onLoadOlder || !hasMore || !topSentinelRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting) onLoadOlder(); },
      { threshold: 0.1 }
    );
    const target = topSentinelRef.current;
    observer.observe(target);
    return () => observer.unobserve(target);
  }, [onLoadOlder, hasMore]);

  return (
    <div className="relative h-full min-h-0">
      <div
        ref={conversationRef}
        className="h-full min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 pt-14 pb-5 space-y-5 sm:px-6 scroll-pt-20"
        role="log"
        data-testid="conversation-history-log"
        aria-label={t('workspace.center.conversationAria')}
        onScroll={checkIfAtBottom}
        onWheel={onUserScroll}
        onTouchMove={onUserScroll}
      >
      {/* Top Sentinel for Infinite Scroll Upward */}
      <div ref={topSentinelRef} className="h-1 w-full">
        {hasMore && <span className="text-xs text-immigo-gray-400 italic flex justify-center py-1">{t('workspace.center.loadingOlder')}</span>}
      </div>

      {sortedMessages.map((msg, index) => {
        const messageDate = new Date(msg.timestamp);
        const previousDate = index > 0 ? new Date(sortedMessages[index - 1].timestamp) : null;
        const dateKey = messageDate.toDateString();
        const previousDateKey = previousDate?.toDateString();
        const startsNewDay = index === 0 || dateKey !== previousDateKey;
        const examReviewMatch = msg.role === 'assistant' ? /^\[\[MOCK_EXAM_REVIEW:([0-9a-f-]+)\]\]$/i.exec(msg.content) : null;

        return (
          <div key={msg.id}>
            {startsNewDay && (
              <div className="my-5 flex items-center gap-3" role="separator">
                <span className="h-px flex-1 bg-immigo-gray-200" />
                <time
                  dateTime={messageDate.toISOString()}
                  className="rounded-full border border-immigo-gray-200 bg-star-white px-3 py-1 text-[11px] font-semibold text-immigo-gray-500 shadow-sm"
                >
                  {messageDate.toLocaleDateString(i18n.language, {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </time>
                <span className="h-px flex-1 bg-immigo-gray-200" />
              </div>
            )}
            {msg.presentation === 'progress' ? (
              <ProgressActivityCard message={msg} accuracyLabel={t('workspace.left.answerAccuracy')} />
            ) : (
            <div className={`flex items-end gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
              {/* Avatar */}
              {msg.role === 'assistant' ? (
                <div className="flex flex-col items-center gap-1 flex-shrink-0">
                  <img
                    src={ImmigoLogo}
                    alt={t('workspace.center.officer')}
                    className="w-9 h-9 rounded-full border-2 border-art-blue-100 shadow-sm object-cover"
                  />
                  <span className="text-[9px] font-bold text-art-blue-600 uppercase tracking-wide">{t('workspace.center.officer')}</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1 flex-shrink-0">
                  <div className="w-9 h-9 rounded-full bg-deep-navy text-star-white flex items-center justify-center font-bold text-sm shadow-sm">
                    {displayUser.initials}
                  </div>
                  <span className="text-[9px] font-bold text-immigo-gray-500 uppercase tracking-wide">{t('workspace.center.user')}</span>
                </div>
              )}

              {/* Bubble */}
              <div
                className={`max-w-[78%] px-4 py-3 rounded-2xl shadow-sm text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-deep-navy text-star-white rounded-br-sm'
                    : 'bg-star-white text-deep-navy rounded-bl-sm border border-immigo-gray-200'
                }`}
              >
                {examReviewMatch ? (
                  <div className="flex min-w-[220px] items-center gap-2" data-testid="mock-exam-review-card">
                    <span className="min-w-0 flex-1 truncate font-semibold text-deep-navy">
                      {t('workspace.examReview.cardTitle')}
                    </span>
                    <span aria-hidden="true" className="text-immigo-gray-500">·</span>
                    <button
                      type="button"
                      onClick={() => onOpenExamReview?.(examReviewMatch[1])}
                      disabled={!onOpenExamReview}
                      aria-describedby={`exam-review-description-${msg.id}`}
                      className="min-h-11 shrink-0 rounded-lg px-2 py-2 text-xs font-semibold text-art-blue-700 underline-offset-2 transition hover:underline disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-art-blue-600"
                    >
                      {t('workspace.examReview.openReview')}
                    </button>
                    <span id={`exam-review-description-${msg.id}`} className="sr-only">
                      {t('workspace.examReview.cardDescription')}
                    </span>
                  </div>
                ) : msg.role === 'assistant' ? (
                  <div className="flex flex-col gap-1 flex-shrink-0">
                    <ChatMessageContent content={msg.content} />
                  </div>
                ) : <p className="whitespace-pre-wrap">{msg.content}</p>}
                {msg.actions && msg.actions.length > 0 && (
                  <div
                    className={msg.actions.every(action => action.kind === 'ready')
                      // Speak / Type are a pair: one line, equal size, at every width.
                      ? 'mt-3 flex flex-row gap-2'
                      : 'mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap'}
                    data-testid="message-actions"
                  >
                    {msg.actions.map(action => {
                      const actionKey = action.kind === 'recommendation'
                        ? action.actionId
                        : `${action.kind}-${action.kind === 'exam' ? action.examAction : action.kind === 'mode' ? action.mode : action.kind === 'ready' ? action.input ?? 'ready' : action.kind === 'examReview' ? action.examId : 'ready'}`;
                      return (
                        <div
                          key={actionKey}
                          className={action.kind === 'ready' ? 'flex min-w-0 flex-1 items-center' : 'flex items-center gap-1'}
                        >
                          <button
                            type="button"
                            onClick={() => (action.kind === 'examReview'
                              ? onOpenExamReview?.(action.examId)
                              : onMessageAction?.(msg.id, action))}
                            // The saved report stays openable after the activity ends,
                            // when the other transcript actions are locked.
                            disabled={action.kind === 'examReview' ? !onOpenExamReview : !onMessageAction || actionsDisabled}
                            aria-label={action.kind === 'ready' ? action.ariaLabel : undefined}
                            className={`${action.kind === 'ready' ? 'w-full ' : ''}${
                              action.variant === 'secondary'
                                ? 'inline-flex items-center justify-center gap-2 rounded-lg border border-immigo-gray-300 px-4 py-2 text-sm font-semibold text-deep-navy transition hover:bg-immigo-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-600 dark:text-white dark:hover:bg-gray-700'
                                : 'inline-flex items-center justify-center gap-2 rounded-lg bg-art-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-art-blue-700 disabled:cursor-not-allowed disabled:opacity-60'
                            }`}
                          >
                            {action.kind === 'ready' && action.input === 'voice' && <Mic aria-hidden="true" className="h-4 w-4" />}
                            {action.kind === 'ready' && action.input === 'text' && <Keyboard aria-hidden="true" className="h-4 w-4" />}
                            {action.label}
                          </button>
                          {action.kind === 'recommendation' && onDismissMessageAction && (
                            <button
                              type="button"
                              aria-label={`Dismiss ${action.label}`}
                              data-testid="dismiss-recommended-action"
                              onClick={() => onDismissMessageAction(msg.id, action)}
                              className="rounded-lg border border-immigo-gray-200 px-2 py-2 text-sm text-immigo-gray-500 transition hover:bg-immigo-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                <p className={`text-[10px] mt-1.5 ${msg.role === 'user' ? 'text-immigo-gray-300' : 'text-immigo-gray-400'}`}>
                  {messageDate.toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>
            )}
          </div>
        );
      })}

      {/* Interim (live) transcript bubble */}
      {interimTranscript && (
        <div className="flex items-end gap-3 flex-row-reverse">
          <div className="flex flex-col items-center gap-1 flex-shrink-0">
            <div className="w-9 h-9 rounded-full bg-deep-navy text-star-white flex items-center justify-center font-bold text-sm shadow-sm animate-pulse">
              {displayUser.initials}
            </div>
            <span className="text-[9px] font-bold text-immigo-gray-500 uppercase tracking-wide">{t('workspace.center.user')}</span>
          </div>
          <div className="max-w-[78%] px-4 py-3 rounded-2xl shadow-sm text-sm leading-relaxed bg-deep-navy text-star-white rounded-br-sm opacity-60 italic">
            <p>{interimTranscript}</p>
          </div>
        </div>
      )}
      </div>

      {/* Jump-to-latest button — appears when scrolled up, disappears at bottom */}
      {isAtBottom ? null : messages.length > 0 ? (
        <button
          type="button"
          onClick={jumpToLatest}
          aria-label={t('workspace.center.jumpToLatestAria')}
          title={t('workspace.center.jumpToLatest')}
          data-testid="jump-to-latest"
          className="absolute left-1/2 bottom-4 z-20 -translate-x-1/2 flex items-center gap-1.5 rounded-full border border-immigo-gray-200 bg-star-white px-3.5 py-2 text-xs font-semibold text-art-blue-600 shadow-md ring-1 ring-immigo-gray-100 transition-colors hover:bg-art-blue-50 focus:outline-none focus:ring-2 focus:ring-art-blue-500 sm:px-4"
        >
          <ChevronDown className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t('workspace.center.jumpToLatest')}</span>
        </button>
      ) : null}
    </div>
  );
}

