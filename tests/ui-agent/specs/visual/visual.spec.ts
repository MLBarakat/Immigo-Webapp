import { test, expect } from '../../fixtures/uiTest';
import type { Page } from '@playwright/test';
import { dismissDailyBrief } from '../../fixtures/uiActions';
import { catalogText } from '../../fixtures/i18nAssertions';

/**
 * VIS-01 screenshot baselines. They are rendered only by the pinned Playwright
 * Docker image (PW_VISUAL_WS); a host browser draws text differently and would
 * fail every comparison. How to run and update them: tests/ui-agent/README.md.
 */
test.beforeAll(() => {
  if (!process.env.PW_VISUAL_WS) {
    throw new Error(
      'Visual baselines must be rendered in the pinned Playwright Docker image. '
      + 'Start it and set PW_VISUAL_WS as described in tests/ui-agent/README.md.',
    );
  }
});

const common = (key: string) => catalogText('en-US', 'common', key);

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  // The footer disclaimer marquee is time driven; hide it rather than mask a
  // moving region.
  await page.addStyleTag({ content: 'footer p { visibility: hidden !important; } *, *::before, *::after { caret-color: transparent !important; }' });
}

const shot = (page: Page, name: string) => expect(page).toHaveScreenshot(name, { animations: 'disabled', fullPage: false });

test.describe('visual: desktop light', () => {
  test.use({ persona: 'P03-struggling', uiTheme: 'light' });

  test('VIS-01 (UI-VISUAL-01 v1) desktop light: daily brief, mode picker, notifications, account settings', async ({ page }) => {
    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
    await settle(page);
    await shot(page, 'desktop-light-daily-brief.png');

    await dismissDailyBrief(page);
    await shot(page, 'desktop-light-mode-picker.png');

    await page.getByRole('button', { name: common('header.openNotifications') }).first().click();
    await expect(page.locator('[role="dialog"][aria-modal="true"]')).toBeVisible();
    await shot(page, 'desktop-light-notifications.png');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: common('header.openAccount') }).click();
    await expect(page.getByRole('button', { name: common('header.signOut') })).toBeVisible();
    await shot(page, 'desktop-light-account-settings.png');
  });
});

test.describe('visual: desktop dark', () => {
  test.use({ persona: 'P03-struggling', uiTheme: 'dark' });

  test('VIS-01 (UI-VISUAL-01 v1) desktop dark: daily brief and mode picker', async ({ page }) => {
    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
    await settle(page);
    await shot(page, 'desktop-dark-daily-brief.png');
    await dismissDailyBrief(page);
    await shot(page, 'desktop-dark-mode-picker.png');
  });
});

test.describe('visual: Arabic dark', () => {
  test.use({ persona: 'P11-arabic', uiTheme: 'dark' });

  test('VIS-01 (UI-VISUAL-01 v1) Arabic dark: daily brief', async ({ page }) => {
    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
    await settle(page);
    await shot(page, 'desktop-arabic-dark-daily-brief.png');
  });
});

test.describe('visual: phone', () => {
  test.use({ persona: 'P03-struggling', uiTheme: 'light', viewport: { width: 390, height: 844 } });

  test('VIS-01 (UI-VISUAL-01 v1) phone light: chat, library and controls', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: 'Workspace navigation' });
    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
    await settle(page);
    await shot(page, 'phone-light-chat-brief.png');

    await nav.getByRole('button', { name: 'Library' }).click();
    await expect(nav.getByRole('button', { name: 'Library' })).toHaveAttribute('aria-current', 'page');
    await shot(page, 'phone-light-library.png');

    await nav.getByRole('button', { name: 'Controls' }).click();
    await expect(page.getByTestId('recommended-next-step')).toBeVisible({ timeout: 30000 });
    await shot(page, 'phone-light-controls.png');
  });
});

test.describe('visual: auth page', () => {
  test.use({ persona: 'P00-anon', uiTheme: 'light' });

  test('VIS-01 (UI-VISUAL-01 v1) desktop light: sign-in and sign-up pages', async ({ page }) => {
    await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 30000 });
    // The auth footer holds the Sign Up link, so only fonts and the caret are settled here.
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: '*, *::before, *::after { caret-color: transparent !important; }' });
    await shot(page, 'desktop-light-auth-sign-in.png');

    await page.getByRole('button', { name: /sign up/i }).first().click();
    await expect(page.getByRole('checkbox').first()).toBeVisible();
    await shot(page, 'desktop-light-auth-sign-up.png');
  });
});
