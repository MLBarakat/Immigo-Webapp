import type { CSSProperties, ReactNode } from 'react';
import { Button, type ButtonVariant } from '../ui/Button';

/**
 * Plan v4 §6 C-1 + Phase 0A D1: the one action layout every card uses.
 *
 * Actions render in rows of up to three equal columns at every width, so a
 * 3+1 wrap can never happen: actions beyond the third continue in the next
 * row, equal to each other (a single leftover action spans the full row). A
 * single button spans the full width. Buttons are never sized to their
 * content: they share a 44 px minimum height, the same padding, a 12 px radius
 * and centred text that may wrap to two lines. Primary comes first in reading
 * order and mirrors in RTL automatically because the grid follows the document
 * direction.
 */

export type CardActionVariant = ButtonVariant;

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

function splitRows(actions: readonly CardAction[]): CardAction[][] {
  const rows: CardAction[][] = [];
  for (let index = 0; index < actions.length; index += 3) {
    rows.push(actions.slice(index, index + 3));
  }
  return rows;
}

export function CardActionGrid({
  actions,
  className = '',
  singleColumn = false,
}: CardActionGridProps): JSX.Element | null {
  if (actions.length === 0) return null;
  const rows = singleColumn ? [actions.slice()] : splitRows(actions);
  return (
    <div className={`card-action-region space-y-2 ${className}`.trim()}>
      {rows.map((row, rowIndex) => {
        const columns = singleColumn ? 1 : Math.min(row.length, 3);
        const style = singleColumn
          ? undefined
          : ({ '--card-action-count': columns } as CSSProperties);
        return (
          <div
            key={rowIndex}
            data-testid="card-action-grid"
            data-columns={columns}
            className={`card-action-grid ${singleColumn ? '!grid-cols-1' : ''}`.trim()}
            style={style}
          >
            {row.map((action, index) => {
              const variant = action.variant ?? 'tertiary';
              return (
                <Button
                  key={action.id ?? `${rowIndex}-${index}-${typeof action.label === 'string' ? action.label : variant}`}
                  type="button"
                  variant={variant}
                  disabled={action.disabled}
                  busy={action.busy}
                  aria-label={action.ariaLabel}
                  onClick={action.onClick}
                >
                  <span className="min-w-0">{action.label}</span>
                </Button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
