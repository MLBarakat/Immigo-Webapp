import type { ReactElement } from 'react';

import { OnboardingIcon } from './icons';
import type { OnboardingOption } from './optionConfig';

// F-17: renders the one glyph an option owns. Icons are decorative SVGs; the age and
// residency badges are real LTR text so assistive tech reads "65/20" and RTL layouts
// never reverse the digits.

const BADGE_SHAPES = {
  rounded: 'rounded-lg',
  pill: 'rounded-full',
  hex: '[clip-path:polygon(12%_0,88%_0,100%_50%,88%_100%,12%_100%,0_50%)]',
} as const;

interface OptionGlyphProps {
  option: Pick<OnboardingOption, 'icon' | 'badge' | 'badgeShape'>;
  /** Tailwind size classes for the icon variant. */
  iconClassName?: string;
}

export function OptionGlyph({ option, iconClassName = 'h-[1.5rem] w-[1.5rem]' }: OptionGlyphProps): ReactElement | null {
  if (option.badge !== undefined) {
    return (
      <span
        dir="ltr"
        className={`grid h-[2.1rem] min-w-[3.3rem] shrink-0 place-items-center bg-art-blue-800 px-1.5 text-[0.82rem] font-extrabold tracking-tight text-white ${BADGE_SHAPES[option.badgeShape ?? 'rounded']}`}
      >
        {option.badge}
      </span>
    );
  }
  if (option.icon === undefined) return null;
  return <OnboardingIcon icon={option.icon} className={iconClassName} />;
}
