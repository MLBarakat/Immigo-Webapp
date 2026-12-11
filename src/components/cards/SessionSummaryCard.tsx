import { useState } from 'react';
import { CheckCircle2, CircleDashed } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { ActivitySummaryPayload } from '../../utils/cards/cardTypes';
import { CardFrame } from './CardFrame';
import { CardActionGrid } from './CardActionGrid';
import { ReasonChips } from './ReasonChips';
import { useDirection } from '../../hooks/useDirection';

interface SessionSummaryCardProps {
  payload: ActivitySummaryPayload;
  onApply: (action: RecommendationMessageAction) => Promise<boolean>;
  onKeep: () => void;
  onFinish: () => void;
  onDismiss: () => void;
  /** Starts another mode from the shared "Choose another" menu. */
  onChooseMode: (mode: 'practice' | 'study' | 'standard') => void;
}

/**
 * §3.7 (G-2/G-3): the Session Summary / Session ended card. Every number comes
 * from the server `activity_summary`; a missing figure omits its tile.
 */
export function SessionSummaryCard({
  payload,
  onApply,
  onKeep,
  onFinish,
  onDismiss,
  onChooseMode,
}: SessionSummaryCardProps): JSX.Element {
  const { t } = useTranslation('conversation');
  const direction = useDirection();
  const [choosing, setChoosing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState(false);
  const hasAnswers = payload.answered > 0;
  const modeLabel = t(`workspace.right.${payload.mode}.label`);
  const title = !hasAnswers
    ? t('workspace.cards.sessionEnded')
    : payload.mode === 'study'
      ? t(payload.completed ? 'workspace.cards.sessionStudyComplete' : 'workspace.cards.sessionStudyEnded')
      : t(payload.completed ? 'workspace.cards.sessionPracticeComplete' : 'workspace.cards.sessionPracticeEnded');
  const focusLabel = payload.focusAreas.map(area => area.title).join(', ');
  const subtitle = [focusLabel || null, payload.durationMinutes !== null
    ? t('workspace.cards.durationMinutes', { count: payload.durationMinutes })
    : null].filter(Boolean).join(' · ');
  const primary = payload.recommendation ?? null;
  const segments = payload.correct + payload.partial + payload.incorrect;
  const pct = (value: number) => (segments > 0 ? `${Math.round((value / segments) * 100)}%` : '0%');

  const apply = async (action: RecommendationMessageAction) => {
    if (applying) return;
    setApplying(true);
    setError(false);
    try {
      if (!(await onApply(action))) setError(true);
    } catch {
      setError(true);
    } finally {
      setApplying(false);
    }
  };

  const keepLabel = payload.mode === 'study'
    ? t('workspace.cards.keepStudying')
    : t('workspace.cards.keepPracticing');

  return (
    <CardFrame
      id="session-summary-card"
      eyebrow={t('workspace.cards.upNextRecommended')}
      title={title}
      dir={direction}
      tone={hasAnswers ? 'resume' : 'report'}
      icon={hasAnswers ? CheckCircle2 : CircleDashed}
      dismiss={{ label: t('workspace.cards.notNow'), onDismiss }}
    >
      {payload.interrupted && (
        <p className="rounded-xl bg-immigo-gray-100 px-3.5 py-2.5 text-[12.5px] text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200">
          {t('workspace.cards.sessionInterrupted')}
        </p>
      )}
      {subtitle && <p className="text-xs text-immigo-gray-500 dark:text-gray-400">{subtitle}</p>}

      {!hasAnswers ? (
        <p className="text-[13px]">{t('workspace.cards.sessionNothingAnswered')}</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 max-sm:grid-cols-2">
            <div className="min-w-0 rounded-xl bg-immigo-gray-100 p-2.5 dark:bg-gray-700">
              <p className="text-lg font-extrabold leading-none text-deep-navy dark:text-white">{payload.answered}</p>
              <p className="mt-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">{t('workspace.cards.sessionAnswered')}</p>
            </div>
            <div className="min-w-0 rounded-xl bg-immigo-gray-100 p-2.5 dark:bg-gray-700">
              <p className="text-lg font-extrabold leading-none text-deep-navy dark:text-white">{payload.correct}</p>
              <p className="mt-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">{t('workspace.cards.sessionCorrect')}</p>
              <p className="mt-0.5 text-[10.5px] text-immigo-gray-500 dark:text-gray-400">{pct(payload.correct)}</p>
            </div>
            {payload.mode === 'study' && payload.questionsStudied !== null ? (
              <div className="min-w-0 rounded-xl bg-immigo-gray-100 p-2.5 dark:bg-gray-700">
                <p className="text-lg font-extrabold leading-none text-deep-navy dark:text-white">{payload.questionsStudied}</p>
                <p className="mt-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">{t('workspace.cards.sessionQuestionsStudied')}</p>
                {payload.position && (
                  <p className="mt-0.5 text-[10.5px] text-immigo-gray-500 dark:text-gray-400">
                    {payload.position.index} / {payload.position.total}
                  </p>
                )}
              </div>
            ) : payload.firstTry ? (
              <div className="min-w-0 rounded-xl bg-immigo-gray-100 p-2.5 dark:bg-gray-700">
                <p className="text-lg font-extrabold leading-none text-deep-navy dark:text-white">{payload.firstTry.clean}</p>
                <p className="mt-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">{t('workspace.cards.sessionFirstTry')}</p>
                {payload.firstTry.eligible < 30 && (
                  <p className="mt-0.5 text-[10.5px] text-immigo-gray-500 dark:text-gray-400">
                    {t('workspace.cards.sessionEarlyEstimate', { count: payload.firstTry.eligible })}
                  </p>
                )}
              </div>
            ) : null}
          </div>

          <div>
            <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-md bg-immigo-gray-200 dark:bg-gray-600" aria-hidden="true">
              <i className="block h-full bg-status-strong" style={{ width: pct(payload.correct) }} />
              <i className="block h-full bg-status-learning" style={{ width: pct(payload.partial) }} />
              <i className="block h-full bg-status-review" style={{ width: pct(payload.incorrect) }} />
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-immigo-gray-600 dark:text-gray-300">
              <span><span className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-status-strong" aria-hidden="true" />{payload.correct} {t('workspace.cards.legendCorrect').toLowerCase()}</span>
              <span><span className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-status-learning" aria-hidden="true" />{payload.partial} {t('workspace.cards.legendPartial').toLowerCase()}</span>
              <span><span className="me-1 inline-block h-2.5 w-2.5 rounded-sm bg-status-review" aria-hidden="true" />{payload.incorrect} {t('workspace.cards.legendIncorrect').toLowerCase()}</span>
            </div>
          </div>

          {(focusLabel || payload.dueCount !== null) && (
            <p className="text-[12.5px] leading-snug text-immigo-gray-600 dark:text-gray-300">
              {focusLabel && <><span>{t('workspace.cards.sessionFocusAreas') ?? 'Focus areas:'} </span><b className="text-immigo-gray-700 dark:text-gray-100">{focusLabel}</b></>}
              {payload.dueCount !== null && payload.dueCount > 0 && (
                <span>{focusLabel ? ' · ' : ''}{t('workspace.cards.sessionDueReviews', { count: payload.dueCount })}</span>
              )}
            </p>
          )}
        </>
      )}

      {payload.recommendation && hasAnswers && (
        <section className="rounded-xl bg-art-blue-50 p-3 dark:bg-art-blue-900/20">
          <p className="text-[10.5px] font-bold uppercase tracking-wide text-art-blue-700 dark:text-art-blue-200">
            {t('workspace.cards.upNextRecommended')}
          </p>
          <p className="mt-1 text-[15px] font-bold text-deep-navy dark:text-gray-100">
            {t(primary?.titleKey ?? 'workspace.cards.dailyTitle')}
          </p>
          {primary?.reasons && <ReasonChips reasons={primary.reasons} />}
        </section>
      )}

      {error && (
        <p role="alert" className="text-sm text-art-red-700 dark:text-art-red-300">
          {t('workspace.cards.applyFailed')}
        </p>
      )}

      {choosing && (
        <CardActionGrid
          singleColumn
          actions={[
            { label: t('workspace.cards.choosePractice'), onClick: () => onChooseMode('practice'), variant: 'secondary' },
            { label: t('workspace.cards.chooseStudy'), onClick: () => onChooseMode('study'), variant: 'secondary' },
            { label: t('workspace.cards.chooseInterview'), onClick: () => onChooseMode('standard'), variant: 'secondary' },
          ]}
        />
      )}

      {hasAnswers && primary ? (
        <CardActionGrid
          actions={[
            { id: 'primary', label: t(primary.ctaKey ?? 'workspace.cards.continue'), onClick: () => { void apply(primary); }, variant: 'primary', disabled: applying, busy: applying },
            { id: 'keep', label: keepLabel, onClick: onKeep, variant: 'secondary' },
            { id: 'choose', label: t('workspace.cards.chooseAnother'), onClick: () => setChoosing(current => !current), variant: 'tertiary' },
            { id: 'finish', label: t('workspace.cards.finishForNow'), onClick: onFinish, variant: 'tertiary' },
          ]}
        />
      ) : (
        <CardActionGrid
          actions={[
            { id: 'practice', label: t('workspace.cards.choosePractice'), onClick: () => onChooseMode('practice'), variant: 'primary' },
            { id: 'study', label: t('workspace.cards.chooseStudy'), onClick: () => onChooseMode('study'), variant: 'secondary' },
            { id: 'interview', label: t('workspace.cards.chooseInterview'), onClick: () => onChooseMode('standard'), variant: 'secondary' },
            { id: 'finish', label: t('workspace.cards.finishForNow'), onClick: onFinish, variant: 'tertiary' },
          ]}
        />
      )}
      <span className="sr-only">{modeLabel}</span>
    </CardFrame>
  );
}
