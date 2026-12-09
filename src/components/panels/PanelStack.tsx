import { Children, Fragment, type ReactNode } from 'react';

/**
 * The only child of a panel's scroll container (§4.1).
 *
 * Renders truthy children in order and inserts one divider between every two
 * adjacent rendered sections. Hidden children are removed before counting, so
 * they never produce a double or orphan separator, and there is never a
 * separator before the first or after the last section.
 */
export function PanelStack({ children }: { children: ReactNode }): JSX.Element {
  const items = Children.toArray(children);

  return (
    <div data-testid="panel-stack" className="flex flex-col">
      {items.map((child, index) => (
        <Fragment key={index}>
          {index > 0 && (
            <div
              role="separator"
              aria-hidden="true"
              className="my-3 shrink-0 border-t border-immigo-gray-200 dark:border-gray-700"
            />
          )}
          {child}
        </Fragment>
      ))}
    </div>
  );
}
