import type { CSSProperties, ReactNode } from 'react';

/**
 * Plan v4 §6 C-1: the one action layout every card uses.
 *
 * One row of up to three equal columns at every width, so a 2+1 wrap can
 * never happen. A single button spans the full width. Buttons are never sized
 * to their content: they share a 44 px minimum height, the same padding, a
 * 12 px radius and centred text that may wrap to two lines. Primary comes
 * first in reading order and mirrors in RTL automatically because the grid
 * follows the document direction.
 */

export type CardActionVariant = 'primary' | 'secondary' | 'tertiary' | 'destructive';

export interface CardAction {
  id?: string;
  label: ReactNode;
  onClick: () => void;
  variant?: CardActionVariant;
  disabled?: boolean;
  busy?: boolean;
  /** Extra accessible text when the label is only an icon. */
  ariaLabel?: string;
}

interface CardActionGridProps {
  actions: readonly CardAction[];
  /** Optional extra classes on the grid (never width rules). */
  className?: string;
  /** Force a single column (used by compact card headers). */
  singleColumn?: boolean;
}

const VARIANT_CLASSES: Record<CardActionVariant, string> = {
  primary: 'bg-art-blue-600 text-star-white hover:bg-art-blue-700 border-transparent',
  secondary: 'bg-star-white text-art-blue-700 border-art-blue-200 hover:bg-art-blue-50 dark:bg-gray-800 dark:text-art-blue-200 dark:border-art-blue-700 dark:hover:bg-gray-700',
  tertiary: 'bg-immigo-gray-100 text-immigo-gray-700 border-immigo-gray-200 hover:bg-immigo-gray-200 dark:bg-gray-700 dark:text-gray-100 dark:border-gray-600 dark:hover:bg-gray-600',
  destructive: 'bg-status-review text-star-white hover:opacity-90 border-transparent',
};

export function CardActionGrid({
  actions,
  className = '',
  singleColumn = false,
}: CardActionGridProps): JSX.Element | null {
  if (actions.length === 0) return null;
  const columns = Math.min(actions.length, 3);
  const style = singleColumn
    ? undefined
    : ({ '--card-action-count': columns } as CSSProperties);
  return (
    <div className={`card-action-region ${className}`.trim()}>
      <div
        data-testid="card-action-grid"
        data-columns={singleColumn ? 1 : columns}
        className={`card-action-grid ${singleColumn ? '!grid-cols-1' : ''}`.trim()}
        style={style}
      >
        {actions.map((action, index) => {
          const variant = action.variant ?? 'tertiary';
          return (
            <button
              key={action.id ?? `${index}-${typeof action.label === 'string' ? action.label : variant}`}
              type="button"
              disabled={action.disabled || action.busy}
              aria-busy={action.busy || undefined}
              aria-label={action.ariaLabel}
              onClick={action.onClick}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-center text-[13px] font-bold leading-tight whitespace-normal break-words focus:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500 disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASSES[variant]}`}
            >
              <span className="min-w-0">{action.label}</span>
              {action.busy && (
                <span
                  aria-hidden="true"
                  className="inline-block h-4 w-4 shrink-0 motion-safe:animate-spin rounded-full border-2 border-current border-r-transparent"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
