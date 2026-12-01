// @vitest-environment jsdom
// F-17: protects the one-glyph-per-option invariant from the shared config.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ONBOARDING_ICONS, ONBOARDING_ICON_IDS, OnboardingIcon } from '../icons';
import { ONBOARDING_OPTIONS } from '../optionConfig';

afterEach(() => {
  cleanup();
});

describe('onboarding option icons', () => {
  it('gives every onboarding option exactly one glyph and never reuses an icon', () => {
    for (const option of ONBOARDING_OPTIONS) {
      // An option is either an icon or (age/residency only) a numeric badge, never both or neither.
      expect(Number(option.icon !== undefined) + Number(option.badge !== undefined)).toBe(1);
    }
    const usedIconIds = ONBOARDING_OPTIONS.flatMap((option) => (option.icon === undefined ? [] : [option.icon]));
    expect(ONBOARDING_ICON_IDS).toHaveLength(28);
    expect(new Set(usedIconIds).size).toBe(usedIconIds.length);
    expect(usedIconIds.every((icon) => ONBOARDING_ICON_IDS.includes(icon))).toBe(true);
    expect(ONBOARDING_OPTIONS.filter((option) => option.badge !== undefined)).toHaveLength(3);
  });

  it('renders every registered icon as a decorative local SVG', () => {
    const { container } = render(
      <div>
        {ONBOARDING_ICON_IDS.map((icon) => (
          <OnboardingIcon key={icon} icon={icon} data-testid={`icon-${icon}`} />
        ))}
      </div>,
    );

    expect(Object.keys(ONBOARDING_ICONS)).toHaveLength(ONBOARDING_ICON_IDS.length);
    for (const icon of ONBOARDING_ICON_IDS) {
      const svg = container.querySelector(`[data-testid="icon-${icon}"]`);
      expect(svg?.tagName.toLowerCase()).toBe('svg');
      expect(svg?.getAttribute('aria-hidden')).toBe('true');
    }
  });
});
