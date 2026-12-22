import { test, expect } from '../../../fixtures/uiTest';
import { dismissDailyBrief, startPracticeMode } from '../../../fixtures/uiActions';
import { getAdminClient } from '../../../seed/seedPersona';
import { MIC_CONSENT_VERSION } from '../../../../../src/utils/micConsent';

test.describe('feature: settings', () => {
  test.describe('P02 day 0', () => {
    test.use({ persona: 'P02-day0' });

    test('MOD-01 theme, language, font and audio devices persist and reopen saved', async ({ page, uiSession }) => {
      const db = getAdminClient();
      const html = page.locator('html');
      const openSettings = page.getByRole('button', { name: /open application settings/i });
      await expect(openSettings).toBeVisible({ timeout: 30000 });

      await openSettings.click();
      let dialog = page.getByRole('dialog').filter({ hasText: /application settings/i }).first();
      await expect(dialog).toBeVisible({ timeout: 10000 });

      // Theme applies immediately and persists.
      await dialog.getByRole('radio', { name: /^dark$/i }).click();
      await expect.poll(async () => html.evaluate((el) => el.classList.contains('dark'))).toBe(true);
      await expect.poll(async () => {
        const { data } = await db.from('user_settings').select('theme').eq('user_id', uiSession.seeded.userId).maybeSingle();
        return data?.theme ?? null;
      }, { timeout: 15000 }).toBe('dark');

      // Audio devices: wait for enumeration, choose a non-default input device.
      const micSelect = dialog.getByRole('combobox', { name: /^microphone/i });
      await expect(micSelect).toBeVisible();
      await expect.poll(async () => micSelect.locator('option').count(), { timeout: 10000 }).toBeGreaterThan(1);
      const inputValues = await micSelect.locator('option').evaluateAll((options) =>
        options.map((option) => (option as HTMLOptionElement).value).filter((value) => value !== ''),
      );
      expect(inputValues.length).toBeGreaterThan(0);
      const chosenInput = inputValues[0];
      await micSelect.selectOption(chosenInput);
      await expect(micSelect).toHaveValue(chosenInput);
      await expect.poll(async () => {
        const { data } = await db.from('user_settings').select('input_device_id').eq('user_id', uiSession.seeded.userId).maybeSingle();
        return data?.input_device_id ?? null;
      }, { timeout: 15000 }).toBe(chosenInput);

      const speakerSelect = dialog.getByRole('combobox', { name: /^speaker \/ headphones/i });
      await expect(speakerSelect).toBeVisible();
      let chosenOutput: string | null = null;
      if (await speakerSelect.isEnabled()) {
        const outputValues = await speakerSelect.locator('option').evaluateAll((options) =>
          options.map((option) => (option as HTMLOptionElement).value).filter((value) => value !== ''),
        );
        if (outputValues.length > 0) {
          chosenOutput = outputValues[0];
          await speakerSelect.selectOption(chosenOutput);
          await expect.poll(async () => {
            const { data } = await db.from('user_settings').select('output_device_id').eq('user_id', uiSession.seeded.userId).maybeSingle();
            return data?.output_device_id ?? null;
          }, { timeout: 15000 }).toBe(chosenOutput);
        }
      }

      await dialog.getByRole('button', { name: /close settings/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });

      // Reopen shows saved theme and audio selection.
      await openSettings.click();
      dialog = page.getByRole('dialog').filter({ hasText: /application settings/i }).first();
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog.getByRole('radio', { name: /^dark$/i })).toHaveAttribute('aria-checked', 'true');
      await expect(dialog.getByRole('combobox', { name: /^microphone/i })).toHaveValue(chosenInput);
      if (chosenOutput) {
        await expect(dialog.getByRole('combobox', { name: /^speaker \/ headphones/i })).toHaveValue(chosenOutput);
      }
      await dialog.getByRole('button', { name: /close settings/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });

      // Font size via header A+.
      const initialFont = await html.getAttribute('data-font-size');
      await page.getByRole('button', { name: /increase font size/i }).click();
      await expect.poll(async () => html.getAttribute('data-font-size'), { timeout: 10000 }).not.toBe(initialFont);
      const newFont = await html.getAttribute('data-font-size');
      await expect.poll(async () => {
        const { data } = await db.from('user_settings').select('font_size').eq('user_id', uiSession.seeded.userId).maybeSingle();
        return data?.font_size ?? null;
      }, { timeout: 15000 }).toBe(newFont);

      // Language via header selector.
      await page.getByRole('button', { name: /select language/i }).click();
      await page.getByRole('menuitem', { name: /español/i }).click();
      await expect(html).toHaveAttribute('lang', 'es-ES', { timeout: 15000 });
      await expect.poll(async () => {
        const { data } = await db.from('user_settings').select('language').eq('user_id', uiSession.seeded.userId).maybeSingle();
        return data?.language ?? null;
      }, { timeout: 15000 }).toBe('es-ES');

      // Settings survive a reload; audio device stays saved in the database.
      await page.reload();
      await expect(html).toHaveAttribute('lang', 'es-ES', { timeout: 30000 });
      await expect.poll(async () => html.evaluate((el) => el.classList.contains('dark'))).toBe(true);
      expect(await html.getAttribute('data-font-size')).toBe(newFont);
      await expect.poll(async () => {
        const { data } = await db.from('user_settings').select('input_device_id').eq('user_id', uiSession.seeded.userId).maybeSingle();
        return data?.input_device_id ?? null;
      }, { timeout: 15000 }).toBe(chosenInput);
    });

    test('MOD-02 every Account Settings button works and delete stays gated until DELETE then cancelled', async ({ page, uiSession }) => {
      test.setTimeout(180000);
      const db = getAdminClient();
      await dismissDailyBrief(page);
      const openAccount = page.getByRole('button', { name: /open account settings/i });
      await expect(openAccount).toBeVisible({ timeout: 30000 });

      // Profile: edit, save, and close via the desktop X.
      await openAccount.click();
      let dialog = page.getByRole('dialog').filter({ hasText: /account settings/i }).first();
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await dialog.getByLabel('Full Name').fill('UI P02 Updated');
      await dialog.getByLabel('U.S. state').selectOption('CA');
      await dialog.getByRole('button', { name: /save profile/i }).click();
      await expect(dialog.getByRole('status')).toHaveText('Profile saved.', { timeout: 15000 });
      await expect.poll(async () => {
        const { data: profile } = await db.from('profiles').select('full_name').eq('id', uiSession.seeded.userId).maybeSingle();
        const { data: settings } = await db.from('user_settings').select('location_state').eq('user_id', uiSession.seeded.userId).maybeSingle();
        return { name: profile?.full_name ?? null, state: settings?.location_state ?? null };
      }, { timeout: 15000 }).toEqual({ name: 'UI P02 Updated', state: 'CA' });

      // Security: both visibility toggles and both validation states (no password change).
      await dialog.getByRole('button', { name: /security & login/i }).click();
      await expect(dialog.getByRole('heading', { name: 'Security & Login' })).toBeVisible();
      const showPassword = dialog.getByRole('button', { name: 'Show password' });
      await expect(showPassword).toHaveCount(2);
      await showPassword.nth(0).click();
      await expect(dialog.locator('#new-password')).toHaveAttribute('type', 'text');
      await expect(dialog.getByRole('button', { name: 'Hide password' })).toHaveCount(1);
      await dialog.getByRole('button', { name: 'Show password' }).click();
      await expect(dialog.locator('#confirm-password')).toHaveAttribute('type', 'text');
      await expect(dialog.getByRole('button', { name: 'Hide password' })).toHaveCount(2);
      await dialog.locator('#new-password').fill('short');
      await dialog.locator('#confirm-password').fill('short');
      await dialog.getByRole('button', { name: /update password/i }).click();
      await expect(dialog.getByRole('status')).toHaveText('Password must be at least 8 characters.');
      await dialog.locator('#new-password').fill('LongEnough123!');
      await dialog.locator('#confirm-password').fill('Different123!');
      await dialog.getByRole('button', { name: /update password/i }).click();
      await expect(dialog.getByRole('status')).toHaveText('Passwords do not match.');

      // Social connections.
      await dialog.getByRole('button', { name: /social connections/i }).click();
      await expect(dialog.getByRole('heading', { name: 'Social Connections' })).toBeVisible();
      await expect(dialog).toContainText(/sign-in providers are not enabled/i);
      await expect(dialog).toContainText('Unavailable');

      // Delete: gated yes button, then cancel.
      await dialog.getByRole('button', { name: /delete my account/i }).click();
      await expect(dialog.getByRole('heading', { name: 'Delete Account' })).toBeVisible();
      await dialog.getByRole('button', { name: /^delete account$/i }).click();
      await expect(dialog).toContainText(/are you absolutely sure/i);
      const yes = dialog.getByRole('button', { name: /yes, permanently delete/i });
      await expect(yes).toBeDisabled();
      await dialog.getByTestId('delete-confirm-input').fill('DELETE');
      await expect(yes).toBeEnabled();
      await dialog.getByRole('button', { name: /^cancel$/i }).click();
      await expect(dialog.getByRole('button', { name: /^delete account$/i })).toBeVisible();

      // Back to profile, then the Manage Subscription entry point.
      await dialog.getByRole('button', { name: /my profile/i }).click();
      await expect(dialog.getByRole('heading', { name: 'My Profile' })).toBeVisible();
      await dialog.getByRole('button', { name: /manage subscription/i }).click();
      const subscription = page.getByRole('dialog', { name: /manage subscription/i });
      await expect(subscription).toBeVisible({ timeout: 10000 });
      await expect(dialog).toHaveCount(0);
      await subscription.getByRole('button', { name: /close subscription dialog/i }).click();
      await expect(subscription).toHaveCount(0);

      // Desktop X closes Account Settings.
      await openAccount.click();
      dialog = page.getByRole('dialog').filter({ hasText: /account settings/i }).first();
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await dialog.getByRole('button', { name: 'Close settings' }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });

      // Mobile back arrow: open Account Settings from the mobile menu and close it.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole('button', { name: /open menu/i }).click();
      const menu = page.getByRole('dialog', { name: /menu/i });
      await expect(menu).toBeVisible({ timeout: 10000 });
      await menu.getByRole('button', { name: /account settings/i }).first().click();
      dialog = page.getByRole('dialog').filter({ hasText: /account settings/i }).first();
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await dialog.getByRole('button', { name: 'Close settings' }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });
    });

    test('MOD-04 Help & Support modal opens, has a valid mailto link, copies the email and closes', async ({ page, context }) => {
      test.setTimeout(120000);
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      const openHelp = page.getByRole('button', { name: /^help & support$/i });
      await expect(openHelp).toBeVisible({ timeout: 30000 });
      await openHelp.click();
      const dialog = page.getByRole('dialog', { name: /help & support/i });
      await expect(dialog).toBeVisible({ timeout: 10000 });

      const faq = dialog.locator('details');
      await expect(faq).toHaveCount(8);
      await faq.first().locator('summary').click();
      await expect(faq.first()).toHaveAttribute('open', '');

      const mailLink = dialog.getByRole('link', { name: /email support/i });
      await expect(mailLink).toBeVisible();
      const href = await mailLink.getAttribute('href');
      expect(href).toMatch(/^mailto:[^?]+@[^?]+/);
      const supportEmail = href!.slice('mailto:'.length).split('?')[0];
      expect(supportEmail).toContain('@');
      await expect(dialog).toContainText(supportEmail);

      await dialog.getByRole('button', { name: /copy support email/i }).click();
      await expect(dialog.getByRole('button', { name: /support email copied/i })).toBeVisible({ timeout: 10000 });
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied).toBe(supportEmail);

      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden({ timeout: 10000 });
      await openHelp.click();
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await dialog.getByRole('button', { name: /close help and support/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });
    });

    test('MOD-05 Subscription modal shows the current unavailable state with no purchase request', async ({ page }) => {
      test.setTimeout(120000);
      await dismissDailyBrief(page);
      const requests: string[] = [];
      const onRequest = (req: { url: () => string }): void => { requests.push(req.url()); };
      page.on('request', onRequest);
      await page.getByRole('button', { name: /open account settings/i }).click();
      const settings = page.getByRole('dialog').filter({ hasText: /account settings/i }).first();
      await expect(settings).toBeVisible({ timeout: 10000 });
      await settings.getByRole('button', { name: /manage subscription/i }).click();

      const dialog = page.getByRole('dialog', { name: /manage subscription/i });
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).toContainText(/view your current plan/i);
      await expect(dialog).toContainText('Unavailable');
      await expect(dialog.getByRole('button', { name: /purchase|buy|checkout|upgrade/i })).toHaveCount(0);
      await dialog.getByRole('button', { name: /close subscription dialog/i }).click();
      await expect(dialog).toHaveCount(0);
      page.off('request', onRequest);
      expect(requests.filter((url) => /stripe|checkout|purchase|billing/i.test(url))).toEqual([]);
    });

    test('MOD-06 Invite a Friend modal copies the referral link to the clipboard', async ({ page, context }) => {
      test.setTimeout(120000);
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      const openInvite = page.getByRole('button', { name: /^invite a friend$/i });
      await expect(openInvite).toBeVisible({ timeout: 30000 });
      await openInvite.click();
      const dialog = page.getByRole('dialog', { name: /invite a friend/i });
      await expect(dialog).toBeVisible({ timeout: 10000 });
      const linkInput = dialog.getByLabel('Your invite link');
      await expect(linkInput).toBeVisible();
      await expect(linkInput).toHaveAttribute('readonly', '');
      const link = await linkInput.inputValue();
      expect(link).toContain('?ref=');
      expect(link).toMatch(/ref=[A-Z0-9]{4,}/i);

      await dialog.getByRole('button', { name: /^copy link$/i }).first().click();
      await expect(dialog.getByRole('button', { name: /link copied/i }).first()).toBeVisible({ timeout: 10000 });
      await expect.poll(async () => page.evaluate(() => navigator.clipboard.readText()), { timeout: 10000 }).toBe(link);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden({ timeout: 10000 });
    });

    test('MOD-08 microphone consent: decline keeps text mode, accept stores consent', async ({ page, uiSession }) => {
      test.setTimeout(180000);
      const db = getAdminClient();
      await dismissDailyBrief(page);
      await startPracticeMode(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      await page.evaluate(() => {
        navigator.mediaDevices.getUserMedia = () => Promise.reject(
          new DOMException('Permission denied', 'NotAllowedError'),
        );
      });
      const micButton = page.getByTestId('voicehub-mic-button');
      await expect(micButton).toBeEnabled({ timeout: 30000 });
      const consent = page.getByRole('dialog', { name: /microphone & voice/i });

      // Decline: modal closes, consent is not stored, text mode still works.
      await micButton.click();
      await expect(consent).toBeVisible({ timeout: 10000 });
      await consent.getByRole('button', { name: 'Cancel' }).last().click();
      await expect(consent).toHaveCount(0, { timeout: 10000 });
      await expect.poll(async () => {
        const { data } = await db.from('user_settings').select('mic_consent_version').eq('user_id', uiSession.seeded.userId).maybeSingle();
        return data?.mic_consent_version ?? null;
      }, { timeout: 10000 }).toBeNull();
      await expect(input).toBeEnabled();
      await input.fill('Text mode still works after declining voice.');

      // Accept: consent version is stored, modal closes.
      await micButton.click();
      await expect(consent).toBeVisible({ timeout: 10000 });
      await page.getByTestId('mic-consent-accept').click();
      await expect(consent).toHaveCount(0, { timeout: 15000 });
      await expect.poll(async () => {
        const { data } = await db.from('user_settings').select('mic_consent_version').eq('user_id', uiSession.seeded.userId).maybeSingle();
        return data?.mic_consent_version ?? null;
      }, { timeout: 15000 }).toBe(MIC_CONSENT_VERSION);
    });
  });
});

test.describe('feature: legal modals', () => {
  test.describe('P00 anon', () => {
    test.use({ persona: 'P00-anon' });

    test('MOD-07 auth sign-up Terms of Service and Privacy Policy open and close', async ({ page }) => {
      await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 30000 });
      await page.getByRole('button', { name: /^sign up$/i }).click();
      await page.getByRole('button', { name: 'Terms of Service' }).click();
      let dialog = page.getByRole('dialog', { name: 'Terms and Conditions' });
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).not.toHaveText(/^\s*$/);
      await dialog.getByRole('button', { name: /close terms and conditions/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });

      await page.getByRole('button', { name: 'Privacy Policy' }).click();
      dialog = page.getByRole('dialog', { name: 'Privacy Policy' });
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).not.toHaveText(/^\s*$/);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden({ timeout: 10000 });
    });
  });

  test.describe('P02 day 0', () => {
    test.use({ persona: 'P02-day0' });

    test('MOD-07 authenticated footer Terms and Privacy open and close', async ({ page }) => {
      await dismissDailyBrief(page);
      const footer = page.locator('footer');
      await expect(footer).toBeVisible({ timeout: 30000 });
      await footer.getByRole('button', { name: /^terms$/i }).click();
      let dialog = page.getByRole('dialog', { name: 'Terms and Conditions' });
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).not.toHaveText(/^\s*$/);
      await dialog.getByRole('button', { name: /^close$/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });

      await footer.getByRole('button', { name: /^privacy$/i }).click();
      dialog = page.getByRole('dialog', { name: 'Privacy Policy' });
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).not.toHaveText(/^\s*$/);
      await dialog.getByRole('button', { name: /close privacy policy/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });
    });
  });
});
