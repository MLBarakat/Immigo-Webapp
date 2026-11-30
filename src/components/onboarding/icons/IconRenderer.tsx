import type { ReactElement } from 'react';

import type { OnboardingIconId, OnboardingIconProps } from './ids';
import { ONBOARDING_ICONS } from './registry';

export interface OnboardingIconComponentProps extends OnboardingIconProps {
  icon: OnboardingIconId;
}

/** Renders one local icon from the same id used by the shared option config. */
export function OnboardingIcon({ icon, ...props }: OnboardingIconComponentProps): ReactElement {
  const Icon = ONBOARDING_ICONS[icon];
  return <Icon {...props} />;
}
