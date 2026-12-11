import type { ComponentType, ReactNode } from 'react';
import { useDirection } from '../../hooks/useDirection';

interface CardFrameProps {
  id: string;
  eyebrow: string;
  title: string;
  dir?: 'ltr' | 'rtl';
  children: ReactNode;
  /** Visual accent tone: 'brief' (art-blue), 'resume' (accent-cyan), 'report' (art-blue-700/neutral). */
  tone?: 'brief' | 'resume' | 'report';
  /** Optional lucide icon rendered beside the eyebrow. */
  icon?: ComponentType<{ size?: number | string; className?: string }>;
  /** Optional dismiss action rendered as an icon button. */
  dismiss?: { label: string; onDismiss: () => void };
  /** Compact variant for mobile banner: title + primary CTA + dismiss, details collapsed. */
  compact?: boolean;
}

const TONE_CLASSES: Record<
  'brief' | 'resume' | 'report',
  { border: string; eyebrow: string; title: string }
> = {
  brief: {
    border: 'border-art-blue-100 dark:border-gray-700',
    eyebrow: 'text-art-blue-700 dark:text-art-blue-200',
    title: 'text-deep-navy dark:text-gray-100',
  },
  resume: {
    border: 'border-accent-cyan-100 dark:border-cyan-500/30',
    eyebrow: 'text-accent-cyan-600 dark:text-accent-cyan-400',
    title: 'text-deep-navy dark:text-gray-100',
  },
  report: {
    border: 'border-art-blue-200 dark:border-gray-600',
    eyebrow: 'text-art-blue-700 dark:text-art-blue-200',
    title: 'text-deep-navy dark:text-white',
  },
};

export function CardFrame({
  id,
  eyebrow,
  title,
  dir,
  children,
  tone = 'brief',
  icon: Icon,
  dismiss,
  compact = false,
}: CardFrameProps): JSX.Element {
  const currentDirection = useDirection();
  const direction = dir ?? currentDirection;
  const toneConfig = TONE_CLASSES[tone] ?? TONE_CLASSES.brief;
  const { border, eyebrow: eyebrowClass, title: titleClass } = toneConfig;

  return (
    <section
      role="region"
      aria-labelledby={`${id}-title`}
      dir={direction}
      className={`mx-auto my-3 flex min-h-0 max-h-full w-full max-w-3xl flex-col rounded-2xl border p-4 shadow-md ${border} bg-star-white dark:bg-gray-800 ${compact ? 'max-sm:my-1 max-sm:p-3' : 'max-sm:min-h-full max-sm:justify-center'}`}
      data-testid={id}
    >
      <div className="flex items-start gap-2 mb-1">
        {Icon && (
          <Icon
            size={16}
            className="shrink-0 text-immigo-gray-500 dark:text-gray-400"
            aria-hidden="true"
          />
        )}
        <p className={`text-xs font-semibold uppercase tracking-wide ${eyebrowClass}`}>
          {eyebrow}
        </p>
      </div>
      <h2 id={`${id}-title`} className={`mt-1 text-base font-bold ${titleClass}`}>
        {title}
      </h2>
      {dismiss && (
        <button
          type="button"
          className="absolute top-3 end-3 min-h-10 min-w-10 rounded-lg p-1.5 text-immigo-gray-500 hover:text-art-red-600 hover:bg-art-red-50 focus:outline-none focus:ring-2 focus:ring-art-blue-500 dark:text-gray-400 dark:hover:text-art-red-400 dark:hover:bg-art-red-900/20"
          aria-label={dismiss.label}
          onClick={dismiss.onDismiss}
        >
          <span className="sr-only">{dismiss.label}</span>
        </button>
      )}
      <div className="mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pb-1 text-sm text-immigo-gray-700 dark:text-gray-200">
        {children}
      </div>
    </section>
  );
}
