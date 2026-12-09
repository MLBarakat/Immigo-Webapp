import type { ButtonHTMLAttributes, ReactElement, ReactNode, Ref } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import hero780 from '../../assets/onboarding/hero-780.webp';
import hero1170 from '../../assets/onboarding/hero-1170.webp';
import wave780 from '../../assets/onboarding/wave-780.webp';
import wave1170 from '../../assets/onboarding/wave-1170.webp';

// F-17: the layout shared by the three onboarding screens. It owns structure,
// artwork, direction and responsive rules only. Dialog behavior (focus trap,
// Escape, persistence) belongs to WelcomeModal.
//
// Layout rules (design pack v2/v4):
//  - phones: full screen; >= 768px: a centered 500px card on a soft backdrop
//  - the body scrolls and the footer is pinned, so the primary action is always reachable
//  - all sizes are rem-based, so the app's 80-125% font-size setting scales everything
//  - decorative art yields to content on short viewports (height < 480px)
//  - the card stays on a light surface in both themes so the artwork always looks right

const HIDE_ON_SHORT_VIEWPORT = '[@media(max-height:479px)]:hidden';

export interface OnboardingShellProps {
  step: 1 | 2 | 3;
  totalSteps: number;
  dialogRef: Ref<HTMLDivElement>;
  titleId: string;
  dir: 'ltr' | 'rtl';
  /** Header title for steps 2 and 3. Step 1 puts its title in the body. */
  title?: string;
  onBack?: () => void;
  backDisabled?: boolean;
  /** Brand lockup shown above the hero on step 1. */
  brand?: ReactNode;
  showHero?: boolean;
  /** Decorative wave behind the footer. */
  showWave?: boolean;
  children: ReactNode;
  footer: ReactNode;
}

function Hero(): ReactElement {
  return (
    <div
      className={`relative z-[1] h-[clamp(110px,26vh,230px)] max-h-[calc(100vw/2.2)] w-full shrink-0 overflow-hidden bg-gradient-to-b from-[#DCE7F9] via-[#E8F0FB] to-[#F5F8FE] md:h-[200px] md:max-h-none ${HIDE_ON_SHORT_VIEWPORT}`}
    >
      <img
        src={hero780}
        srcSet={`${hero780} 780w, ${hero1170} 1170w`}
        sizes="(min-width: 768px) 500px, 100vw"
        alt=""
        aria-hidden="true"
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover object-[72%_30%]"
      />
      <svg className="absolute inset-x-0 -top-px h-[16%] w-full" viewBox="0 0 390 26" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0H390V8C320 22 250 20 190 12 120 3 60 6 0 16Z" fill="#fff" />
      </svg>
      <svg className="absolute inset-x-0 -bottom-px h-[22%] w-full" viewBox="0 0 390 34" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 22C70 4 140 6 205 14 275 23 330 20 390 6L390 34 0 34Z" fill="#fff" />
      </svg>
    </div>
  );
}

function Wave(): ReactElement {
  return (
    <img
      src={wave780}
      srcSet={`${wave780} 780w, ${wave1170} 1170w`}
      sizes="(min-width: 768px) 500px, 100vw"
      alt=""
      aria-hidden="true"
      decoding="async"
      className={`pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[120px] w-full object-cover object-bottom ${HIDE_ON_SHORT_VIEWPORT}`}
    />
  );
}

export function OnboardingShell({
  step,
  totalSteps,
  dialogRef,
  titleId,
  dir,
  title,
  onBack,
  backDisabled = false,
  brand,
  showHero = false,
  showWave = true,
  children,
  footer,
}: OnboardingShellProps): ReactElement {
  const { t } = useTranslation();

  return (
    <div className="fixed inset-0 z-modal flex items-center justify-center bg-gradient-to-b from-sky-50 to-white dark:from-gray-900 dark:to-gray-950 md:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        dir={dir}
        data-onboarding-step={step}
        className="relative flex h-dvh w-full flex-col overflow-hidden bg-white text-[#131F54] outline-none md:h-[min(780px,calc(100dvh-2rem))] md:max-w-[500px] md:rounded-3xl md:shadow-2xl md:ring-1 md:ring-immigo-gray-200"
      >
        {brand}
        {showHero && <Hero />}

        {title !== undefined && (
          <header className="relative z-[2] flex min-h-[3.4rem] shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1 py-1 pe-4 ps-2">
            <button
              type="button"
              onClick={onBack}
              disabled={backDisabled}
              aria-label={t('onboarding.back')}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#131F54] hover:bg-immigo-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-art-blue-600 disabled:opacity-50"
            >
              <ArrowLeft className="h-6 w-6 rtl:rotate-180" aria-hidden="true" />
            </button>
            <h1
              id={titleId}
              className="min-w-0 flex-1 basis-[11rem] text-balance text-center text-base font-bold leading-tight tracking-tight"
            >
              {title}
            </h1>
            <span className="ms-auto shrink-0 whitespace-nowrap rounded-full bg-green-700 px-2.5 py-1 text-xs font-bold text-white">
              {t('onboarding.step', { current: step, total: totalSteps })}
            </span>
          </header>
        )}

        <div className="relative z-[1] flex min-h-0 flex-1 flex-col overflow-y-auto pb-3.5 [-webkit-mask-image:linear-gradient(#000_calc(100%-14px),transparent)] [mask-image:linear-gradient(#000_calc(100%-14px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {children}
        </div>

        {showWave && <Wave />}

        <div className="relative z-[2] flex shrink-0 flex-col gap-2 px-[1.1rem] pb-[calc(1.4rem+env(safe-area-inset-bottom,0px))] pt-1 [@media(max-height:640px)]:gap-0.5 [@media(max-height:640px)]:pb-[calc(0.8rem+env(safe-area-inset-bottom,0px))]">
          {footer}
        </div>
      </div>
    </div>
  );
}

interface OnboardingButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant: 'primary' | 'secondary';
  withArrow?: boolean;
}

/** The two button styles used by every onboarding step. Targets stay >= 44-48px at every font size. */
export function OnboardingButton({
  variant,
  withArrow = false,
  className = '',
  children,
  type = 'button',
  ...props
}: OnboardingButtonProps): ReactElement {
  const base = 'flex w-full items-center justify-center gap-2.5 rounded-xl px-4 py-2.5 text-center font-bold leading-tight focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-art-blue-600 disabled:cursor-not-allowed';
  const styles = variant === 'primary'
    ? 'min-h-[max(3.4rem,48px)] bg-art-blue-800 text-[1.06rem] text-white shadow-[0_8px_18px_rgba(0,46,138,0.28)] hover:bg-art-blue-700 disabled:bg-[#9DB0D6] disabled:shadow-none'
    : 'min-h-[max(3rem,44px)] bg-[#F1F3F5] text-base font-semibold text-gray-700 hover:bg-[#E7EAEE] disabled:opacity-50 [@media(max-height:640px)]:bg-transparent [@media(max-height:640px)]:underline [@media(max-height:640px)]:underline-offset-4';
  return (
    <button type={type} className={`${base} ${styles} ${className}`} {...props}>
      {children}
      {withArrow && <ArrowRight className="h-[1.35rem] w-[1.35rem] shrink-0 rtl:rotate-180" aria-hidden="true" />}
    </button>
  );
}
