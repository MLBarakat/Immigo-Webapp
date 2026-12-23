import type { ReactNode } from 'react';

interface CardSkeletonProps {
  minHeight?: string;
  testId?: string;
  /** Announced to assistive technology while the content loads. */
  label?: string;
  children?: ReactNode;
}

export function CardSkeleton({
  minHeight = 'h-32',
  testId,
  label,
  children,
}: CardSkeletonProps): JSX.Element {
  return (
    <div
      data-testid={testId}
      role={label ? 'status' : undefined}
      aria-busy={label ? true : undefined}
      aria-label={label}
      className={`animate-pulse rounded-2xl border border-art-blue-100 bg-star-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800 ${minHeight}`}
    >
      {children}
    </div>
  );
}
