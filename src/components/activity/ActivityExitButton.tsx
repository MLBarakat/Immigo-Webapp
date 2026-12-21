import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { SimulationMode } from '../../context/conversationContextTypes';

interface ActivityExitButtonProps {
  mode: SimulationMode;
  disabled?: boolean;
  onExit: () => void;
  /** Plan v4 §6 C-2: interview asked/total or set answered/setSize. */
  progress?: { done: number; total: number } | null;
  buttonRef?: React.RefObject<HTMLButtonElement>;
}

const LABEL_KEYS: Record<SimulationMode, string> = {
  standard: 'workspace.activity.exitInterview',
  practice: 'workspace.activity.exitPractice',
  study: 'workspace.activity.exitStudy',
};

/**
 * PR-C §6 C-2: the "session ring" exit control.
 *
 * A 44 px target with a 30 px rose gradient core and a progress ring around
 * it. The ring is the only visual progress on the composer; its value is
 * exposed through `aria-describedby`, never as a second accessible name. The
 * composer owns visibility, so this control is unmounted when no activity is
 * active and can never be a focus stop.
 */
export function ActivityExitButton({
  mode,
  disabled = false,
  onExit,
  progress = null,
  buttonRef,
}: ActivityExitButtonProps): JSX.Element {
  const { t } = useTranslation('conversation');
  const label = t(LABEL_KEYS[mode]);
  const progressId = useId();
  const total = progress?.total ?? 0;
  const done = progress?.done ?? 0;
  const percent = total > 0
    ? Math.max(0, Math.min(100, Math.round((done / total) * 100)))
    : 0;
  const describedBy = progress && total > 0 ? progressId : undefined;

  return (
    <span className="relative inline-flex" data-testid="activity-exit-wrapper">
      <button
        ref={buttonRef}
        type="button"
        data-testid="activity-exit-button"
        data-progress={percent}
        aria-label={label}
        aria-describedby={describedBy}
        aria-busy={disabled || undefined}
        disabled={disabled}
        onClick={onExit}
        className="group relative flex h-11 w-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-gray-800"
      >
        <span
          aria-hidden="true"
          data-testid="activity-exit-ring"
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            background: total > 0
              ? `conic-gradient(rgb(var(--status-review-600)) ${percent}%, rgb(var(--status-review-300) / 0.28) 0)`
              : 'rgb(var(--status-review-300) / 0.28)',
            WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 4.5px), #000 calc(100% - 4px))',
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 4.5px), #000 calc(100% - 4px))',
          }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-full bg-status-review-300/30 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
        />
        <span
          aria-hidden="true"
          className="relative flex h-[30px] w-[30px] items-center justify-center rounded-full bg-gradient-to-br from-status-review-300 via-status-review-600 to-status-review-700 shadow-[0_8px_16px_-6px_rgba(225,29,72,0.6),inset_0_1px_0_rgba(255,255,255,0.5),inset_0_-2px_4px_rgba(0,0,0,0.12)] "
        >
          <span
            aria-hidden="true"
            data-testid="activity-exit-pulse"
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-status-review-600 motion-safe:animate-exit-ring motion-reduce:hidden"
          />
          {disabled ? (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent motion-reduce:animate-none" />
          ) : (
            <span className="block h-2.5 w-2.5 rounded-[3px] bg-white shadow-sm transition-[border-radius,transform] duration-200 group-hover:scale-110 group-hover:rounded-sm motion-reduce:transition-none" />
          )}
        </span>
      </button>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[calc(100%+8px)] start-0 hidden whitespace-nowrap rounded-full border border-white/70 bg-white/70 px-3 py-1.5 text-xs font-bold text-deep-navy shadow-lg backdrop-blur-xl saturate-150 transition-[opacity,transform] duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100 md:block motion-reduce:transition-none dark:border-white/10 dark:bg-gray-900/70 dark:text-white"
      >
        {label}
      </span>
      {describedBy && (
        <span id={progressId} className="sr-only">
          {mode === 'standard'
            ? t('workspace.activity.exitProgressInterview', { done, total })
            : t('workspace.activity.exitProgressSet', { done, total })}
        </span>
      )}
    </span>
  );
}
