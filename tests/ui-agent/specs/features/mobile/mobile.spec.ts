import { test, expect } from '../../../fixtures/uiTest';
import { cardScrollMetrics, expectCardFitsViewport } from '../../../fixtures/layoutAssertions';

test.describe('feature: mobile', () => {

  test.describe('HDR-04 mobile menu overlay', () => {
    test.use({ persona: 'P02-day0' });

    test('HDR-04 opens, traps focus, lists every destination and closes', async ({ page }) => {
      const openMenu = page.getByRole('button', { name: /open menu/i });
      await expect(openMenu).toBeVisible({ timeout: 30000 });
      await openMenu.click();
      const dialog = page.getByRole('dialog', { name: /menu/i });
      await expect(dialog).toBeVisible({ timeout: 10000 });
      const labels = [/account settings/i, /application settings/i, /manage subscription/i, /help.*support/i, /invite a friend/i, /logout/i];
      for (const label of labels) {
        const item = dialog.getByRole('button', { name: label }).first();
        await expect(item).toBeVisible();
        await expect(item).toBeEnabled();
      }
      for (let step = 0; step < 12; step += 1) {
        await page.keyboard.press('Tab');
        const activeInside = await dialog.evaluate((node) => node.contains(document.activeElement));
        expect(activeInside).toBe(true);
      }
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden({ timeout: 10000 });

      await openMenu.click();
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await dialog.getByRole('button', { name: /help.*support/i }).first().click();
      await expect(dialog).toBeHidden({ timeout: 10000 });
      await expect(page.getByRole('dialog').filter({ hasText: /help.*support/i }).first()).toBeVisible({ timeout: 10000 });
    });
  });

  test.describe('HDR-09 menu keeps focus when a card steals it', () => {
    test.use({ persona: 'P02-day0' });

    test('HDR-09 focus stolen by the Daily Brief while the menu is open returns to the menu', async ({ page }) => {
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      await page.getByRole('button', { name: /open menu/i }).click();
      const dialog = page.getByRole('dialog', { name: /menu/i });
      await expect(dialog).toBeVisible({ timeout: 10000 });

      // The card stage moves focus to its heading whenever its card changes.
      await page.evaluate(() => {
        document.querySelector<HTMLElement>('[data-card-heading]')?.focus();
      });
      await expect.poll(
        () => dialog.evaluate((node) => node.contains(document.activeElement)),
        { timeout: 5000 },
      ).toBe(true);

      // Tab through every control twice: Logout is reachable and focus never leaves.
      let sawLogout = false;
      for (let step = 0; step < 14; step += 1) {
        await page.keyboard.press('Tab');
        expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
        if (await page.evaluate(() => /logout/i.test(document.activeElement?.textContent ?? ''))) sawLogout = true;
      }
      expect(sawLogout).toBe(true);
    });
  });

  test.describe('RGT-11 mobile Next Step switches to centre', () => {
    test.use({ persona: 'P03-struggling' });

    test('RGT-11 tapping the Next Step CTA on Controls makes Interview the active tab', async ({ page }) => {
      const nav = page.getByRole('navigation', { name: /workspace navigation/i });
      const controls = nav.getByRole('button', { name: /controls/i });
      await expect(controls).toBeVisible({ timeout: 30000 });
      await controls.click();
      await expect(controls).toHaveAttribute('aria-current', 'page');
      const panel = page.getByTestId('recommended-next-step');
      await expect(panel).toBeVisible({ timeout: 30000 });
      const cta = panel.getByTestId('recommendation-primary-cta');
      await expect(cta).toBeEnabled();
      await cta.click();

      const chat = nav.getByRole('button', { name: /chat/i });
      await expect(chat).toHaveAttribute('aria-current', 'page', { timeout: 15000 });
      await expect(controls).not.toHaveAttribute('aria-current', 'page');
      await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
    });
  });

  test.describe('P05 returning learner', () => {
    test.use({ persona: 'P05-returning' });

    test('MOB-04 card stage fits 360x640 and its actions are reachable', async ({ page }) => {
      const card = page.getByTestId('welcome-back-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      await page.setViewportSize({ width: 360, height: 640 });

      const stage = page.getByTestId('card-stage');
      await expect(stage).toBeVisible();
      const stageCard = page.getByTestId('card-stage-card');
      await expect(stageCard).toBeVisible();

      await expect.poll(async () => {
        const metrics = await cardScrollMetrics(stageCard);
        return metrics.scrollHeight <= metrics.clientHeight + 1;
      }, { timeout: 10000 }).toBe(true);
      await expectCardFitsViewport(stageCard, 'card 360x640');

      const actions = card.getByTestId('card-action-grid').first().getByRole('button');
      await expect(actions.first()).toBeVisible({ timeout: 10000 });
      const count = await actions.count();
      for (let index = 0; index < count; index += 1) {
        const action = actions.nth(index);
        await expect(action).toBeEnabled();
        await expect(action).toBeInViewport();
      }
    });
  });
});
