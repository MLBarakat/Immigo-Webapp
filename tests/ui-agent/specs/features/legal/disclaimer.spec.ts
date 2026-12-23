import { test, expect } from '../../../fixtures/uiTest';
import { catalogText } from '../../../fixtures/i18nAssertions';
import { startPracticeMode } from '../../../fixtures/uiActions';

/**
 * LGL-01: the "not affiliated with USCIS, not legal advice" disclaimer is
 * always on screen, in the learner's language, on every main screen. The
 * product gives immigration-related guidance, so losing this line (a layout
 * change, a missing translation, a card covering the footer) is a compliance
 * regression, not a cosmetic one.
 */
const LOCALES = ['en-US', 'es-ES', 'fr-FR', 'ar-SA'] as const;

function disclaimerOf(page: import('@playwright/test').Page) {
  return page.locator('footer').first();
}

for (const locale of LOCALES) {
  test.describe(`feature: legal disclaimer (LGL-01) in ${locale}`, () => {
    test.use({ persona: 'P03-struggling', uiLocale: locale });

    test(`LGL-01 the disclaimer is visible in ${locale} on the workspace, the mode picker and during practice`, async ({ page }) => {
      test.setTimeout(180000);
      const expected = catalogText(locale, 'common', 'footer.disclaimer');
      expect(expected, 'disclaimer exists in the catalog').not.toBe('');
      const footer = disclaimerOf(page);

      // Daily Brief is open over the workspace.
      await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
      await expect(footer).toBeVisible();
      await expect(footer).toContainText(expected);

      // Mode picker, after the brief is dismissed. The close control is the
      // brief's first button in every language.
      const brief = page.getByTestId('daily-brief-card');
      await brief.getByRole('button').first().click();
      await expect(brief).toHaveCount(0);
      await expect(footer).toBeVisible();
      await expect(footer).toContainText(expected);

      // Inside an activity. The shared helper finds the mode by its English
      // name, so this step runs for English only.
      if (locale === 'en-US') {
        await startPracticeMode(page);
        await expect(footer).toBeVisible();
        await expect(footer).toContainText(expected);
      }

      // The footer is not hidden behind or clipped out of the viewport.
      const box = await footer.boundingBox();
      const viewport = page.viewportSize();
      expect(box, 'footer has a box').not.toBeNull();
      expect(box!.height).toBeGreaterThan(8);
      expect(box!.y + box!.height, 'footer inside the viewport').toBeLessThanOrEqual((viewport?.height ?? 0) + 1);
    });
  });
}

test.describe('feature: legal documents (LGL-01) at sign-up', () => {
  test.use({ persona: 'P00-anon' });

  // The disclaimer footer is rendered only inside the signed-in workspace
  // (finding UIF-0017). Until the owner decides, this pins what the auth page
  // does offer: sign-up requires opting in to the Terms and Privacy documents.
  test('LGL-01 sign-up shows the Terms and Privacy links and an unchecked consent box', async ({ page }) => {
    await page.getByRole('button', { name: /sign up/i }).first().click();
    const consent = page.getByRole('checkbox').first();
    await expect(consent).toBeVisible();
    await expect(consent, 'consent is opt-in, not pre-checked').not.toBeChecked();
    await expect(page.getByRole('button', { name: /terms/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /privacy/i }).first()).toBeVisible();

    await page.getByRole('button', { name: /terms/i }).first().click();
    await expect(page.locator('[role="dialog"][aria-modal="true"]').first()).toBeVisible();
  });
});
