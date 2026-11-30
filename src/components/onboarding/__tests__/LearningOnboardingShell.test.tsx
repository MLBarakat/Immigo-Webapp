// @vitest-environment jsdom
// F-17 PR-G1: protects the unwired responsive/RTL onboarding layout shell.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import i18n from '../../../i18n';
import { LearningOnboardingShell } from '../LearningOnboardingShell';

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('en-US');
});

describe('LearningOnboardingShell (PR-G1)', () => {
  it('renders the step, header, children and footer in LTR', () => {
    const { container } = render(
      <LearningOnboardingShell
        step={2}
        header={<span>header slot</span>}
        footer={<span>footer slot</span>}
      >
        <p>content slot</p>
      </LearningOnboardingShell>,
    );

    expect(container.querySelector('[dir="ltr"]')).toBeTruthy();
    expect(container.querySelector('[data-onboarding-step="2"]')).toBeTruthy();
    expect(screen.getByText('Step 2 of 3')).toBeTruthy();
    expect(screen.getByText('header slot')).toBeTruthy();
    expect(screen.getByText('content slot')).toBeTruthy();
    expect(screen.getByText('footer slot')).toBeTruthy();
  });

  it('sets RTL when the active locale is Arabic', async () => {
    await i18n.changeLanguage('ar-SA');
    const { container } = render(
      <LearningOnboardingShell step={2} header={<span>header</span>} footer={<span>footer</span>}>
        <p>content</p>
      </LearningOnboardingShell>,
    );

    expect(container.querySelector('[dir="rtl"]')).toBeTruthy();
    expect(screen.getByText(/الخطوة/)).toBeTruthy();
  });

  it('shows decorative artwork without exposing it to assistive technology', () => {
    const { container } = render(
      <LearningOnboardingShell step={1} showHero footer={<span>footer</span>}>
        <p>content</p>
      </LearningOnboardingShell>,
    );

    const decorative = container.querySelectorAll('img[aria-hidden="true"]');
    expect(decorative.length).toBeGreaterThanOrEqual(2);
    for (const image of decorative) {
      expect(image.getAttribute('alt')).toBe('');
    }
  });
});
