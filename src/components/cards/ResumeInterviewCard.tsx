import { useMemo, useState } from 'react';
import { CirclePause } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { analytics } from '../../analytics';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type {
  ResumeErrorPayload,
  ResumePayload,
} from '../../utils/cards/cardTypes';
import { CardFrame } from './CardFrame';
import { CardActionGrid } from './CardActionGrid';
import { ReasonChips } from './ReasonChips';
import { useDirection } from '../../hooks/useDirection';

interface ResumeInterviewCardProps {
  payload: ResumePayload | ResumeErrorPayload;
  onResume: () => Promise<boolean>;
  onStartNew: () => Promise<boolean>;
  onRetry: () => void;
  onDismiss: () => void;
  /** §3.5: the plan's `review_due` action, only when dueCount > 0. */
  onWarmUp?: (action: RecommendationMessageAction) => Promise<boolean>;
}

function pausedLabel(
  payload: ResumePayload,
  t: (key: string, options?: Record<string, unknown>) => string,
  language: string,
): string {
  if (!payload.pausedAt) return t('workspace.cards.pausedJustNow');
  const paused = new Date(payload.pausedAt);
  const elapsedMinutes = Math.max(0, Math.round((Date.now() - paused.getTime()) / 60000));
  if (elapsedMinutes < 2) return t('workspace.cards.pausedJustNow');
  const sameDay = new Date().toDateString() === paused.toDateString();
  if (sameDay) {
    const relative = elapsedMinutes < 60
      ? t('workspace.activity.minutesAgo', { count: elapsedMinutes })
      : t('workspace.activity.hoursAgo', { count: Math.floor(elapsedMinutes / 60) });
    return t('workspace.cards.pausedAgo', { time: relative });
  }
  const time = new Intl.DateTimeFormat(language, {
    hour: 'numeric',
    minute: '2-digit',
    ...(language === 'ar-SA' ? { numberingSystem: 'latn' } : {}),
  }).format(paused);
  return t('workspace.cards.fromYesterday', { time });
}

/**
 * §3.5: the Resume Interview card. It outranks every other card. Every figure
 * comes from the exam row, its answer rows, or the server plan; a missing
 * figure omits its line or dot rather than showing a zero.
 */
export function ResumeInterviewCard({
  payload,
  onResume,
  onStartNew,
  onRetry,
  onDismiss,
  onWarmUp,
}: ResumeInterviewCardProps): JSX.Element {
  const { t, i18n } = useTranslation('conversation');
  const direction = useDirection();
  const [confirmingNew, setConfirmingNew] = useState(false);
  const [pending, setPending] = useState<'resume' | 'new' | 'warmup' | null>(null);
  const [error, setError] = useState(false);
  const isLookupError = 'kind' in payload;
  const resumeData = isLookupError ? null : (payload as ResumePayload);

  const paused = useMemo(
    () => (isLookupError ? '' : pausedLabel(payload, t, i18n.language)),
    [i18n.language, isLookupError, payload, t],
  );
  const title = t('workspace.cards.resumeWaitingTitle');
  const version = isLookupError ? null : payload.testVersion ?? payload.exam.test_version;
  const maxQuestions = isLookupError ? undefined : payload.maxQuestions;
  const verdicts = isLookupError ? undefined : payload.verdictSequence;

  const run = async (action: 'resume' | 'new' | 'warmup') => {
    setPending(action);
    setError(false);
    analytics.track('card_action', { card_type: 'resume_interview', action });
    try {
      if (action === 'warmup') {
        if (!resumeData?.recommendation && !resumeData?.warmUp) return;
        const applied = resumeData?.warmUp && onWarmUp ? await onWarmUp(resumeData.warmUp.action) : false;
        if (!applied) setError(true);
        else onDismiss();
        return;
      }
      const accepted = action === 'resume' ? await onResume() : await onStartNew();
      if (!accepted) setError(true);
      else {
        setConfirmingNew(false);
        onDismiss();
      }
    } catch {
      setError(true);
    } finally {
      setPending(null);
    }
  };

  const actions = [];
  if (!isLookupError && !confirmingNew) {
    actions.push({
      id: 'resume',
      label: t('workspace.cards.resume'),
      onClick: () => { void run('resume'); },
      variant: 'primary' as const,
      disabled: pending !== null,
      busy: pending === 'resume',
    });
    if (payload.warmUp && payload.warmUp.dueCount > 0 && onWarmUp) {
      actions.push({
        id: 'warmup',
        label: t('workspace.cards.warmUpFirst', { count: payload.warmUp.dueCount }),
        onClick: () => { void run('warmup'); },
        variant: 'secondary' as const,
        disabled: pending !== null,
        busy: pending === 'warmup',
      });
    }
    actions.push({
      id: 'new',
      label: t('workspace.cards.startNew'),
      onClick: () => setConfirmingNew(true),
      variant: 'tertiary' as const,
      disabled: pending !== null,
    });
    actions.push({
      id: 'not-now',
      label: t('workspace.cards.notNow'),
      onClick: onDismiss,
      variant: 'tertiary' as const,
      disabled: pending !== null,
    });
  }

  return (
    <CardFrame
      id="resume-interview-card"
      eyebrow={t('workspace.cards.resumeEyebrow')}
      title={title}
      dir={direction}
      tone="resume"
      icon={CirclePause}
      dismiss={{ label: t('workspace.cards.notNow'), onDismiss }}
      footer={(
        <>
          {error && (
            <p role="alert" className="text-art-red-700 dark:text-art-red-300">
              {t('workspace.cards.startFailed')}
            </p>
          )}
          <CardActionGrid actions={actions} />
        </>
      )}
    >
      {isLookupError ? (
        <>
          <p role="alert">{t('workspace.cards.lookupError')}</p>
          <CardActionGrid
            actions={[{ id: 'retry', label: t('workspace.cards.retry'), onClick: onRetry, variant: 'primary' }]}
          />
        </>
      ) : confirmingNew ? (
        <>
          <p>{t('workspace.cards.confirmStartNew')}</p>
          <CardActionGrid
            actions={[
              {
                id: 'confirm-new',
                label: t('workspace.cards.startNew'),
                onClick: () => { void run('new'); },
                variant: 'destructive',
                disabled: pending !== null,
                busy: pending === 'new',
              },
              {
                id: 'cancel-new',
                label: t('workspace.cards.cancel'),
                onClick: () => setConfirmingNew(false),
                variant: 'tertiary',
                disabled: pending !== null,
              },
            ]}
          />
        </>
      ) : (
        <>
          <p className="text-xs text-immigo-gray-500 dark:text-gray-400">
            {t('workspace.cards.resumeWaitingSubtitle', { version, paused })}
          </p>

          <div data-p="2" className="grid grid-cols-3 gap-3 rounded-xl bg-deep-navy p-3.5 text-star-white max-sm:grid-cols-2">
            <div className="min-w-0">
              <p className="text-[26px] font-extrabold leading-none">{payload.answered}</p>
              <p className="mt-1 text-[11.5px] leading-tight text-star-white/80">{t('workspace.cards.answeredLabel')}</p>
            </div>
            <div className="min-w-0 border-s border-white/15 ps-3 max-sm:border-s-0 max-sm:border-t max-sm:ps-0 max-sm:pt-2.5">
              <p className="text-[26px] font-extrabold leading-none">
                {payload.correct}
                <small className="ms-1 text-[13px] font-semibold text-star-white/80">{t('workspace.cards.correctLabel')}</small>
              </p>
              {payload.neededToPass !== undefined && (
                <p className="mt-1 text-[11.5px] leading-tight text-star-white/80">
                  {t('workspace.cards.neededToPass', { count: payload.neededToPass })}
                </p>
              )}
            </div>
            <div className="min-w-0 border-s border-white/15 ps-3 max-sm:col-span-2 max-sm:border-s-0 max-sm:border-t max-sm:ps-0 max-sm:pt-2.5">
              {payload.remainingMax !== undefined && (
                <p className="text-[26px] font-extrabold leading-none">{payload.remainingMax}</p>
              )}
              {payload.failRemaining !== undefined && (
                <p className="mt-1 text-[11.5px] leading-tight text-star-white/80">
                  {t('workspace.cards.questionsLeft', { count: payload.remainingMax ?? 0, fail: payload.failRemaining })}
                </p>
              )}
            </div>
          </div>

          {verdicts && verdicts.length > 0 && (
            <div data-p="3">
              <div
                className="grid gap-1"
                style={{ gridTemplateColumns: `repeat(${Math.max(maxQuestions ?? verdicts.length, verdicts.length)}, minmax(0, 1fr))` }}
                role="img"
                aria-label={t('workspace.cards.resumeProgressLabel')}
              >
                {Array.from({ length: maxQuestions ?? verdicts.length }, (_, index) => {
                  const verdict = verdicts[index];
                  const color = verdict === 'correct'
                    ? 'bg-status-strong'
                    : verdict === 'partial'
                      ? 'bg-status-learning'
                      : verdict === 'incorrect'
                        ? 'bg-status-review'
                        : 'bg-status-not-started';
                  return <i key={index} className={`block aspect-square rounded-full ${color}`} />;
                })}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">
                <span><span className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-status-strong" aria-hidden="true" />{t('workspace.cards.legendCorrect')}</span>
                <span><span className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-status-learning" aria-hidden="true" />{t('workspace.cards.legendPartial')}</span>
                <span><span className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-status-review" aria-hidden="true" />{t('workspace.cards.legendIncorrect')}</span>
                <span><span className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-status-not-started" aria-hidden="true" />{t('workspace.cards.legendNotAsked')}</span>
              </div>
            </div>
          )}

          <p data-p="3" className="text-[12.5px] leading-snug text-immigo-gray-600 dark:text-gray-300">
            {t(payload.includeEnglish ?? payload.exam.include_english_simulation
              ? 'workspace.cards.englishIncluded'
              : 'workspace.cards.englishNotIncluded')}
            {payload.warmUp && payload.warmUp.dueCount > 0 ? ` · ${t('workspace.cards.sessionDueReviews', { count: payload.warmUp.dueCount })}` : ''}
          </p>

          {payload.versionDiffers && version && (
            <p data-p="3" className="rounded-xl bg-immigo-gray-100 px-3.5 py-2.5 text-[12.5px] text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200">
              {t('workspace.cards.versionMismatch', { version })}
            </p>
          )}

          <section data-p="2" className="rounded-xl bg-art-blue-50 p-3 dark:bg-art-blue-900/20">
            <p className="text-[10.5px] font-bold uppercase tracking-wide text-art-blue-700 dark:text-art-blue-200">
              {payload.recommendation ? t('workspace.cards.welcomeRecommended') : t('workspace.cards.upNextEyebrow')}
            </p>
            <p className="mt-1 text-[15px] font-bold text-deep-navy dark:text-gray-100">
              {payload.recommendation ? t(payload.recommendation.titleKey ?? 'workspace.cards.resume') : t('workspace.cards.resume')}
            </p>
            {payload.recommendation?.reasons && <ReasonChips reasons={payload.recommendation.reasons} />}
          </section>

          <p data-p="3" className="text-[11px] leading-snug text-immigo-gray-500 dark:text-gray-400">
            {t('workspace.cards.resumeFootnote')}
          </p>
        </>
      )}
    </CardFrame>
  );
}
