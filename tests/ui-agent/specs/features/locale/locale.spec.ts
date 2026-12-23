import { test, expect } from '../../../fixtures/uiTest';
import type { Page } from '@playwright/test';
import { catalogText, findLeaks, keyRoots, visibleStrings } from '../../../fixtures/i18nAssertions';
import { expectNoHorizontalOverflow } from '../../../fixtures/layoutAssertions';

/**
 * Locale coverage (F-09). Control names come from the shipped catalogs, so a
 * wrong or missing translation fails the lookup instead of being re-typed here.
 */

const LOCALES = ['en-US', 'es-ES', 'fr-FR', 'ar-SA'] as const;
const roots = keyRoots();

const common = (locale: string, key: string) => catalogText(locale, 'common', key);

async function expectNoLeaks(page: Page, label: string): Promise<void> {
  const leaks = findLeaks(await visibleStrings(page), roots);
  expect(leaks, `${label}: untranslated keys or unfilled placeholders on screen`).toEqual([]);
}

/** Wide controls whose text is clipped by the control's own box (ellipsis or hidden overflow). */
async function clippedControls(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const clipped: string[] = [];
    for (const el of Array.from(document.querySelectorAll('button, [role="button"], label, [role="radio"], a'))) {
      const html = el as HTMLElement;
      const rect = html.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const style = getComputedStyle(html);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      const clips = style.textOverflow === 'ellipsis' || style.overflowX === 'hidden';
      if (clips && html.scrollWidth > html.clientWidth + 1 && (html.textContent ?? '').trim()) {
        clipped.push((html.getAttribute('aria-label') || html.textContent || '').trim().slice(0, 60));
      }
    }
    return clipped;
  });
}


for (const locale of LOCALES) {
  test.describe(`feature: locale ${locale}`, () => {
    test.use({ persona: 'P03-struggling', uiLocale: locale });

    test(`I18N-01 ${locale} loads with the right lang attribute and no raw keys on any header surface`, async ({ page }) => {
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await expect(page.getByRole('button', { name: common(locale, 'header.openAccount') })).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
      await expectNoLeaks(page, `${locale} workspace`);

      await page.getByRole('button', { name: common(locale, 'header.openNotifications') }).first().click();
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toBeVisible({ timeout: 10000 });
      await expectNoLeaks(page, `${locale} notifications`);
      await page.keyboard.press('Escape');
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toHaveCount(0);

      await page.getByRole('button', { name: common(locale, 'help.title') }).first().click();
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toBeVisible({ timeout: 10000 });
      await expectNoLeaks(page, `${locale} help`);
      await page.keyboard.press('Escape');
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toHaveCount(0);

      await page.getByRole('button', { name: common(locale, 'invite.title') }).first().click();
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toBeVisible({ timeout: 10000 });
      await expectNoLeaks(page, `${locale} invite`);
      await page.keyboard.press('Escape');
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toHaveCount(0);

      await page.getByRole('button', { name: common(locale, 'header.openSettings') }).click();
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toBeVisible({ timeout: 10000 });
      await expectNoLeaks(page, `${locale} app settings`);
      await page.keyboard.press('Escape');
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toHaveCount(0);

      await page.getByRole('button', { name: common(locale, 'header.openAccount') }).click();
      await expect(page.getByRole('button', { name: common(locale, 'header.signOut') })).toBeVisible();
      await expectNoLeaks(page, `${locale} account settings`);
    });

    test(`I18N-03 ${locale} desktop: no horizontal overflow and no clipped button text`, async ({ page }) => {
      await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
      await expectNoHorizontalOverflow(page, `${locale} desktop workspace`);
      expect(await clippedControls(page), `${locale} desktop clipped controls`).toEqual([]);
    });
  });

  test.describe(`feature: locale ${locale} on a phone`, () => {
    test.use({ persona: 'P03-struggling', uiLocale: locale, viewport: { width: 390, height: 844 } });

    test(`I18N-01/03 ${locale} phone: no raw keys, no overflow, no clipped button text`, async ({ page }) => {
      await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
      await expectNoLeaks(page, `${locale} phone workspace`);
      await expectNoHorizontalOverflow(page, `${locale} phone workspace`);
      expect(await clippedControls(page), `${locale} phone clipped controls`).toEqual([]);
    });
  });
}

test.describe('feature: Arabic direction', () => {
  test.use({ persona: 'P11-arabic' });

  test('I18N-02 Arabic is ar-SA (never ar-AR) and direction-sensitive surfaces render RTL', async ({ page }) => {
    const html = page.locator('html');
    await expect(html).toHaveAttribute('lang', 'ar-SA');
    expect(await html.getAttribute('lang')).not.toBe('ar-AR');
    await expect(page.getByRole('button', { name: common('ar-SA', 'header.openAccount') })).toBeVisible({ timeout: 30000 });

    // Application settings is a dialog that sets its own direction.
    await page.getByRole('button', { name: common('ar-SA', 'header.openSettings') }).click();
    const dialog = page.locator('[role="dialog"][aria-modal="true"]');
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(dialog).toHaveAttribute('dir', 'rtl');
    await page.keyboard.press('Escape');
    await expect(page.locator('[role="dialog"][aria-modal="true"]')).toHaveCount(0);

    // Account settings sets its own direction on its container.
    await page.getByRole('button', { name: common('ar-SA', 'header.openAccount') }).click();
    await expect(page.locator('[dir="rtl"]').first()).toBeVisible({ timeout: 10000 });
  });

  test('I18N-02 the root document direction in Arabic is the documented product choice', async ({ page }) => {
    // src/i18n/index.ts keeps the three-panel shell LTR on purpose and lets
    // components opt into RTL. This pins that choice so a change is deliberate.
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  });
});
