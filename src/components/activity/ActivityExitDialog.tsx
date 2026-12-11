import { useEffect } from 'react';
import { CardActionGrid } from '../cards/CardActionGrid';
import { useFocusTrap } from '../../hooks/useFocusTrap';

export interface ActivityExitDialogProps {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  /** `destructive` only for Exit Interview with answers (§3.4). */
  variant?: 'destructive' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  /** Escape, the backdrop, and the cancel button all mean "Keep going". */
  onCancel: () => void;
}

/**
 * PR-2 §3.4 (F-2, F-4): one modal for all six exit/switch cases.
 * Focus is trapped, Escape keeps going, and the shared CardActionGrid keeps the
 * two buttons equal. Body copy is passed in by the caller so each case owns its
 * wording.
 */
export function ActivityExitDialog({
  title,
  body,
  confirmLabel,
  cancelLabel,
  variant = 'destructive',
  busy = false,
  onConfirm,
  onCancel,
}: ActivityExitDialogProps): JSX.Element {
  const containerRef = useFocusTrap(true);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!busy) onCancel();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);

  return (
    <div
      className="fixed inset-0 z-modal flex items-center justify-center bg-deep-navy/45 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-exit-title"
        aria-describedby="activity-exit-body"
        data-testid="activity-exit-dialog"
        className="w-full max-w-[420px] rounded-2xl bg-star-white p-4 shadow-2xl dark:bg-gray-800"
      >
        <h2 id="activity-exit-title" className="m-0 text-base font-bold text-deep-navy dark:text-gray-100">
          {title}
        </h2>
        <p id="activity-exit-body" className="mt-1.5 text-[13px] leading-relaxed text-immigo-gray-600 dark:text-gray-300">
          {body}
        </p>
        <div className="mt-4">
          <CardActionGrid
            actions={[
              {
                id: 'confirm',
                label: confirmLabel,
                onClick: onConfirm,
                variant,
                disabled: busy,
                busy,
              },
              {
                id: 'cancel',
                label: cancelLabel,
                onClick: onCancel,
                variant: 'tertiary',
                disabled: busy,
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
