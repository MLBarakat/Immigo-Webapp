import type { ReactNode } from 'react';

interface CardFrameProps {
  id: string;
  eyebrow: string;
  title: string;
  dir: 'ltr' | 'rtl';
  children: ReactNode;
}

export function CardFrame({ id, eyebrow, title, dir, children }: CardFrameProps): JSX.Element {
  return (
    <section
      role="region"
      aria-labelledby={`${id}-title`}
      dir={dir}
      className="mx-4 my-3 rounded-2xl border border-art-blue-100 bg-star-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800 sm:mx-6"
      data-testid={id}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-art-blue-700 dark:text-art-blue-200">
        {eyebrow}
      </p>
      <h2
        id={`${id}-title`}
        className="mt-1 text-base font-bold text-deep-navy dark:text-gray-100"
      >
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-sm text-immigo-gray-700 dark:text-gray-200">
        {children}
      </div>
    </section>
  );
}
