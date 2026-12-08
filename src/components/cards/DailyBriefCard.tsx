import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { analytics } from '../../analytics';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { DailyBriefPayload, DailyBriefReportSnapshot } from '../../utils/cards/cardTypes';
import { CardFrame } from './CardFrame';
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

export function DailyBriefCard({
  payload,
  accountDate,
  onApply,
  onStartStandard,
  onDismiss,
  compact = false,
  onOpenReport,
}: DailyBriefCardProps): JSX.Element {
  const { t, i18n } = useTranslation('conversation');
  const direction = useDirection();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [applyingActionId, setApplyingActionId] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);
  const applyGuardRef = useRef(false);
  const primary = payload.actions?.[0];
  const secondary = payload.actions[1];
  const formattedDate = formatAccountDate(accountDate, i18n.language);
  const title =
    payload.engineMode === 'off'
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

  const { poolSize, dueCount, focusToday, weeklyProgress } = payload;

  const weeklyAnswered = weeklyProgress?.answered ?? 0;
  const weeklyCorrect = weeklyProgress?.correct ?? 0;
  const accuracyPct = weeklyAnswered > 0 ? Math.round((weeklyCorrect / weeklyAnswered) * 100) : null;

  const reasonMessage = (code: string, params: Record<string, unknown>): string | null => {
    const key = `workspace.cards.reasons.${code}`;
    const translated = t(key);
    if (translated === key) return null;
    const paramKeys = Object.keys(params);
    if (paramKeys.length === 0 && /\{\w+\}/.test(translated)) return null;
    return translated;
  };

  const reasonsToShow = primary?.reasons
    ?.slice(0, 3)
    .map(r => reasonMessage(r.code, r.params))
    .filter((r): r is string => r !== null) ?? [];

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
      {/* Navy progress panel - three metrics */}
      <section className="mt-4 rounded-xl bg-art-blue-700 p-4 text-white">
        <div
          className={`grid gap-4 ${isDesktop ? 'grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}
        >
          {/* Answered this week */}
          <div className="text-center">
            <p className="text-xs text-art-blue-100">{t('workspace.cards.answeredThisWeek')}</p>
            <p className="text-2xl font-bold">{weeklyAnswered}</p>
          </div>
          {/* Accuracy this week */}
          <div className="text-center">
            <p className="text-xs text-art-blue-100">{t('workspace.cards.accuracyThisWeek')}</p>
            <p className="text-2xl font-bold">
              {accuracyPct === null ? t('workspace.cards.notMeasured') : `${accuracyPct}%`}
            </p>
          </div>
          {/* Questions seen */}
          <div className="text-center">
            <p className="text-xs text-art-blue-100">{t('workspace.cards.questionsSeen')}</p>
            <p className="text-2xl font-bold">{poolSize ?? 0}</p>
          </div>
        </div>
      </section>

      {/* Today's priorities */}
      <section className="mt-4">
        <h3 className="text-xs font-semibold text-immigo-gray-600 dark:text-gray-300 mb-2">
          {t('workspace.cards.todaysPriorities')}
        </h3>
        {(dueCount ?? 0) > 0 && (
          <p className="text-xs text-art-blue-600 dark:text-art-blue-400 font-semibold mb-2">
            {dueCount} {t('workspace.cards.dueReviews')}
          </p>
        )}
        <ul className="space-y-1">
          {focusToday?.map(category => (
            <li
              key={category.categoryId}
              className="text-xs text-immigo-gray-600 dark:text-gray-400 flex items-center gap-2"
            >
              <span className="text-[10px]">▸</span>
              <span className="font-semibold text-deep-navy dark:text-gray-200">
                {category.title}
              </span>
              <span className="text-[10px] opacity-70">
                ({category.seen} {t('workspace.cards.seen')} ·
                {category.statusCounts.mastered + category.statusCounts.solid} {t('workspace.cards.strong')})
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Recommendation panel */}
      <section className="mt-4 rounded-xl border border-art-blue-100 bg-art-blue-50 dark:border-gray-700 dark:bg-art-blue-900/10 p-3">
        <div className="flex items-start gap-2 mb-2">
          <span className="text-xs font-bold text-art-blue-600 dark:text-art-blue-200">
            {t(primary?.titleKey ?? 'recommendation.action.start_mode.practice.title')}
          </span>
        </div>
        <p className="text-xs text-immigo-gray-700 dark:text-gray-300 mb-3">
          {reasonsToShow.length > 0
            ? reasonsToShow.join(' ')
            : t('workspace.cards.basedOnLimitedData')}
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={() => { void apply(primary); }}
            disabled={isLoading || applyingActionId !== null}
            className={`flex-1 ${isLoading || applyingActionId !== null ? 'opacity-50 cursor-not-allowed' : ''} bg-art-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-art-blue-700 rounded-lg disabled:opacity-60`}
          >
            {t(primary?.ctaKey ?? 'workspace.cards.continue')}
          </button>
          {secondary && (
            <button
              type="button"
              onClick={() => { void apply(secondary); }}
              disabled={isLoading || applyingActionId !== null}
              className={`flex-1 ${isLoading || applyingActionId !== null ? 'opacity-50 cursor-not-allowed' : ''} text-sm font-semibold text-immigo-gray-600 dark:text-gray-300 hover:bg-immigo-gray-100 dark:hover:bg-gray-700 rounded-lg px-4 py-2 disabled:opacity-60`}
            >
              {t(secondary.ctaKey ?? 'workspace.cards.continue')}
            </button>
          )}
        </div>

        {/* Why this recommendation? - collapsed by default */}
        {reasonsToShow.length > 0 && (
          <details className="mt-3" open={whyOpen} onToggle={() => setWhyOpen(!whyOpen)}>
            <summary className="cursor-pointer list-none text-xs font-semibold text-immigo-gray-500 dark:text-gray-400 flex items-center gap-1 select-none">
              <span className="text-[10px]">{whyOpen ? <ChevronUp /> : <ChevronDown />}</span>
              {t('workspace.cards.whyRecommendation')}
            </summary>
            <div className="mt-2 text-xs text-immigo-gray-600 dark:text-gray-300 space-y-1">
              {reasonsToShow.map((reason, idx) => (
                <button key={idx} type="button" className="text-[10px] leading-snug whitespace-normal">
                  {reason}
                </button>
              ))}
            </div>
          </details>
        )}
      </section>

      {/* Bottom: Not now + Yesterday's report */}
      <div className="mt-4 flex flex-col sm:flex-row gap-3 justify-between items-end">
        <button
          type="button"
          onClick={onDismiss}
          disabled={isLoading}
          className={`text-xs font-semibold text-immigo-gray-500 dark:text-gray-400 hover:text-art-red-600 dark:hover:text-art-red-400 disabled:opacity-60 underline underline-offset-2`}
        >
          {t('workspace.cards.notNow')}
        </button>
        {payload.yesterdayReport && onOpenReport && (
          <button
            type="button"
            onClick={() => {
              const report = payload.yesterdayReport;
              if (report) void onOpenReport(report);
            }}
            className="text-xs font-semibold text-art-blue-600 dark:text-art-blue-400 hover:text-art-blue-700 dark:hover:text-art-blue-300 underline underline-offset-2"
          >
            <span className="text-[12px]">←</span> {t('workspace.cards.yesterdayReport')}
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-2 text-sm text-art-red-700 dark:text-art-red-300">
          {t('workspace.cards.applyFailed')}
        </p>
      )}
    </CardFrame>
  );
}
