import { test, expect } from '../../../fixtures/uiTest';
import type { Locator } from '@playwright/test';
import { catalogText } from '../../../fixtures/i18nAssertions';
import { expectNoHorizontalOverflow } from '../../../fixtures/layoutAssertions';

/**
 * Direction contract scenarios (UI-DIR-01, Phase 4 §8.3).
 * Accessible names come from the shipped Arabic catalogs so a missing
 * translation fails the lookup instead of being duplicated here.
 */

const commonAr = (key: string) => catalogText('ar-SA', 'common', key);
const conversationAr = (key: string) => catalogText('ar-SA', 'conversation', key);

async function expectComputedFlexDirection(
  locator: Locator,
  expected: string,
  label: string,
): Promise<void> {
  await expect
    .poll(async () => locator.evaluate((el) => getComputedStyle(el).flexDirection), {
      message: label,
    })
    .toBe(expected);
}

test.describe('feature: direction', () => {
  test.describe('I18N-04 desktop Arabic direction', () => {
    test.use({ persona: 'P11-arabic', uiLocale: 'ar-SA' });

    test('I18N-04 ar-SA desktop: root stays LTR while composer textarea and panel header row mirror', async ({
      page,
    }) => {
      const html = page.locator('html');
      await expect(html).toHaveAttribute('lang', 'ar-SA');
      await expect(html).toHaveAttribute('dir', 'ltr');
      await expect(
        page.getByRole('button', { name: commonAr('header.openAccount') }),
      ).toBeVisible({ timeout: 30000 });

      // P11 starts on the Arabic Daily Brief with an ended-composer placeholder
      // (chooseStart). Dismiss the card and begin Practice so the real
      // composer textarea is rendered for the direction assertions.
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      await brief
        .getByRole('button', { name: conversationAr('workspace.cards.notNow') })
        .first()
        .click();
      await expect(brief).toHaveCount(0);

      const practiceRow = page.getByTestId('learning-mode-row-practice');
      await expect(practiceRow).toBeVisible({ timeout: 20000 });
      const practiceRadio = practiceRow.getByRole('radio');
      if (!(await practiceRadio.isChecked())) {
        await practiceRow.locator('label').click();
      }
      await page.getByTestId('begin-mode-practice').click();

      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeVisible({ timeout: 30000 });
      await expect(input).toHaveAttribute('dir', 'rtl');
      expect(await input.evaluate((el) => getComputedStyle(el).direction)).toBe('rtl');

      const section = page.getByTestId('panel-section-left.performance');
      await expect(section).toBeVisible({ timeout: 30000 });
      const toggle = section.locator('button[aria-expanded]').first();
      await expect(toggle).toBeVisible();
      await expectComputedFlexDirection(toggle, 'row-reverse', 'panel header row in ar-SA');

      await expectNoHorizontalOverflow(page, 'ar-SA desktop direction');
    });
  });

  test.describe('I18N-05 desktop overlays and isolation', () => {
    test.use({ persona: 'P11-arabic', uiLocale: 'ar-SA' });

    test('I18N-05 ar-SA overlays set dir=rtl and keep machine-readable fields LTR', async ({
      page,
    }) => {
      await expect(
        page.getByRole('button', { name: commonAr('header.openNotifications') }).first(),
      ).toBeVisible({ timeout: 30000 });
      const dialog = page.locator('[role="dialog"][aria-modal="true"]');

      // Notifications drawer.
      await page.getByRole('button', { name: commonAr('header.openNotifications') }).first().click();
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).toHaveAttribute('dir', 'rtl');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);

      // Help & support: message auto, email LTR, dialog RTL.
      await page.getByRole('button', { name: commonAr('help.title') }).first().click();
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).toHaveAttribute('dir', 'rtl');
      await expect(dialog.locator('textarea')).toHaveAttribute('dir', 'auto');
      await expect(dialog.locator('input[type="email"]')).toHaveAttribute('dir', 'ltr');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);

      // Invite friends: share link stays LTR.
      await page.getByRole('button', { name: commonAr('invite.title') }).first().click();
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).toHaveAttribute('dir', 'rtl');
      await expect(dialog.locator('input[readonly]')).toHaveAttribute('dir', 'ltr');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);

      // Application settings.
      await page.getByRole('button', { name: commonAr('header.openSettings') }).click();
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).toHaveAttribute('dir', 'rtl');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);

      // Account settings: outer wrapper sets dir; dialog inherits it; email is LTR.
      await page.getByRole('button', { name: commonAr('header.openAccount') }).click();
      await expect(page.locator('#email')).toBeVisible({ timeout: 10000 });
      const accountDialog = dialog.filter({ has: page.locator('#email') });
      await expect(accountDialog).toBeVisible();
      expect(await accountDialog.evaluate((el) => getComputedStyle(el).direction)).toBe('rtl');
      await expect(accountDialog.locator('#email')).toHaveAttribute('dir', 'ltr');
    });
  });

  test.describe('I18N-06 mobile Arabic direction', () => {
    test.use({
      persona: 'P11-arabic',
      uiLocale: 'ar-SA',
      viewport: { width: 390, height: 844 },
    });

    test('I18N-06 ar-SA phone: tabs reverse icon/text and menu drawer is RTL anchored right', async ({
      page,
    }) => {
      const nav = page.getByRole('navigation', { name: conversationAr('workspace.mobile.navigation') });
      await expect(nav).toBeVisible({ timeout: 30000 });
      const tabs = nav.getByRole('button');
      await expect(tabs).toHaveCount(3);
      for (let index = 0; index < 3; index += 1) {
        await expectComputedFlexDirection(
          tabs.nth(index),
          'row-reverse',
          `mobile tab ${index} row in ar-SA`,
        );
      }

      const openMenu = page.getByRole('button', { name: commonAr('header.openMenu') });
      await expect(openMenu).toBeVisible({ timeout: 30000 });
      await openMenu.click();

      const dialog = page.locator('[role="dialog"][aria-modal="true"]');
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).toHaveAttribute('dir', 'rtl');

      const box = await dialog.boundingBox();
      const viewport = page.viewportSize();
      expect(box, 'menu drawer has a box').toBeTruthy();
      expect(viewport, 'test viewport is set').toBeTruthy();
      if (box && viewport) {
        // RTL anchors the drawer to the right edge; LTR would anchor left.
        expect(Math.abs(box.x + box.width - viewport.width)).toBeLessThanOrEqual(1);
        expect(box.x).toBeGreaterThan(0);
      }
      await expectNoHorizontalOverflow(page, 'ar-SA mobile menu');
    });
  });

  test.describe('I18N-07 anonymous auth language switch', () => {
    test.use({ persona: 'P00-anon' });

    test('I18N-07 switching sign-up to ar-SA keeps root and form fields LTR', async ({ page }) => {
      await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 30000 });
      await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

      await page
        .getByRole('button', { name: catalogText('en-US', 'common', 'auth.signUp') })
        .click();
      const language = page.locator('#language');
      await expect(language).toBeVisible({ timeout: 10000 });
      await language.selectOption('ar-SA');

      const html = page.locator('html');
      await expect(html).toHaveAttribute('lang', 'ar-SA');
      await expect(html).toHaveAttribute('dir', 'ltr');

      for (const selector of ['#full-name', '#email', '#password', '#language']) {
        const field = page.locator(selector);
        await expect(field, `${selector} visible after ar-SA switch`).toBeVisible();
        expect(
          await field.evaluate((el) => getComputedStyle(el).direction),
          `${selector} computed direction`,
        ).toBe('ltr');
      }
    });
  });
});
