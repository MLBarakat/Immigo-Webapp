import { useTranslation } from 'react-i18next';

/**
 * PR-2 (§3.11, F-5): after "Pause and switch", the interview stays resumable and
 * the notice names the paused attempt. It never starts anything on its own; the
 * Resume button is the only next step.
 */
export function InterviewPausedNotice(props: {
  answered: number | null;
  onResume: () => void;
  onDismiss: () => void;
}): JSX.Element {
  const { t } = useTranslation('conversation');
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
    >
      <span className="min-w-0">
        {props.answered === null
          ? t('workspace.activity.pausedNotice')
          : t('workspace.activity.pausedNoticeAnswered', { count: props.answered })}
      </span>
      <span className="flex items-center gap-1">
        <button
          type="button"
          onClick={props.onResume}
          className="min-h-11 rounded-lg bg-amber-700 px-3 text-sm font-semibold text-white hover:bg-amber-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800"
        >
          {t('workspace.activity.pausedResume')}
        </button>
        <button
          type="button"
          onClick={props.onDismiss}
          aria-label={t('workspace.activity.pausedDismiss')}
          className="min-h-11 min-w-11 rounded-lg px-2 text-sm font-medium hover:bg-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800 dark:hover:bg-amber-900"
        >
          ×
        </button>
      </span>
    </div>
  );
}
