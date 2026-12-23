import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { analytics } from '../../analytics';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { DailyBriefPayload, DailyBriefReportSnapshot, DailyBriefYesterday } from '../../utils/cards/cardTypes';
import { CardActionGrid } from './CardActionGrid';
import { CardFrame } from './CardFrame';
import { ReasonChips } from './ReasonChips';
import { useDirection } from '../../hooks/useDirection';
import { localizeFocusCategory } from '../../utils/focusCategoryLabels';

/** Parse YYYY-MM-DD as a local date (avoid timezone shifts from new Date(iso)). */
function parseLocalDate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month! - 1, day!);
}

/** Format an account-local date for display, using ASCII digits in ar-SA. */
function formatAccountDate(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    ...(language === 'ar-SA' ? { numberingSystem: 'latn' } : {}),
  }).format(parseLocalDate(iso));
}

interface DailyBriefCardProps {
  payload: DailyBriefPayload;
  accountDate: string;
  onApply: (action: RecommendationMessageAction) => Promise<boolean>;
  onStartStandard: () => Promise<boolean>;
  onDismiss: () => void;
  onOpenReport?: (report: DailyBriefReportSnapshot) => void;
}

/**
 * §5 W-7 "Alternative A" Daily Brief.
 *
 * Every number comes from the server payload. Missing evidence renders
 * "Not measured yet", never 0 %. Card actions, the apply guard and the
 * analytics events are unchanged from the previous implementation.
 */
export function DailyBriefCard({
  payload,
  accountDate,
  onApply,
  onStartStandard,
  onDismiss,
  onOpenReport,
}: DailyBriefCardProps): JSX.Element {
  const { t, i18n } = useTranslation('conversation');
  const direction = useDirection();
  const [applyingActionId, setApplyingActionId] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const applyGuardRef = useRef(false);
  const primary = payload.actions[0];
  const secondary = payload.actions[1];
  const formattedDate = formatAccountDate(accountDate, i18n.language);
  const title = payload.engineMode === 'off'
    ? t('workspace.cards.dailyTitle')
    : primary?.titleKey
      ? t(primary.titleKey)
      : t('workspace.cards.dailyTitle');

  const apply = async (action?: RecommendationMessageAction) => {
    if (applyGuardRef.current) return;
    applyGuardRef.current = true;
    setApplyingActionId(action?.actionId ?? 'standard');
    setError(false);
    analytics.track('card_action', {
      card_type: 'daily_brief',
      action: action?.actionType ?? 'start_standard',
    });
    try {
      const applied = action ? await onApply(action) : await onStartStandard();
      if (!applied) setError(true);
    } catch {
      setError(true);
    } finally {
      applyGuardRef.current = false;
      setApplyingActionId(null);
    }
  };

  const isLoading = applyingActionId !== null;
  const rawMode = primary?.params?.mode;
  const modeChip = rawMode === 'standard' || rawMode === 'practice' || rawMode === 'study' ? rawMode : null;
  const answered = payload.weeklyProgress?.answered ?? null;
  const correct = payload.weeklyProgress?.correct ?? null;
  const correctPct = answered && answered > 0 && correct !== null
    ? Math.round((correct / answered) * 100)
    : null;
  const seen = payload.seen ?? null;
  const pool = payload.poolSize ?? null;
  const dueCount = payload.dueCount ?? 0;
  const priorities = (payload.focusToday ?? []).slice(0, 2);
  const reasonChips = (primary?.reasons ?? []).slice(0, 3);

  const yesterday = payload.yesterday ?? null;
  const yesterdayStrong = (item: Extract<DailyBriefYesterday, { kind: 'practice' }>): string => {
    if (!item.strongArea || !item.strongDelta) return '';
    return ` · ${t('workspace.cards.briefYesterdayStrong', { count: item.strongDelta, area: item.strongArea })}`;
  };
  const yesterdayAreaNames = (item: Extract<DailyBriefYesterday, { kind: 'interview_completed' }>): string =>
    item.mostMissed.map(miss => `${miss.title} (${miss.count})`).join(', ');
  const yesterdayStrip = yesterday === null ? null : yesterday.kind === 'interview_completed' ? (
    <div className="rounded-xl border border-art-green-200 bg-emerald-50 p-3 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100" data-testid="brief-yesterday">
      <p className="text-[10.5px] font-bold uppercase tracking-wide">{t('workspace.cards.briefYesterday')}</p>
      <p className="mt-1 text-[14.5px] font-bold">
        {t(yesterday.passed
          ? 'workspace.cards.briefYesterdayInterviewPassed'
          : 'workspace.cards.briefYesterdayInterviewNotPassed', {
          correct: yesterday.correct,
          asked: yesterday.asked,
        })}
      </p>
      <p className="mt-0.5 text-[12.5px] opacity-90">
        {t('workspace.cards.briefYesterdayMostMissed', {
          areas: yesterdayAreaNames(yesterday),
          choice: yesterday.savedChoice ?? '—',
        })}
      </p>
    </div>
  ) : yesterday.kind === 'interview_paused' ? (
    <div className="rounded-xl bg-immigo-gray-100 px-3.5 py-2.5 text-[12.5px] text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200" data-testid="brief-yesterday">
      <b>{t('workspace.cards.briefYesterday')}:</b>{' '}
      {t('workspace.cards.briefYesterdayPaused', { count: yesterday.answered })}
    </div>
  ) : yesterday.kind === 'practice' ? (
    <div className="rounded-xl bg-immigo-gray-100 px-3.5 py-2.5 text-[12.5px] text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200" data-testid="brief-yesterday">
      <b>{t('workspace.cards.briefYesterday')}:</b>{' '}
      {t('workspace.cards.briefYesterdayPractice', { answered: yesterday.answered, correct: yesterday.correct })}
      {yesterdayStrong(yesterday)}
    </div>
  ) : (
    <div className="rounded-xl bg-immigo-gray-100 px-3.5 py-2.5 text-[12.5px] text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200" data-testid="brief-yesterday">
      <b>{t('workspace.cards.briefYesterday')}:</b>{' '}
      {t('workspace.cards.briefYesterdayStudy', { answered: yesterday.answered })}
    </div>
  );

  const metrics = (
    <div data-testid="brief-metrics" className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-deep-navy p-3 text-star-white sm:grid-cols-3">
      <div className="min-w-0">
        <p className="text-lg font-bold leading-none">{answered === null ? t('workspace.left.notMeasured') : answered}</p>
        <p className="mt-1 text-[10.5px] leading-tight text-star-white/80">{t('workspace.cards.briefAnswered')}</p>
      </div>
      <div className="min-w-0">
        <p className="text-lg font-bold leading-none">{correctPct === null ? t('workspace.left.notMeasured') : `${correctPct}%`}</p>
        <p className="mt-1 text-[10.5px] leading-tight text-star-white/80">{t('workspace.cards.briefCorrect')}</p>
      </div>
      <div className="col-span-2 min-w-0 sm:col-span-1">
        <p className="text-lg font-bold leading-none">
          {seen === null || pool === null ? t('workspace.left.notMeasured') : `${seen} / ${pool}`}
        </p>
        <p className="mt-1 text-[10.5px] leading-tight text-star-white/80">{t('workspace.cards.briefSeen')}</p>
      </div>
    </div>
  );

  const prioritiesBlock = (
    <section data-testid="brief-priorities" className="space-y-1">
      <h3 className="text-[11px] font-bold uppercase tracking-wide text-immigo-gray-600 dark:text-gray-300">
        {t('workspace.cards.briefPriorities')}
      </h3>
      <ul className="space-y-1">
        {dueCount > 0 && (
          <li className="flex min-h-11 items-center gap-2 text-xs text-immigo-gray-700 dark:text-gray-200">
            <span aria-hidden="true">▸</span>
            {t('workspace.cards.briefDueToday', { count: dueCount })}
          </li>
        )}
        {priorities.map((category) => {
          const strong = category.statusCounts.mastered + category.statusCounts.solid;
          return (
            <li key={category.categoryId} className="flex min-h-11 items-center gap-2 text-xs text-immigo-gray-700 dark:text-gray-200">
              <span aria-hidden="true">▸</span>
              <span className="min-w-0">
                <span className="font-semibold">{localizeFocusCategory(category.categoryId, category.title)}</span>
                {' — '}
                {strong} {t('workspace.cards.strong')} · {category.seen} {t('workspace.cards.seen')}{' '}
                {t('workspace.cards.of')} {category.poolSize}
              </span>
            </li>
          );
        })}
        {dueCount === 0 && priorities.length === 0 && (
          <li className="text-xs text-immigo-gray-500 dark:text-gray-400">{t('workspace.cards.briefNoPriorities')}</li>
        )}
      </ul>
    </section>
  );

  const comeBackTime = payload.comeBack
    ? new Intl.DateTimeFormat(i18n.language, {
      hour: 'numeric',
      minute: '2-digit',
      ...(i18n.language === 'ar-SA' ? { numberingSystem: 'latn' } : {}),
    }).format(new Date(payload.comeBack.at))
    : null;
  const comeBackLine = payload.comeBack && payload.comeBack.count > 0 && comeBackTime ? (
    <p
      data-p="2"
      data-testid="brief-come-back"
      className="rounded-xl bg-immigo-gray-100 px-3.5 py-2 text-[12.5px] text-immigo-gray-700 dark:bg-gray-700 dark:text-gray-200"
    >
      {t('workspace.cards.setSizing.comeBack', {
        count: payload.comeBack.count,
        time: comeBackTime,
      })}
    </p>
  ) : null;

  const recommendationBlock = payload.engineMode === 'on' && primary ? (
    <section data-p="2" className="space-y-1.5 rounded-xl bg-art-blue-50 p-3 dark:bg-art-blue-900/20">
      <p className="text-[10.5px] font-bold uppercase tracking-wide text-art-blue-700 dark:text-art-blue-200">
        {t('workspace.cards.welcomeRecommended')}
      </p>
      <p className="text-[15px] font-bold leading-snug text-deep-navy dark:text-gray-100">
        {t(primary.titleKey ?? 'workspace.cards.dailyTitle')}
      </p>
    </section>
  ) : null;

  const actions = [
    ...(payload.engineMode === 'on' && primary
      ? [{
        id: 'primary',
        label: t(primary.ctaKey ?? 'workspace.cards.continue'),
        onClick: () => { void apply(primary); },
        variant: 'primary' as const,
        disabled: isLoading,
        busy: applyingActionId === primary.actionId,
      }]
      : [{
        id: 'standard',
        label: t('workspace.cards.startStandard'),
        onClick: () => { void apply(); },
        variant: 'primary' as const,
        disabled: isLoading,
        busy: applyingActionId === 'standard',
      }]),
    ...(payload.engineMode === 'on' && secondary
      ? [{
        id: 'secondary',
        label: t(secondary.ctaKey ?? 'workspace.cards.continue'),
        onClick: () => { void apply(secondary); },
        variant: 'secondary' as const,
        disabled: isLoading,
      }]
      : []),
    {
      id: 'not-now',
      label: t('workspace.cards.notNow'),
      onClick: onDismiss,
      variant: 'tertiary' as const,
      disabled: isLoading,
    },
  ];

  const details = (
    <div className="space-y-2.5">
      {yesterdayStrip}
      {metrics}
      {prioritiesBlock}
      {comeBackLine}
      {recommendationBlock}
      {payload.coachNote && <p className="whitespace-pre-wrap">{payload.coachNote}</p>}
    </div>
  );

  return (
    <CardFrame
      id="daily-brief-card"
      eyebrow={t('workspace.cards.dailyEyebrow', { date: formattedDate })}
      title={title}
      dir={direction}
      tone="brief"
      details={details}
      dismiss={{ label: t('workspace.cards.notNow'), onDismiss }}
      footer={(
        <>
          {error && (
            <p role="alert" className="text-sm text-art-red-700 dark:text-art-red-300">
              {t('workspace.cards.applyFailed')}
            </p>
          )}
          <CardActionGrid actions={actions} />
          {payload.yesterdayReport && onOpenReport && (
            <button
              type="button"
              onClick={() => void onOpenReport(payload.yesterdayReport!)}
              disabled={isLoading}
              className="min-h-9 self-start text-xs font-semibold text-art-blue-700 hover:underline disabled:opacity-60 dark:text-art-blue-200"
            >
              {t('workspace.cards.yesterdayReport')}
            </button>
          )}
        </>
      )}
    >
      <div data-p="3">{yesterdayStrip}</div>
      <div data-p="2">{metrics}</div>
      {payload.coachNote && (
        <p data-p="3" className="whitespace-pre-wrap">{payload.coachNote}</p>
      )}
      {payload.degraded && (
        <p data-p="3" className="text-xs text-immigo-gray-500 dark:text-gray-400">
          {t('workspace.cards.degraded')}
        </p>
      )}
      {modeChip && (
        <p data-p="3" className="inline-flex w-fit rounded-full bg-art-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-art-blue-700 dark:bg-art-blue-900/30 dark:text-art-blue-200">
          {(t(`workspace.right.${modeChip}`, { returnObjects: true }) as { label: string }).label}
        </p>
      )}
      <div data-p="2">{prioritiesBlock}</div>
      {comeBackLine}
      {recommendationBlock}
      {reasonChips.length > 0 && (
        <details data-p="3" className="text-xs">
          <summary className="min-h-9 cursor-pointer text-immigo-gray-600 dark:text-gray-300">
            {t('workspace.right.whyRecommendation')}
          </summary>
          <ReasonChips reasons={reasonChips} />
        </details>
      )}
    </CardFrame>
  );
}
