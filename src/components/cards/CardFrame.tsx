import { useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDirection } from '../../hooks/useDirection';
import { useCardStageState } from './cardStageContext';

interface CardFrameProps {
  id: string;
  eyebrow?: string;
  title: string;
  /** Hidden at tier 2, when the stage is very tight. */
  subtitle?: string;
  dir?: 'ltr' | 'rtl';
  children: ReactNode;
  /** Extra content behind the stage Details view. */
  details?: ReactNode;
  /** Fixed action row below the body; it never scrolls or hides. */
  footer?: ReactNode;
  /** Visual accent tone: 'brief' (art-blue), 'resume' (accent-cyan), 'report' (art-blue-700/neutral). */
  tone?: 'brief' | 'resume' | 'report';
  /** Optional lucide icon rendered in the card header. */
  icon?: ComponentType<{ size?: number | string; className?: string }>;
  /** Optional dismiss action rendered as an icon button. */
  dismiss?: { label: string; onDismiss: () => void };
}

const TONE_CLASSES: Record<
  'brief' | 'resume' | 'report',
  { border: string; eyebrow: string; title: string; icon: string }
> = {
  brief: {
    border: 'border-art-blue-100 dark:border-gray-700',
    eyebrow: 'text-art-blue-700 dark:text-art-blue-200',
    title: 'text-deep-navy dark:text-gray-100',
    icon: 'bg-art-blue-100 text-art-blue-700 dark:bg-art-blue-900/50 dark:text-art-blue-200',
  },
  resume: {
    border: 'border-accent-cyan-100 dark:border-cyan-500/30',
    eyebrow: 'text-accent-cyan-600 dark:text-accent-cyan-400',
    title: 'text-deep-navy dark:text-gray-100',
    icon: 'bg-accent-cyan-50 text-accent-cyan-700 dark:bg-accent-cyan-900/40 dark:text-accent-cyan-200',
  },
  report: {
    border: 'border-art-blue-200 dark:border-gray-600',
    eyebrow: 'text-art-blue-700 dark:text-art-blue-200',
    title: 'text-deep-navy dark:text-white',
    icon: 'bg-immigo-gray-100 text-immigo-gray-600 dark:bg-gray-700 dark:text-gray-300',
  },
};

/**
 * Plan v4 §6 C-1/C-3: the one card shell for every event card.
 *
 * The stage supplies the content tier: tier 1 hides `data-p="3"` content and
 * tier 2 also hides `data-p="2"` content and the subtitle. A card that still
 * overflows at tier 2 offers a Details view that swaps the body instead of
 * growing it (`details` prop), except the Interview Report, whose body scrolls
 * by owner decision D-7 and does not use this shell yet.
 */
export function CardFrame({
  id,
  eyebrow,
  title,
  subtitle,
  dir,
  children,
  details,
  footer,
  tone = 'brief',
  icon: Icon,
  dismiss,
}: CardFrameProps): JSX.Element {
  const { t } = useTranslation('conversation');
  const currentDirection = useDirection();
  const direction = dir ?? currentDirection;
  const { tier, scrollAllowed } = useCardStageState();
  // The open Details view is tied to the card identity and the live tier:
  // changing either returns to the main body without an effect.
  const detailsKey = `${id}:${tier}`;
  const [openDetailsKey, setOpenDetailsKey] = useState<string | null>(null);
  const view = openDetailsKey === detailsKey ? 'details' : 'main';
  const toneConfig = TONE_CLASSES[tone] ?? TONE_CLASSES.brief;
  const { border, eyebrow: eyebrowClass, title: titleClass, icon: iconClass } = toneConfig;
  const compact = tier === 2;
  const showDetails = Boolean(details) && tier > 0;
  const setView = (next: 'main' | 'details') => {
    setOpenDetailsKey(next === 'details' ? detailsKey : null);
  };

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby={`${id}-title`}
      dir={direction}
      data-testid={id}
      data-card-tier={tier}
      data-card-view={view}
      className={`relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded-2xl border bg-star-white shadow-xl dark:bg-gray-800 ${border}`}
    >
      <header className={`flex flex-none items-start gap-2.5 ${compact ? 'px-3 pt-3' : 'px-4 pt-4'} ${compact ? 'pb-0' : 'pb-1'}`}>
        {Icon && (
          <span
            className={`mt-0.5 flex shrink-0 items-center justify-center rounded-xl ${compact ? 'h-8 w-8' : 'h-9 w-9'} ${iconClass}`}
            aria-hidden="true"
          >
            <Icon size={compact ? 18 : 20} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {eyebrow && (
            <p className={`text-[10.5px] font-bold uppercase tracking-wide ${eyebrowClass}`}>
              {eyebrow}
            </p>
          )}
          <h2
            id={`${id}-title`}
            data-card-heading
            tabIndex={-1}
            className={`${compact ? 'text-[15px]' : 'text-base'} font-bold leading-tight outline-none ${titleClass}`}
          >
            {title}
          </h2>
          {subtitle && !compact && (
            <p className="mt-0.5 text-[12px] leading-snug text-immigo-gray-600 dark:text-gray-300">
              {subtitle}
            </p>
          )}
        </div>
        {dismiss && (
          <button
            type="button"
            className="-me-1 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-immigo-gray-500 transition-colors hover:bg-art-red-50 hover:text-art-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500 dark:text-gray-400 dark:hover:bg-art-red-900/20 dark:hover:text-art-red-300"
            aria-label={dismiss.label}
            title={dismiss.label}
            onClick={dismiss.onDismiss}
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </header>

      <div
        data-testid={`${id}-body`}
        className={`min-h-0 flex-1 space-y-2.5 ${scrollAllowed ? 'overflow-y-auto overscroll-contain' : 'overflow-hidden'} ${
          compact ? 'px-3 py-1.5' : 'px-4 py-2'
        } text-sm text-immigo-gray-700 dark:text-gray-200`}
      >
        {view === 'details' && details ? details : children}
      </div>

      {showDetails && (
        <div className={`flex flex-none ${compact ? 'px-3' : 'px-4'} pb-1`}>
          <button
            type="button"
            onClick={() => setView(view === 'details' ? 'main' : 'details')}
            aria-expanded={view === 'details'}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-[12.5px] font-bold text-art-blue-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500 dark:text-art-blue-200"
          >
            {view === 'details' ? (
              <>
                <ArrowLeft size={14} aria-hidden="true" />
                {t('workspace.cards.frameBack')}
              </>
            ) : t('workspace.cards.details')}
          </button>
        </div>
      )}

      {footer && (
        <div className={`flex flex-none flex-col gap-2 ${compact ? 'px-3 pb-3 pt-1' : 'px-4 pb-4 pt-1.5'}`}>
          {footer}
        </div>
      )}
    </section>
  );
}
