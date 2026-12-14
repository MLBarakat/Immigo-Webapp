import { Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ActivityInProgressPayload } from '../../utils/cards/cardTypes';
import { CardFrame } from './CardFrame';
import { CardActionGrid } from './CardActionGrid';
import { useDirection } from '../../hooks/useDirection';

interface ActivityInProgressBannerProps {
  payload: ActivityInProgressPayload;
  onContinue: () => void;
  onEnd: () => void;
}

function relativeTimeKey(iso: string): { key: string; count: number } {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 1) return { key: 'workspace.activity.justNow', count: 0 };
  if (minutes < 60) return { key: 'workspace.activity.minutesAgo', count: minutes };
  return { key: 'workspace.activity.hoursAgo', count: Math.floor(minutes / 60) };
}

/**
 * §3.8 (F-6): same-day return to an open Practice/Study activity. There is no
 * close icon: the learner continues or ends the activity.
 */
export function ActivityInProgressBanner({
  payload,
  onContinue,
  onEnd,
}: ActivityInProgressBannerProps): JSX.Element {
  const { t } = useTranslation('conversation');
  const direction = useDirection();
  const modeLabel = t(`workspace.right.${payload.mode}.label`);
  const when = relativeTimeKey(payload.lastActivityAt);
  const whenLabel = when.count > 0 ? t(when.key, { count: when.count }) : t(when.key);
  return (
    <CardFrame
      id="activity-in-progress-card"
      eyebrow={modeLabel}
      title={t('workspace.activity.inProgressTitle', { mode: modeLabel })}
      dir={direction}
      tone="brief"
      icon={Play}
    >
      {payload.focusCategoryIds.length > 0 && (
        <p className="text-xs text-immigo-gray-500 dark:text-gray-400">{payload.focusCategoryIds.join(', ')}</p>
      )}
      <p className="text-[12.5px] text-immigo-gray-600 dark:text-gray-300">
        <b className="text-immigo-gray-700 dark:text-gray-100">
          {t('workspace.activity.sessionAnsweredCount', { count: payload.answered })}
        </b>
        {` · `}
        {t('workspace.activity.lastActivity', { when: whenLabel })}
      </p>
      <CardActionGrid
        actions={[
          {
            id: 'continue',
            label: t('workspace.activity.continueMode', { mode: modeLabel }),
            onClick: onContinue,
            variant: 'primary',
          },
          {
            id: 'end',
            label: t('workspace.activity.endMode', { mode: modeLabel }),
            onClick: onEnd,
            variant: 'tertiary',
          },
        ]}
      />
    </CardFrame>
  );
}
