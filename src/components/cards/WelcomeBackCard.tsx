import { useState } from 'react';
import { Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { WelcomeBackPayload } from '../../utils/cards/cardTypes';
import { CardFrame } from './CardFrame';
import { CardActionGrid } from './CardActionGrid';
import { ReasonChips } from './ReasonChips';
import { useDirection } from '../../hooks/useDirection';

interface WelcomeBackCardProps {
  payload: WelcomeBackPayload;
  accountDate: string;
  onApply: (action: RecommendationMessageAction) => Promise<boolean>;
  onChooseMode: (mode: 'practice' | 'study' | 'standard') => void;
  onOpenTodayReport: () => void;
  onDismiss: () => void;
}

function parseLocalDate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * §3.9: the same-day Welcome back card. Weekly goal and today's result are
 * server numbers; the saved next step is today's own interview decision.
 */
export function WelcomeBackCard({
  payload,
  accountDate,
  onApply,
  onChooseMode,
  onOpenTodayReport,
  onDismiss,
}: WelcomeBackCardProps): JSX.Element {
  const { t, i18n } = useTranslation('conversation');
  const direction = useDirection();
  const [choosing, setChoosing] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const dateLabel = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'medium',
    ...(i18n.language === 'ar-SA' ? { numberingSystem: 'latn' } : {}),
  }).format(parseLocalDate(accountDate));
  const comeBackTime = payload.comeBack
    ? new Intl.DateTimeFormat(i18n.language, {
      hour: 'numeric',
      minute: '2-digit',
      ...(i18n.language === 'ar-SA' ? { numberingSystem: 'latn' } : {}),
    }).format(new Date(payload.comeBack.at))
    : null;

  const saved = payload.savedNextStep;
  const primary = saved?.action ?? payload.recommendation;
  const secondary = !saved ? null : payload.recommendation;
  const goalPct = payload.weeklyAnswered !== null && payload.weeklyTarget
    ? Math.max(0, Math.min(1, payload.weeklyAnswered / payload.weeklyTarget))
    : null;
  const circumference = 2 * Math.PI * 25;

  const chooseMode = (mode: 'practice' | 'study' | 'standard') => {
    setChoosing(false);
    onChooseMode(mode);
    onDismiss();
  };

  const apply = async (action: RecommendationMessageAction) => {
    if (busyActionId) return;
    setBusyActionId(action.actionId);
    setError(false);
    try {
      if (await onApply(action)) onDismiss();
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setBusyActionId(null);
    }
  };

  const today = payload.today;
  const isGap = payload.gapDays !== null && payload.gapDays >= 2;
  const actions = [];
  if (primary) {
    actions.push({
      id: 'primary',
      label: saved
        ? t('workspace.cards.welcomeContinueWith', { choice: t(primary.titleKey ?? 'workspace.cards.dailyTitle') })
        : t(primary.ctaKey ?? 'workspace.cards.continue'),
      onClick: () => { void apply(primary); },
      variant: 'primary' as const,
      disabled: busyActionId !== null,
      busy: busyActionId === primary.actionId,
    });
  }
  if (secondary) {
    actions.push({
      id: 'secondary',
      label: t(secondary.ctaKey ?? 'workspace.cards.continue'),
      onClick: () => { void apply(secondary); },
      variant: 'secondary' as const,
      disabled: busyActionId !== null,
      busy: busyActionId === secondary.actionId,
    });
  }
  actions.push({
    id: 'choose',
    label: t('workspace.cards.chooseAnother'),
    onClick: () => setChoosing(current => !current),
    variant: 'tertiary' as const,
  });
  if (!isGap) {
    actions.push({
      id: 'report',
      label: t('workspace.cards.welcomeOpenReport'),
      onClick: onOpenTodayReport,
      variant: 'tertiary' as const,
    });
  }
  if (!saved) {
    actions.push({
      id: 'not-now',
      label: t('workspace.cards.notNow'),
      onClick: onDismiss,
      variant: 'tertiary' as const,
    });
  }

  return (
    <CardFrame
      id="welcome-back-card"
      title={t('workspace.cards.welcomeBackTitle')}
      subtitle={isGap
        ? t('workspace.cards.welcomeBackGapSubtitle', { count: payload.gapDays })
        : t('workspace.cards.welcomeBackSubtitle', { date: dateLabel })}
      dir={direction}
      tone="brief"
      icon={Clock}
      dismiss={{ label: t('workspace.cards.notNow'), onDismiss }}
      footer={(
        <>
          {error && (
            <p role="alert" className="text-sm text-art-red-700 dark:text-art-red-300">
              {t('workspace.cards.applyFailed')}
            </p>
          )}
          {choosing && (
            <CardActionGrid
              singleColumn
              actions={[
                { label: t('workspace.cards.choosePractice'), onClick: () => chooseMode('practice'), variant: 'secondary' },
                { label: t('workspace.cards.chooseStudy'), onClick: () => chooseMode('study'), variant: 'secondary' },
                { label: t('workspace.cards.chooseInterview'), onClick: () => chooseMode('standard'), variant: 'secondary' },
              ]}
            />
          )}
          <CardActionGrid actions={actions} />
        </>
      )}
    >
      <div data-p="2" className="flex items-center gap-3 rounded-xl bg-deep-navy p-3.5 text-star-white">
        {goalPct !== null && payload.weeklyTarget ? (
          <svg width="62" height="62" viewBox="0 0 62 62" role="img" aria-label={`${payload.weeklyAnswered ?? 0} / ${payload.weeklyTarget}`} className="shrink-0">
            <circle cx="31" cy="31" r="25" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="7" />
            <circle
              cx="31"
              cy="31"
              r="25"
              fill="none"
              stroke="#60A5FA"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={`${circumference * goalPct} 999`}
              transform="rotate(-90 31 31)"
            />
            <text x="31" y="35" textAnchor="middle" fontSize="13" fontWeight="800" fill="#fff">
              {payload.weeklyAnswered}
            </text>
          </svg>
        ) : null}
        <div className="min-w-0">
          <p className="text-lg font-bold leading-tight">
            {payload.weeklyAnswered !== null && payload.weeklyTarget !== null
              ? t('workspace.cards.welcomeToGo', { count: Math.max(0, payload.weeklyTarget - payload.weeklyAnswered) })
              : t('workspace.cards.notMeasured')}
          </p>
          <p className="mt-0.5 text-[11.5px] leading-tight text-star-white/80">
            {payload.weeklyAnswered !== null && payload.weeklyTarget !== null
              ? t('workspace.cards.welcomeGoal', { answered: payload.weeklyAnswered, target: payload.weeklyTarget })
              : t('workspace.cards.weeklyGoal')}
          </p>
        </div>
        {!isGap && today && (
          <div data-testid="welcome-today" className="min-w-0 border-s border-white/15 ps-3">
            <p className="text-lg font-bold leading-tight">
              {today.kind === 'interview'
                ? t(today.passed ? 'workspace.cards.welcomeInterviewPassed' : 'workspace.cards.welcomeInterviewNotPassed')
                : `${today.answered}`}
            </p>
            <p className="mt-0.5 text-[11.5px] leading-tight text-star-white/80">
              {today.kind === 'interview'
                ? t('workspace.cards.welcomeTodayInterview', { correct: today.correct, asked: today.asked })
                : t('workspace.cards.welcomeTodayPractice', { answered: today.answered, correct: today.correct })}
            </p>
          </div>
        )}
      </div>

      {isGap && payload.weeklyTarget !== null && (
        <p data-p="3" data-testid="welcome-gap-note" className="text-[12.5px] leading-snug text-immigo-gray-700 dark:text-gray-300">
          {t('workspace.cards.welcomeGapGoal', { target: payload.weeklyTarget })}
        </p>
      )}

      {saved && primary && (
        <>
          <p data-p="3" className="text-[11px] font-bold uppercase tracking-wide text-immigo-gray-600 dark:text-gray-300">
            {t('workspace.cards.welcomeSavedStep')}
          </p>
          <section data-p="2" className="rounded-xl bg-art-blue-50 p-3 dark:bg-art-blue-900/20">
            <p className="text-[10.5px] font-bold uppercase tracking-wide text-art-blue-700 dark:text-art-blue-200">
              {t('workspace.cards.fromInterviewReport')}
            </p>
            <p className="mt-1 text-[15px] font-bold text-deep-navy dark:text-gray-100">
              {t(primary.titleKey ?? 'workspace.cards.dailyTitle')}
            </p>
            {saved.missed.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {saved.missed.map(miss => (
                  <span
                    key={miss.title}
                    className="inline-flex rounded-full border border-immigo-gray-200 bg-star-white px-2 py-0.5 text-[11.5px] text-immigo-gray-600 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300"
                  >
                    {miss.title} · {miss.count}
                  </span>
                ))}
              </div>
            )}
            {primary.reasons && <ReasonChips reasons={primary.reasons} />}
          </section>
        </>
      )}

      {!saved && primary && (
        <section data-p="2" className="rounded-xl bg-art-blue-50 p-3 dark:bg-art-blue-900/20">
          <p className="text-[10.5px] font-bold uppercase tracking-wide text-art-blue-700 dark:text-art-blue-200">
            {t('workspace.cards.welcomeRecommended')}
          </p>
          <p className="mt-1 text-[15px] font-bold text-deep-navy dark:text-gray-100">
            {t(primary.titleKey ?? 'workspace.cards.dailyTitle')}
          </p>
          {primary.reasons && <ReasonChips reasons={primary.reasons} />}
        </section>
      )}

      {(payload.dueCount !== null || payload.strongDelta !== null) && (
        <div data-p="2" className="flex flex-col gap-1.5">
          {payload.dueCount !== null && payload.dueCount > 0 && (
            <p className="flex min-h-11 items-center gap-2.5 rounded-lg bg-immigo-gray-100 px-3 text-[13px] dark:bg-gray-700">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-status-review" />
              {t('workspace.cards.welcomeDue', { count: payload.dueCount })}
            </p>
          )}
          {payload.strongDelta !== null && payload.strongDelta > 0 && (
            <p className="flex min-h-11 items-center gap-2.5 rounded-lg bg-immigo-gray-100 px-3 text-[13px] dark:bg-gray-700">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-status-strong" />
              {t('workspace.cards.welcomeStrongDelta', { count: payload.strongDelta })}
            </p>
          )}
        </div>
      )}

      {payload.comeBack && payload.comeBack.count > 0 && comeBackTime && (
        <p
          data-p="2"
          data-testid="welcome-come-back"
          className="rounded-xl bg-immigo-gray-100 px-3.5 py-2 text-[12.5px] text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200"
        >
          {t('workspace.cards.setSizing.comeBack', {
            count: payload.comeBack.count,
            time: comeBackTime,
          })}
        </p>
      )}
    </CardFrame>
  );
}
