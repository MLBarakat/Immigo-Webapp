import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import heroArtwork from '../../assets/onboarding/hero_trim.png';
import waveArtwork from '../../assets/onboarding/wave.png';

// F-17 PR-G1: unwired layout shell for the three onboarding screens. It owns
// only structure, artwork, RTL direction and responsive constraints; the
// dialog semantics and persistence stay with the wiring PR.

export interface LearningOnboardingShellProps {
  step: 1 | 2 | 3;
  titleId?: string;
  header?: ReactNode;
  /** Only step 1 shows the trimmed hero artwork. */
  showHero?: boolean;
  children: ReactNode;
  footer: ReactNode;
}

export function LearningOnboardingShell({
  step,
  titleId,
  header,
  showHero = false,
  children,
  footer,
}: LearningOnboardingShellProps): ReactElement {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.language === 'ar-SA';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      data-onboarding-step={step}
      className="flex h-[100dvh] w-full items-center justify-center bg-gradient-to-b from-sky-50 to-white text-deep-navy dark:from-gray-900 dark:to-gray-950 dark:text-white"
    >
      <div className="relative flex h-full w-full flex-col overflow-hidden md:h-[min(780px,calc(100vh-32px))] md:max-w-[500px] md:rounded-2xl md:shadow-2xl">
        {showHero && (
          <img
            src={heroArtwork}
            alt=""
            aria-hidden="true"
            className="w-full shrink-0 object-cover object-[72%_30%] max-[479px]:hidden md:h-[200px]"
            style={{ height: 'clamp(110px, 26vh, 230px)', maxHeight: 'calc(100vw / 2.2)' }}
          />
        )}

        <div className="min-h-0 flex-1 overflow-y-auto pb-[3.75rem] [mask-image:linear-gradient(to_bottom,black_calc(100%-0.875rem),transparent)]">
          {header && (
            <header className="flex flex-wrap items-center gap-2 px-5 pt-5" aria-labelledby={titleId}>
              {header}
              <span className="ms-auto rounded-full bg-green-700 px-3 py-1 text-sm font-semibold text-white">
                {t('onboarding.step', { current: step, total: 3 })}
              </span>
            </header>
          )}
          <main dir="auto" className="px-5 pb-6 pt-4">
            {children}
          </main>
        </div>

        <footer
          className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-3 border-t border-immigo-gray-200 bg-white/95 px-5 py-3 backdrop-blur dark:border-gray-700 dark:bg-gray-900/95 max-[479px]:hidden"
          style={{ minHeight: 'max(3.4rem, 48px)' }}
        >
          {footer}
        </footer>

        <img
          src={waveArtwork}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-0 w-full max-[479px]:hidden"
        />
      </div>
    </div>
  );
}
