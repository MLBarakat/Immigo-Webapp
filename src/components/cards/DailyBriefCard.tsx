import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { analytics } from '../../analytics';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { DailyBriefPayload, DailyBriefReportSnapshot } from '../../utils/cards/cardTypes';
import { CardActions } from './CardActions';
import { CardFrame } from './CardFrame';
import { ReasonChips } from './ReasonChips';
import { useDirection } from '../../hooks/useDirection';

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
  const [applyingActionId, setApplyingActionId] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const applyGuardRef = useRef(false);
  const [detailsOpen, setDetailsOpen] = useState(Boolean(conversationLength === 0));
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

  const reasonChips = primary?.reasons ?? [];
  const isLoading = applyingActionId !== null;

  const dismissAction = {
    label: t('workspace.cards.notNow'),
    onClick: onDismiss,
    disabled: isLoading,
    busy: isLoading,
  };
  const primaryAction = primary ? {
    label: t(primary.ctaKey ?? 'workspace.cards.continue'),
    onClick: () => { void apply(primary); },
    disabled: isLoading || applyingActionId !== null,
    busy: applyingActionId === primary.actionId,
  } : undefined;

  const secondaryAction = secondary ? {
    label: t(secondary.ctaKey ?? 'workspace.cards.continue'),
    onClick: () => { void apply(secondary); },
    disabled: isLoading || applyingActionId !== null,
    busy: applyingActionId === secondary.actionId,
  } : undefined;

  const startStandardAction = {
    label: t('workspace.cards.startStandard'),
    onClick: () => { void apply(); },
    disabled: isLoading || applyingActionId !== null,
    busy: applyingActionId === 'standard',
  };

  const { strong, seen, poolSize, dueCount, focusToday } = payload;

  // On mobile, sections 2–4 collapse behind "Details" when the conversation
  // already has messages; they expand when history is empty (first-open case).
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
  const collapsible = isMobile && conversationLength > 0;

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
      {payload.coachNote && <p className="whitespace-pre-wrap">{payload.coachNote}</p>}
      {payload.degraded && (
        <p className="text-xs text-immigo-gray-500 dark:text-gray-400">
          {t('workspace.cards.degraded')}
        </p>
      )}
      <ReasonChips reasons={reasonChips} />

      {/* 5. Recommended next step: primary action + ReasonChips (above) + secondary. */}
      {collapsible && (
        <details
          open={detailsOpen}
          className="mt-4 space-y-2"
          onToggle={() => setDetailsOpen(!detailsOpen)}
        >
          <summary className="cursor-pointer list-none text-xs font-semibold text-immigo-gray-600 dark:text-gray-300 flex items-center gap-1 select-none">
            <span className="text-[10px]">{detailsOpen ? <ChevronUp /> : <ChevronDown />}</span>
            {t('workspace.cards.details')}
          </summary>
          <div className="space-y-3">{renderStandingAndWeek()}</div>
          {focusTodaySection()}
          <QuickLinks />
        </details>
      )}
      {!collapsible && (
        <>
          {renderDesktopGrid()}
          <QuickLinks />
        </>
      )}

      {error && (
        <p role="alert" className="text-sm text-art-red-700 dark:text-art-red-300">
          {t('workspace.cards.applyFailed')}
        </p>
      )}
      <CardActions
        primary={payload.engineMode === 'off' ? startStandardAction : primaryAction}
        secondary={payload.engineMode === 'off' ? undefined : secondaryAction}
        dismiss={dismissAction}
        dir={direction}
      />
    </CardFrame>
  );

  function renderStandingAndWeek(): JSX.Element {
    return (
      <>
        {strong !== undefined && (
          <section className="space-y-1">
            <h3 className="text-xs font-semibold text-immigo-gray-600 dark:text-gray-300">
              {t('workspace.cards.whereYouStand')}
            </h3>
            <p className="text-sm font-bold text-deep-navy dark:text-gray-100">
              {strong ?? 0} {t('workspace.cards.strong')} · {seen ?? 0} {t('workspace.cards.seen')} / {poolSize ?? 0} {t('workspace.cards.pool')}
            </p>
            {(dueCount ?? 0) > 0 && (
              <p className="text-xs text-art-blue-600 dark:text-art-blue-400 font-semibold">
                {dueCount ?? 0} {t('workspace.cards.dueReviews')}
              </p>
            )}
          </section>
        )}
        {payload.weeklyProgress && payload.weeklyTarget && (
          <section className="space-y-1">
            <h3 className="text-xs font-semibold text-immigo-gray-600 dark:text-gray-300">
              {t('workspace.cards.thisWeek')}
            </h3>
            <p className="text-sm font-bold text-deep-navy dark:text-gray-100">
              {payload.weeklyProgress.answered} {t('workspace.cards.graded')} / {payload.weeklyTarget} {t('workspace.cards.target')}
            </p>
          </section>
        )}
      </>
    );
  }

  function focusTodaySection(): JSX.Element | null {
    if (!focusToday || focusToday.length === 0) return null;
    return (
      <section className="space-y-1">
        <h3 className="text-xs font-semibold text-immigo-gray-600 dark:text-gray-300">
          {t('workspace.cards.focusToday')}
        </h3>
        <ul className="space-y-0.5">
          {focusToday.map(category => (
            <li key={category.categoryId} className="text-xs text-immigo-gray-600 dark:text-gray-400">
              <span className="font-semibold text-deep-navy dark:text-gray-200">{category.title}</span>{' '}
              ({category.seen} {t('workspace.cards.seen')} · {category.statusCounts.mastered + category.statusCounts.solid} {t('workspace.cards.strong')})
            </li>
          ))}
        </ul>
      </section>
    );
  }

  function renderDesktopGrid(): JSX.Element {
    return (
      <div className="mt-4 grid grid-cols-2 gap-4">
        {renderStandingAndWeek()}
        <div className="col-span-2 md:col-span-1">{focusTodaySection()}</div>
      </div>
    );
  }

  function QuickLinks(): JSX.Element | null {
    const yesterday = payload.yesterdayReport;
    if (!yesterday || !onOpenReport) return null;
    return (
      <section className="mt-4">
        <button
          type="button"
          onClick={() => void onOpenReport(yesterday)}
          className="text-xs flex items-center gap-1 text-art-blue-600 dark:text-art-blue-400 underline underline-offset-4 hover:text-art-blue-700 dark:hover:text-art-blue-300"
        >
          <span className="text-[12px]">←</span>
          {t('workspace.cards.yesterdayReport')}
        </button>
      </section>
    );
  }
}
