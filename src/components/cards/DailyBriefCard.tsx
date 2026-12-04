import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { analytics } from '../../analytics';
import type { RecommendationMessageAction } from '../../context/conversationContextTypes';
import type { DailyBriefPayload } from '../../utils/cards/cardTypes';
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
}


export function DailyBriefCard({
  payload,
  accountDate,
  onApply,
  onStartStandard,
  onDismiss,
  compact = false,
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
      <CardActions
        primary={payload.engineMode === 'off' ? startStandardAction : primaryAction}
        secondary={payload.engineMode === 'off' ? undefined : secondaryAction}
        dismiss={dismissAction}
        dir={direction}
      />
    </CardFrame>
  );
}
