import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import ImmigoLogo from '../../assets/immigo_logo.svg';
import { ImmiGOLabel } from '../ImmiGOLabel';
import { OnboardingIcon } from './icons';
import { WELCOME_BENEFITS } from './optionConfig';

// F-17: Step 1. Server-independent and stateless; the footer action lives in the modal.

/** Logo lockup shown above the hero. The brand wordmark never mirrors, so it stays LTR in RTL locales. */
export function WelcomeBrand(): ReactElement {
  return (
    <div dir="ltr" className="relative z-[2] flex shrink-0 items-center justify-center gap-2.5 pb-2 pt-4" aria-hidden="true">
      <img src={ImmigoLogo} alt="" className="h-[2.9rem] w-auto" />
      <ImmiGOLabel className="flex select-none items-baseline font-sans text-[2.35rem] font-extrabold leading-none tracking-tight" />
    </div>
  );
}

export function WelcomeStep({ titleId }: { titleId: string }): ReactElement {
  const { t } = useTranslation();
  return (
    <div className="my-auto px-6 pb-9 pt-4 text-center">
      <h1 id={titleId} className="text-[1.8rem] font-extrabold leading-[1.15] tracking-tight">
        {t('onboarding.welcome.title')}
      </h1>
      <p className="mx-auto mt-2.5 max-w-[21rem] text-[1.1rem] font-medium leading-[1.42] text-[#1F2A5C]">
        {t('onboarding.welcome.lead')}
      </p>
      <ul className="mx-auto mt-5 inline-flex flex-col gap-3 text-start">
        {WELCOME_BENEFITS.map((benefit) => (
          <li key={benefit.value} className="flex items-center gap-3 text-[1.03rem] font-semibold leading-snug text-[#1F2A5C]">
            <span className="grid h-[1.85rem] w-[1.85rem] shrink-0 place-items-center rounded-full bg-green-600 text-white">
              <OnboardingIcon icon={benefit.icon} className="h-[1.2rem] w-[1.2rem]" />
            </span>
            {t(benefit.labelKey)}
          </li>
        ))}
      </ul>
    </div>
  );
}
