import { test, expect } from '../../../fixtures/uiTest';
import { dismissDailyBrief } from '../../../fixtures/uiActions';
import { getAdminClient, PERSONA_PASSWORD } from '../../../seed/seedPersona';

/**
 * MOD-03 completes a real deletion against the LOCAL Supabase stack. The hosted
 * `/delete-account` Lambda does not run locally, so the route below stands in
 * for it by deleting the seeded auth user with the local service key (the
 * database cascade is the production behaviour under test). The client flow —
 * error handling, goodbye page, sign-out, rejected credentials — is the product.
 */
test.describe('feature: account deletion', () => {
  test.use({ persona: 'P03-struggling' });

  test('MOD-03 a failed deletion stays signed in and retryable; a successful one shows the goodbye page and removes the account', async ({ page, uiSession }) => {
    test.setTimeout(240000);
    const db = getAdminClient();
    const { userId, email } = uiSession.seeded;
    await dismissDailyBrief(page);

    let calls = 0;
    await page.route('**/delete-account', async (route) => {
      calls += 1;
      if (calls === 1) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Deletion failed upstream' }) });
        return;
      }
      const { error } = await db.auth.admin.deleteUser(userId);
      if (error) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: error.message }) });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ deleted: true }) });
    });

    await page.getByRole('button', { name: /open account settings/i }).click();
    const dialog = page.getByRole('dialog').filter({ hasText: /account settings/i }).first();
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await dialog.getByRole('button', { name: /delete my account/i }).click();
    await dialog.getByRole('button', { name: /^delete account$/i }).click();
    const yes = dialog.getByRole('button', { name: /yes, permanently delete/i });
    await dialog.getByTestId('delete-confirm-input').fill('DELETE');
    await expect(yes).toBeEnabled();

    // Attempt 1 fails: the error is visible, nothing is deleted, the learner stays signed in.
    await yes.click();
    await expect(dialog.getByText(/deletion failed upstream/i)).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('account-deleted-page')).toHaveCount(0);
    expect((await db.auth.admin.getUserById(userId)).data.user?.id).toBe(userId);
    await expect(yes).toBeEnabled();

    // Attempt 2 succeeds: goodbye page immediately, no workspace flash, account gone.
    await yes.click();
    const goodbye = page.getByTestId('account-deleted-page');
    await expect(goodbye).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('centerpanel-input')).toHaveCount(0);
    expect(calls).toBe(2);
    await expect.poll(async () => (await db.auth.admin.getUserById(userId)).data.user, { timeout: 15000 }).toBeNull();
    for (const [table, column] of [['profiles', 'id'], ['user_settings', 'user_id'], ['learning_activities', 'user_id']] as const) {
      const { count } = await db.from(table).select('*', { count: 'exact', head: true }).eq(column, userId);
      expect(count, `${table} rows remaining after deletion`).toBe(0);
    }

    // Back to sign-in: the old credentials are rejected and the form stays.
    await goodbye.getByRole('button', { name: /sign in/i }).click();
    await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('auth-email').fill(email);
    await page.getByTestId('auth-password').fill(PERSONA_PASSWORD);
    await page.getByTestId('auth-submit').click();
    await expect(page.getByTestId('auth-error').or(page.getByRole('alert')).first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('centerpanel-input')).toHaveCount(0);

    // A reload does not bring the goodbye page back or sign the account in.
    await page.reload();
    await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('account-deleted-page')).toHaveCount(0);
  });
});
