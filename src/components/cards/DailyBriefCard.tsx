import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { analytics } from '../../analytics';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { DailyBriefPayload } from '../../utils/cards/cardTypes';
import { CardFrame } from './CardFrame';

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
}

function safeReasonParams(params: Record<string, unknown>): Record<string, string | number> {
  const safeParams: Record<string, string | number> = {};
  Object.entries(params).forEach(([key, value]) => {
    if (typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))) {
      safeParams[key] = value;
    }
  });
  return safeParams;
}

export function DailyBriefCard({
  payload,
  accountDate,
  onApply,
  onStartStandard,
  onDismiss,
}: DailyBriefCardProps): JSX.Element {
  const { t, i18n } = useTranslation('conversation');
  const isArabic = i18n.language === 'ar-SA';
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

  const reasonLines = primary?.reasons?.slice(0, 2).flatMap(reason => {
    const key = `recommendation.reason.${reason.code}`;
    if (!i18n.exists(key, { ns: 'conversation' })) return [];
    return [t(key, safeReasonParams(reason.params))];
  }) ?? [];

  return (
    <CardFrame
      id="daily-brief-card"
      eyebrow={t('workspace.cards.dailyEyebrow', { date: formattedDate })}
      title={title}
      dir={isArabic ? 'rtl' : 'ltr'}
    >
      {payload.coachNote && <p className="whitespace-pre-wrap">{payload.coachNote}</p>}
      {payload.degraded && (
        <p className="text-xs text-immigo-gray-500 dark:text-gray-400">
          {t('workspace.cards.degraded')}
        </p>
      )}
      {reasonLines.map((reason, index) => (
        <p key={`${index}-${reason}`} className="text-sm">{reason}</p>
      ))}
      {payload.coverage && (
        <p className="text-xs text-immigo-gray-600 dark:text-gray-300">
          {t('workspace.cards.coverage', {
            seen: payload.coverage.seen,
            poolSize: payload.coverage.poolSize,
          })}
        </p>
      )}
      {payload.weeklyProgress && payload.weeklyTarget && (
        <p className="text-xs text-immigo-gray-600 dark:text-gray-300">
          {t('workspace.cards.weeklyProgress', {
            answered: payload.weeklyProgress.answered,
            target: payload.weeklyTarget,
          })}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-art-red-700 dark:text-art-red-300">
          {t('workspace.cards.applyFailed')}
        </p>
      )}
      <div className={`flex flex-wrap gap-2 ${isArabic ? 'flex-row-reverse' : 'flex-row'}`}>
        {payload.engineMode === 'off' ? (
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-art-blue-600 px-4 py-2 font-semibold text-white hover:bg-art-blue-700 focus:outline-none focus:ring-2 focus:ring-art-blue-500 disabled:opacity-60"
            disabled={applyingActionId !== null}
            aria-busy={applyingActionId === 'standard'}
            onClick={() => { void apply(); }}
          >
            {t('workspace.cards.startStandard')}
            {applyingActionId === 'standard' && (
              <span
                aria-hidden="true"
                className="inline-block h-4 w-4 motion-safe:animate-spin rounded-full border-2 border-current border-r-transparent"
              />
            )}
          </button>
        ) : (
          <>
            {primary && (
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-art-blue-600 px-4 py-2 font-semibold text-white hover:bg-art-blue-700 focus:outline-none focus:ring-2 focus:ring-art-blue-500 disabled:opacity-60"
                disabled={applyingActionId !== null}
                aria-busy={applyingActionId === primary.actionId}
                onClick={() => { void apply(primary); }}
              >
                {t(primary.ctaKey ?? 'workspace.cards.continue')}
                {applyingActionId === primary.actionId && (
                  <span
                    aria-hidden="true"
                    className="inline-block h-4 w-4 motion-safe:animate-spin rounded-full border-2 border-current border-r-transparent"
                  />
                )}
              </button>
            )}
            {secondary && (
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-immigo-gray-300 px-4 py-2 font-semibold text-deep-navy hover:bg-immigo-gray-50 focus:outline-none focus:ring-2 focus:ring-art-blue-500 disabled:opacity-60 dark:border-gray-600 dark:text-gray-100 dark:hover:bg-gray-700"
                disabled={applyingActionId !== null}
                aria-busy={applyingActionId === secondary.actionId}
                onClick={() => { void apply(secondary); }}
              >
                {t(secondary.ctaKey ?? 'workspace.cards.continue')}
                {applyingActionId === secondary.actionId && (
                  <span
                    aria-hidden="true"
                    className="inline-block h-4 w-4 motion-safe:animate-spin rounded-full border-2 border-current border-r-transparent"
                  />
                )}
              </button>
            )}
          </>
        )}
        <button
          type="button"
          className="min-h-11 rounded-lg px-4 py-2 font-semibold text-immigo-gray-600 underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-art-blue-500 dark:text-gray-300"
          disabled={applyingActionId !== null}
          onClick={onDismiss}
        >
          {t('workspace.cards.notNow')}
        </button>
      </div>
    </CardFrame>
  );
}
