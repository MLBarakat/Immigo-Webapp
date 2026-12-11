import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { analytics } from '../../analytics';
import type {
  ResumeErrorPayload,
  ResumePayload,
} from '../../utils/cards/cardTypes';
import { CardFrame } from './CardFrame';
import { useDirection } from '../../hooks/useDirection';

interface ResumeInterviewCardProps {
  payload: ResumePayload | ResumeErrorPayload;
  onResume: () => Promise<boolean>;
  onStartNew: () => Promise<boolean>;
  onRetry: () => void;
  onDismiss: () => void;
  compact?: boolean;
}

export function ResumeInterviewCard({
  payload,
  onResume,
  onStartNew,
  onRetry,
  onDismiss,
  compact = false,
}: ResumeInterviewCardProps): JSX.Element {
  const { t } = useTranslation('conversation');
  const direction = useDirection();
  const isRtl = direction === 'rtl';
  const [confirmingNew, setConfirmingNew] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const isLookupError = 'kind' in payload;
  const title = isLookupError
    ? t('workspace.cards.resumeTitle')
    : payload.exam.english_stage === 'reading' || payload.exam.english_stage === 'writing'
      ? t('workspace.welcome.resumeEnglish', {
          version: payload.exam.test_version,
          stage: payload.exam.english_stage,
        })
      : t('workspace.welcome.resumeCivics', {
          version: payload.exam.test_version,
          remaining: payload.remaining,
        });

  const run = async (action: 'resume' | 'new') => {
    setPending(true);
    setError(false);
    analytics.track('card_action', { card_type: 'resume_interview', action });
    try {
      if (!(await (action === 'resume' ? onResume() : onStartNew()))) setError(true);
      else setConfirmingNew(false);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <CardFrame
      id="resume-interview-card"
      eyebrow={t('workspace.cards.resumeEyebrow')}
      title={title}
      dir={direction}
      tone="resume"
      compact={compact}
    >
      {isLookupError ? (
        <>
          <p role="alert">{t('workspace.cards.lookupError')}</p>
          <button
            type="button"
            className="min-h-11 rounded-lg bg-art-blue-600 px-4 py-2 font-semibold text-white focus:outline-none focus:ring-2 focus:ring-art-blue-500 disabled:opacity-60"
            disabled={pending}
            onClick={onRetry}
          >
            {t('workspace.cards.retry')}
          </button>
        </>
      ) : confirmingNew ? (
        <>
          <p>{t('workspace.cards.confirmStartNew')}</p>
          <div className={`flex flex-wrap gap-2 ${isRtl ? 'flex-row-reverse' : 'flex-row'}`}>
            <button
              type="button"
              className="min-h-11 rounded-lg bg-art-blue-600 px-4 py-2 font-semibold text-white focus:outline-none focus:ring-2 focus:ring-art-blue-500 disabled:opacity-60"
              disabled={pending}
              onClick={() => { void run('new'); }}
            >
              {t('workspace.cards.startNew')}
            </button>
            <button
              type="button"
              className="min-h-11 rounded-lg border border-immigo-gray-300 px-4 py-2 font-semibold focus:outline-none focus:ring-2 focus:ring-art-blue-500 disabled:opacity-60 dark:border-gray-600"
              disabled={pending}
              onClick={() => setConfirmingNew(false)}
            >
              {t('workspace.cards.cancel')}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>{t('workspace.cards.resumeSummary', {
            answered: payload.answered,
            remaining: payload.remaining,
          })}</p>
          <p>
            {t(payload.exam.include_english_simulation
              ? 'workspace.cards.englishIncluded'
              : 'workspace.cards.englishNotIncluded')}
          </p>
          <div className={`flex flex-wrap gap-2 ${isRtl ? 'flex-row-reverse' : 'flex-row'}`}>
            <button
              type="button"
              className="min-h-11 rounded-lg bg-art-blue-600 px-4 py-2 font-semibold text-white focus:outline-none focus:ring-2 focus:ring-art-blue-500 disabled:opacity-60"
              disabled={pending}
              aria-busy={pending}
              onClick={() => { void run('resume'); }}
            >
              {t('workspace.cards.resume')}
            </button>
            <button
              type="button"
              className="min-h-11 rounded-lg border border-immigo-gray-300 px-4 py-2 font-semibold focus:outline-none focus:ring-2 focus:ring-art-blue-500 dark:border-gray-600"
              disabled={pending}
              onClick={() => setConfirmingNew(true)}
            >
              {t('workspace.cards.startNew')}
            </button>
            <button
              type="button"
              className="min-h-11 rounded-lg px-4 py-2 font-semibold text-immigo-gray-600 underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-art-blue-500 dark:text-gray-300"
              disabled={pending}
              onClick={onDismiss}
            >
              {t('workspace.cards.notNow')}
            </button>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-art-red-700 dark:text-art-red-300">
          {t('workspace.cards.startFailed')}
        </p>
      )}
    </CardFrame>
  );
}
