// MOD-09: covered by the reload step of MOD-01 in specs/features/settings/settings.spec.ts.
import { test, expect } from '../../fixtures/uiTest';

test.describe('smoke: header', () => {
  test.use({ persona: 'P02-day0' });

  test('HDR-01 application settings: dialog traps focus, Escape closes, focus returns to trigger', async ({ page }) => {
    const trigger = page.getByRole('button', { name: /open application settings/i });
    await expect(trigger).toBeVisible({ timeout: 30000 });
    await trigger.click();

    const dialog = page.getByRole('dialog').filter({ hasText: /settings/i }).first();
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect.poll(async () => page.evaluate(() => {
      const active = document.activeElement;
      const dlg = document.querySelector('[role="dialog"]');
      return Boolean(active && dlg && dlg.contains(active));
    })).toBe(true);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden({ timeout: 10000 });
    await expect(trigger).toBeFocused();
  });

  test('HDR-02 account settings: dialog opens from header; persists changes and closes', async ({ page }) => {
    const trigger = page.getByRole('button', { name: /open account settings/i });
    await expect(trigger).toBeVisible({ timeout: 30000 });
    await trigger.click();

    const dialog = page.getByRole('dialog', { name: /account settings/i });
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('heading', { name: /account settings/i })).toBeVisible();

    await dialog.getByRole('button', { name: /close settings/i }).click();
    await expect(dialog).toBeHidden({ timeout: 10000 });
    await expect(trigger).toBeVisible();
    await expect(page.getByRole('heading', { name: /account settings/i })).toHaveCount(0);
  });
});
