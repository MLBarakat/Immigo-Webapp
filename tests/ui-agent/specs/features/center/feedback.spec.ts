import { test, expect } from '../../../fixtures/uiTest';
import type { Page } from '@playwright/test';
import { getAdminClient } from '../../../seed/seedPersona';
import { catalogText } from '../../../fixtures/i18nAssertions';

const help = (key: string) => catalogText('en-US', 'common', `help.${key}`);

test.describe('feature: send feedback (Help & Support)', () => {
  test.use({ persona: 'P03-struggling' });

  async function openFeedback(page: Page) {
    await page.getByRole('button', { name: help('title') }).first().click();
    const dialog = page.locator('[role="dialog"][aria-modal="true"]');
    await expect(dialog).toBeVisible({ timeout: 10000 });
    return dialog;
  }

  const rows = async (userId: string) => {
    const { data, error } = await getAdminClient().from('feedback').select('*').eq('user_id', userId);
    if (error) throw error;
    return (data ?? []) as Array<Record<string, unknown> & { id: string }>;
  };

  test('CTR-08 Send is blocked until the message is long enough, a bad email is rejected, and nothing is saved', async ({ page, uiSession }) => {
    const dialog = await openFeedback(page);
    const send = dialog.getByRole('button', { name: help('submit') });
    await expect(send).toBeDisabled();

    await dialog.getByLabel(help('messageLabel')).fill('too short');
    await expect(send).toBeDisabled();

    await dialog.getByLabel(help('messageLabel')).fill('This message is long enough to send.');
    await expect(send).toBeEnabled();
    await dialog.getByLabel(help('emailLabel')).fill('not-an-email');
    await send.click();
    // The browser's own email validation stops the form before the app sends
    // anything: the field is invalid, no success state, no saved row.
    await expect(dialog.getByLabel(help('emailLabel'))).toHaveJSProperty('validity.typeMismatch', true);
    await expect(dialog.getByText(help('successTitle'))).toHaveCount(0);
    expect(await rows(uiSession.seeded.userId)).toHaveLength(0);
  });

  test('CTR-08 a valid message is saved with its category, shows a reference, and can be followed by another', async ({ page, uiSession }) => {
    const dialog = await openFeedback(page);
    await dialog.getByRole('radio', { name: help('categoryBug') }).click();
    await expect(dialog.getByRole('radio', { name: help('categoryBug') })).toHaveAttribute('aria-checked', 'true');
    await dialog.getByLabel(help('messageLabel')).fill('The Library panel flickers when I resize the window.');
    await dialog.getByLabel(help('diagnosticsLabel')).uncheck();
    await dialog.getByRole('button', { name: help('submit') }).click();

    await expect(dialog.getByText(help('successTitle'))).toBeVisible({ timeout: 15000 });
    const saved = await rows(uiSession.seeded.userId);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      category: 'bug',
      message: 'The Library panel flickers when I resize the window.',
      include_diagnostics: false,
      user_agent: null,
    });
    await expect(dialog.getByText(`Reference: ${saved[0].id.slice(0, 8).toUpperCase()}`)).toBeVisible();

    await dialog.getByRole('button', { name: help('submitAnother') }).click();
    await expect(dialog.getByLabel(help('messageLabel'))).toHaveValue('');
  });

  test('CTR-08 diagnostics on stores the browser string; a failed save keeps the message and shows an error', async ({ page, uiSession }) => {
    let failNext = true;
    await page.route('**/rest/v1/feedback*', async (route) => {
      if (route.request().method() === 'POST' && failNext) {
        failNext = false;
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'boom' }) });
        return;
      }
      await route.continue();
    });
    const dialog = await openFeedback(page);
    const message = 'Please add a dark theme toggle to the sign in page.';
    await dialog.getByRole('radio', { name: help('categoryFeature') }).click();
    await dialog.getByLabel(help('messageLabel')).fill(message);
    await expect(dialog.getByLabel(help('diagnosticsLabel'))).toBeChecked();
    await dialog.getByRole('button', { name: help('submit') }).click();

    await expect(dialog.getByRole('alert')).toHaveText(help('submitFailed'));
    await expect(dialog.getByLabel(help('messageLabel'))).toHaveValue(message);
    expect(await rows(uiSession.seeded.userId)).toHaveLength(0);

    await dialog.getByRole('button', { name: help('submit') }).click();
    await expect(dialog.getByText(help('successTitle'))).toBeVisible({ timeout: 15000 });
    const saved = await rows(uiSession.seeded.userId);
    expect(saved).toHaveLength(1);
    expect(saved[0].include_diagnostics).toBe(true);
    expect(String(saved[0].user_agent)).toMatch(/Chrome/);
    expect(saved[0].category).toBe('feature');
  });
});
