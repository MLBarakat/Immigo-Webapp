import { test, expect } from '../../../fixtures/uiTest';
import { personaDefinition, seedPersona } from '../../../seed/seedPersona';

test.describe('feature: auth', () => {
  test.use({ persona: 'P00-anon' });

  test('AUTH-02 wrong password shows error, stays on form', async ({ page }) => {
    const seeded = await seedPersona('P03-struggling');
    const definition = personaDefinition('P03-struggling');
    const wrongPassword = 'NotTheRightPassword-99!';

    await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 30000 });
    await page.getByTestId('auth-email').fill(seeded.email || definition.email);
    await page.getByTestId('auth-password').fill(wrongPassword);
    await page.getByTestId('auth-submit').click();

    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible({ timeout: 30000 });
    await expect(alert).not.toHaveText(/^\s*$/);

    // Stays on the auth form; the workspace is not reachable.
    await expect(page.getByTestId('auth-email')).toBeVisible();
    await expect(page.getByTestId('auth-password')).toBeVisible();
    await expect(page.getByRole('button', { name: /open account settings/i })).toHaveCount(0);

    // The password is never echoed as readable text or in the error.
    await expect(page.getByTestId('auth-password')).toHaveAttribute('type', 'password');
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain(wrongPassword);
  });
});
