import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { analytics } from '../../analytics';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { DailyBriefPayload, DailyBriefReportSnapshot } from '../../utils/cards/cardTypes';
import { CardActions } from './CardActions';
import { CardFrame } from './CardFrame';
import { ReasonChips } from './ReasonChips';
import { useDirection } from '../../hooks/useDirection';
import useMediaQuery from '../../hooks/useMediaQuery';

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
  compact?: boolean;
  conversationLength?: number;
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
  compact = false,
  conversationLength = 0,
  onOpenReport,
}: DailyBriefCardProps): JSX.Element {
  const { t, i18n } = useTranslation('conversation');
  const direction = useDirection();
  const isWide = useMediaQuery('(min-width: 768px)');
  const [applyingActionId, setApplyingActionId] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const applyGuardRef = useRef(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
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
                <span className="font-semibold">{category.title}</span>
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

  return (
    <CardFrame
      id="daily-brief-card"
      eyebrow={t('workspace.cards.dailyEyebrow', { date: formattedDate })}
      title={title}
      dir={direction}
      tone="brief"
      compact={compact}
      dismiss={{ label: t('workspace.cards.notNow'), onDismiss }}
    >
      {metrics}
      {payload.coachNote && (
        <p className="whitespace-pre-wrap">{payload.coachNote}</p>
      )}
      {payload.degraded && (
        <p className="text-xs text-immigo-gray-500 dark:text-gray-400">
          {t('workspace.cards.degraded')}
        </p>
      )}
      {modeChip && (
        <p className="inline-flex w-fit rounded-full bg-art-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-art-blue-700 dark:bg-art-blue-900/30 dark:text-art-blue-200">
          {(t(`workspace.right.${modeChip}`, { returnObjects: true }) as { label: string }).label}
        </p>
      )}

      {!isWide && conversationLength > 0 ? (
        <details
          open={detailsOpen}
          className="space-y-2"
          onToggle={() => setDetailsOpen(!detailsOpen)}
        >
          <summary className="min-h-11 cursor-pointer list-none text-xs font-semibold text-immigo-gray-600 dark:text-gray-300">
            {t('workspace.cards.details')}
          </summary>
          {prioritiesBlock}
        </details>
      ) : (
        prioritiesBlock
      )}

      {payload.engineMode === 'on' && primary && (
        <section className="space-y-1.5 rounded-xl bg-art-blue-50 p-3 dark:bg-art-blue-900/20">
          <p className="text-xs font-bold leading-snug text-deep-navy dark:text-gray-100">
            {t(primary.titleKey ?? 'workspace.cards.dailyTitle')}
          </p>
          <button
            type="button"
            disabled={isLoading}
            aria-busy={applyingActionId === primary.actionId}
            onClick={() => { void apply(primary); }}
            className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-art-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-art-blue-700 disabled:opacity-60 ${isWide ? '' : 'w-full'}`}
          >
            {t(primary.ctaKey ?? 'workspace.cards.continue')}
            {applyingActionId === primary.actionId && (
              <span aria-hidden="true" className="inline-block h-4 w-4 motion-safe:animate-spin rounded-full border-2 border-current border-r-transparent" />
            )}
          </button>
          {secondary && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => { void apply(secondary); }}
              className="block min-h-9 text-xs font-semibold text-art-blue-700 underline underline-offset-2 disabled:opacity-60 dark:text-art-blue-200"
            >
              {t(secondary.ctaKey ?? 'workspace.cards.continue')}
            </button>
          )}
        </section>
      )}

      {reasonChips.length > 0 && (
        <details className="text-xs">
          <summary className="min-h-9 cursor-pointer text-immigo-gray-600 dark:text-gray-300">
            {t('workspace.right.whyRecommendation')}
          </summary>
          <ReasonChips reasons={reasonChips} />
        </details>
      )}

      {error && (
        <p role="alert" className="text-sm text-art-red-700 dark:text-art-red-300">
          {t('workspace.cards.applyFailed')}
        </p>
      )}

      {payload.yesterdayReport && onOpenReport && (
        <button
          type="button"
          onClick={() => void onOpenReport(payload.yesterdayReport!)}
          className="min-h-9 text-xs text-art-blue-600 underline underline-offset-4 dark:text-art-blue-300"
        >
          {t('workspace.cards.yesterdayReport')}
        </button>
      )}

      <CardActions
        primary={payload.engineMode === 'off' ? {
          label: t('workspace.cards.startStandard'),
          onClick: () => { void apply(); },
          disabled: isLoading,
          busy: applyingActionId === 'standard',
        } : undefined}
        dismiss={{
          label: t('workspace.cards.notNow'),
          onClick: onDismiss,
          disabled: isLoading,
          busy: isLoading,
        }}
        dir={direction}
      />
    </CardFrame>
  );
}
