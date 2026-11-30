// @vitest-environment jsdom
// F-17 PR-G1: protects the one-icon-per-option invariant from the shared config.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ONBOARDING_ICONS, ONBOARDING_ICON_IDS, OnboardingIcon } from '../icons';
import { ONBOARDING_OPTIONS } from '../optionConfig';

afterEach(() => {
  cleanup();
});

describe('onboarding option icons (PR-G1)', () => {
  it('uses a unique icon id for every onboarding option', () => {
    const usedIconIds = ONBOARDING_OPTIONS.map((option) => option.icon);
    expect(ONBOARDING_ICON_IDS).toHaveLength(31);
    expect(new Set(usedIconIds).size).toBe(usedIconIds.length);
    expect(usedIconIds.every((icon) => ONBOARDING_ICON_IDS.includes(icon))).toBe(true);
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
