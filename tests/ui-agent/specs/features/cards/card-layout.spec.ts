import { test, expect } from '../../../fixtures/uiTest';
import type { Locator, Page } from '@playwright/test';
import { expectCardFitsViewport, expectNoHorizontalOverflow } from '../../../fixtures/layoutAssertions';
import { dismissDailyBrief, startPracticeMode } from '../../../fixtures/uiActions';

/**
 * Card layout, Arabic keyboard access, Help popover and input zoom. Ports the
 * user-visible parts of legacy workspace-cards E16, E17, E18, E24, E-D3 and
 * E-A2. Pixel and computed-style detail stays with the unit and visual tiers.
 */
async function focusByKeyboard(page: Page, target: Locator): Promise<void> {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error('The requested control was not reachable with Tab.');
}

async function reachEveryButton(page: Page, card: Locator): Promise<void> {
  const count = await card.getByRole('button').count();
  expect(count).toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    const button = card.getByRole('button').nth(index);
    if (!(await button.isVisible())) continue;
    await focusByKeyboard(page, button);
    await expect(button).toBeFocused();
  }
}

async function openReport(page: Page): Promise<Locator> {
  const brief = page.getByTestId('daily-brief-card');
  const marker = page.getByTestId('mock-exam-review-card');
  await expect(brief.or(marker).first()).toBeVisible({ timeout: 30000 });
  if (await brief.isVisible().catch(() => false)) {
    await brief.getByRole('button', { name: /not now|ليس الآن/i }).first().click();
    await expect(brief).toHaveCount(0);
  }
  await expect(marker).toBeVisible({ timeout: 30000 });
  await marker.getByRole('button').first().click();
  const report = page.getByTestId('interview-report-card');
  await expect(report).toBeVisible({ timeout: 20000 });
  return report;
}

test.describe('feature: card layout and access', () => {
  test.describe('Arabic Daily Brief', () => {
    test.use({ persona: 'P11-arabic' });

    test('CRD-26 the Arabic Brief is RTL and every control is reachable by keyboard', async ({ page }) => {
      test.setTimeout(180000);
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      await expect(brief).toHaveAttribute('dir', 'rtl');
      await reachEveryButton(page, brief);
    });
  });

  test.describe('Arabic unfinished interview', () => {
    test.use({ persona: 'P07-interview-paused', uiLocale: 'ar-SA' });

    test('CRD-27 the Arabic unfinished-interview card is RTL and every control is reachable by keyboard', async ({ page }) => {
      test.setTimeout(180000);
      const card = page.getByTestId('resume-interview-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      await expect(card).toHaveAttribute('dir', 'rtl');
      await reachEveryButton(page, card);
    });
  });

  test.describe('Arabic interview report', () => {
    test.use({ persona: 'P08-interview-done', uiLocale: 'ar-SA' });

    test('CRD-28 the Arabic report is RTL, every control is reachable by keyboard and Escape closes it', async ({ page }) => {
      test.setTimeout(180000);
      const report = await openReport(page);
      await expect(report).toHaveAttribute('dir', 'rtl');
      await reachEveryButton(page, report);
      await page.keyboard.press('Escape');
      await expect(report).toBeHidden();
    });
  });

  test.describe('Arabic phone layout', () => {
    test.use({ persona: 'P03-struggling', uiLocale: 'ar-SA' });

    test('CRD-29 ar-SA at 390 px: the Brief is mirrored, shows the Arabic eyebrow and a formatted date, and does not overflow', async ({ page }) => {
      test.setTimeout(180000);
      await page.setViewportSize({ width: 390, height: 844 });
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      await expect(brief).toHaveAttribute('dir', 'rtl');
      await expectNoHorizontalOverflow(page, 'Arabic phone workspace');
      await expect(brief).not.toContainText(/\d{4}-\d{2}-\d{2}/);
      await expect(brief).toContainText('ملخص يومي');
    });
  });

  const sizes = [
    { width: 1280, height: 720 },
    { width: 390, height: 844 },
    { width: 360, height: 640 },
    { width: 320, height: 844 },
  ];

  test.describe('Daily Brief fit', () => {
    test.use({ persona: 'P03-struggling' });

    test('CRD-30 the Daily Brief fits its stage without overflow at desktop, phone and 320 px', async ({ page }) => {
      test.setTimeout(240000);
      for (const size of sizes) {
        await page.setViewportSize(size);
        await page.reload();
        const brief = page.getByTestId('daily-brief-card');
        await expect(brief).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('card-stage')).toHaveAttribute('data-overflow', 'false');
        await expectCardFitsViewport(brief, `Daily Brief at ${size.width}x${size.height}`);
        await expectNoHorizontalOverflow(page, `Daily Brief at ${size.width}x${size.height}`);
      }
    });
  });

  test.describe('Unfinished interview fit', () => {
    test.use({ persona: 'P07-interview-paused' });

    test('CRD-31 the unfinished-interview card fits its stage without overflow at desktop, phone and 320 px', async ({ page }) => {
      test.setTimeout(240000);
      for (const size of sizes) {
        await page.setViewportSize(size);
        await page.reload();
        const card = page.getByTestId('resume-interview-card');
        await expect(card).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('card-stage')).toHaveAttribute('data-overflow', 'false');
        await expectCardFitsViewport(card, `Resume card at ${size.width}x${size.height}`);
        await expectNoHorizontalOverflow(page, `Resume card at ${size.width}x${size.height}`);
      }
    });
  });

  test.describe('Report fit', () => {
    test.use({ persona: 'P08-interview-done' });

    test('CRD-32 the report stays inside the stage with its Close button visible at desktop, phone and 320 px', async ({ page }) => {
      test.setTimeout(300000);
      for (const size of sizes) {
        await page.setViewportSize(size);
        await page.reload();
        const report = await openReport(page);
        await expect(report.getByRole('button', { name: /close report/i })).toBeVisible();
        const fits = await page.evaluate(() => {
          const stage = document.querySelector('[data-testid="card-stage"]') as HTMLElement | null;
          const card = document.querySelector('[data-testid="interview-report-card"]') as HTMLElement | null;
          if (!stage || !card) return false;
          return card.getBoundingClientRect().height <= stage.getBoundingClientRect().height + 1;
        });
        expect(fits, `report fits the stage at ${size.width}x${size.height}`).toBe(true);
        await expectNoHorizontalOverflow(page, `Report at ${size.width}x${size.height}`);
        await report.getByRole('button', { name: /close report/i }).click();
        await expect(report).toBeHidden();
      }
    });
  });

  test.describe('Help popover and input zoom', () => {
    test.use({ persona: 'P03-struggling' });

    test('CRD-33 the Learning Modes help opens and closes with the keyboard and returns focus to its trigger', async ({ page }) => {
      test.setTimeout(180000);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.reload();
      const help = page.getByRole('button', { name: 'About Learning Modes' });
      await expect(help).toBeVisible({ timeout: 30000 });
      await help.click();
      const popover = page.getByRole('dialog', { name: 'Learning Modes' });
      await expect(popover).toBeVisible();
      await expect(popover).toContainText('Controls how you practice');
      await page.keyboard.press('Escape');
      await expect(popover).toBeHidden();
      await expect(help).toBeFocused();
    });

    test('CRD-34 on a phone the Learning Modes help is a sheet reachable from Controls and Escape closes it', async ({ page }) => {
      test.setTimeout(180000);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload();
      await page.getByRole('navigation', { name: 'Workspace navigation' })
        .getByRole('button', { name: 'Controls', exact: true })
        .click();
      await page.getByRole('button', { name: 'About Learning Modes' }).click();
      const sheet = page.getByRole('dialog', { name: 'Learning Modes' });
      await expect(sheet).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
    });

    test('CRD-35 the phone composer text is at least 16 px so the browser does not zoom, and cards sit above the status island on desktop', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      await dismissDailyBrief(page);
      await startPracticeMode(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(input).toBeVisible();
      await input.fill('mobile zoom check');
      await expect(input).toBeFocused();
      const phone = await page.evaluate(() => ({
        fontSize: Number.parseFloat(getComputedStyle(document.activeElement!).fontSize),
        scale: window.visualViewport?.scale ?? 1,
      }));
      expect(phone.fontSize).toBeGreaterThanOrEqual(16);
      expect(phone.scale).toBe(1);

      await page.setViewportSize({ width: 1280, height: 800 });
      await page.reload();
      await expect(page.getByTestId('card-stage-cardwrap').or(page.getByTestId('centerpanel-input')).first()).toBeVisible({ timeout: 30000 });
      const layers = await page.evaluate(() => {
        const card = document.querySelector('[data-testid="card-stage-cardwrap"]');
        const island = document.querySelector('[data-testid="app-status-island-wrapper"]');
        return {
          card: card ? Number(getComputedStyle(card).zIndex) : null,
          island: island ? Number(getComputedStyle(island).zIndex) : null,
        };
      });
      if (layers.card !== null && layers.island !== null) expect(layers.card).toBeGreaterThan(layers.island);
    });
  });
});
