import type { SVGProps } from 'react';

// F-17 PR-G1: stable ids shared by the option config, registry and tests.
export const ONBOARDING_ICON_IDS = [
  'footsteps',
  'sparkles',
  'trend',
  'calcheck',
  'capitol',
  'mic',
  'heart',
  'alarm',
  'hourglass',
  'summit',
  'envelope',
  'seed',
  'sprout',
  'potplant',
  'tree',
  'abc',
  'ear',
  'bubbles',
  'globe',
  'folder',
  'newdoc',
  'pencil',
  'help',
  'badge_50_20',
  'badge_55_15',
  'badge_65_20',
  'none',
  'users',
  'gradcap',
  'book',
  'bulb',
] as const;

export type OnboardingIconId = (typeof ONBOARDING_ICON_IDS)[number];
export type OnboardingIconProps = SVGProps<SVGSVGElement>;
