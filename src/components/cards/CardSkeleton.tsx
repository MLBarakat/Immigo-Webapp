import type { ReactNode } from 'react';

interface CardSkeletonProps {
  minHeight?: string;
  children?: ReactNode;
}

export function CardSkeleton({
  minHeight = 'h-32',
  children,
}: CardSkeletonProps): JSX.Element {
  return (
    <div
      className={`animate-pulse rounded-2xl border border-art-blue-100 bg-star-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800 ${minHeight}`}
    >
      {children}
    </div>
  );
}
