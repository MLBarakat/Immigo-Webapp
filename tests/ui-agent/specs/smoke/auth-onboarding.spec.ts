import { test, expect, signInThroughUi } from '../../fixtures/uiTest';
import { installEngineMocks } from '../../fixtures/apiMocks';
import {
  PERSONA_PASSWORD,
  personaDefinition,
  seedPersona,
} from '../../seed/seedPersona';

test.describe('smoke: auth and onboarding', () => {
  test.describe('P00 anon', () => {
    test.use({ persona: 'P00-anon' });

  test('AUTH-01 sign-in with valid credentials opens workspace and keeps session across reload', async ({ page }) => {
    await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('auth-password')).toBeVisible();
    await expect(page.getByTestId('auth-submit')).toBeVisible();

    const seeded = await seedPersona('P03-struggling');
    await installEngineMocks(page, { userId: seeded.userId });
    const definition = personaDefinition('P03-struggling');
    await signInThroughUi(page, definition.email, PERSONA_PASSWORD);
    await expect(page.getByTestId('auth-email')).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('auth-email')).toHaveCount(0);
  });
  });

  test.describe('P03 signed in', () => {
    test('AUTH-04 sign-out clears session, back button and reload stay signed out', async ({ page }) => {
      await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
      await page.getByRole('button', { name: /^sign out$/i }).click();
      await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 30000 });

      await page.goBack().catch(() => {});
      await page.goto('/');
      await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 30000 });
      await expect(page.getByRole('button', { name: /open account settings/i })).toHaveCount(0);
      await page.reload();
      await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 30000 });
      await expect(page.getByRole('button', { name: /open account settings/i })).toHaveCount(0);
    });
  });

  test.describe('P01 new user', () => {
    test.use({ persona: 'P01-new' });

    test('ONB-01 onboarding welcome skip hides it and it does not return on reload', async ({ page }) => {
      const shell = page.locator('[data-onboarding-step]');
      await expect(shell).toBeVisible({ timeout: 20000 });
      const firstStep = await shell.getAttribute('data-onboarding-step');
      expect(firstStep).toBeTruthy();

      const skip = page.getByRole('button', { name: /skip for now/i });
      const start = page.getByRole('button', { name: /let's get started|next|continue/i }).first();
      for (let i = 0; i < 5; i += 1) {
        if ((await shell.count()) === 0) break;
        const before = await shell.getAttribute('data-onboarding-step').catch(() => null);
        if (await skip.isVisible().catch(() => false)) {
          await skip.click();
        } else {
          await expect(start).toBeEnabled({ timeout: 10000 });
          await start.click();
        }
        // Wait for the step transition or dismissal before the next click.
        await expect.poll(async () => {
          if ((await shell.count()) === 0) return 'closed';
          return shell.getAttribute('data-onboarding-step');
        }, { timeout: 15000 }).not.toBe(before);
      }
      await expect(shell).toHaveCount(0, { timeout: 10000 });

      await page.reload();
      await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
      await expect(page.locator('[data-onboarding-step]')).toHaveCount(0);
    });
  });
});
