import { test, expect } from '@playwright/test';
import { ensureAuthenticated } from './fixtures/auth';
import percySnapshot from '@percy/playwright';

test.describe('Visual regression', () => {
  test.beforeEach(async ({ context, page }) => {
    await ensureAuthenticated(context, page);
  });

  test('auth page snapshot', async ({ browser }) => {
    // The auth form only renders for a signed-out visitor; the shared storage
    // state is signed in, so this case needs its own empty context.
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    try {
      await page.goto('/auth');
      await expect(page.getByTestId('auth-submit')).toBeVisible({ timeout: 10000 });
      await percySnapshot(page, 'Auth Page');
    } finally {
      await context.close();
    }
  });

  test('workspace default state snapshot', async ({ page }) => {
    await page.goto('/');
    // The workspace shell renders before any activity starts; the header is the
    // stable landmark now that the voice hub only mounts inside an activity.
    await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 20000 });
    await percySnapshot(page, 'Workspace - Default');
  });
});
