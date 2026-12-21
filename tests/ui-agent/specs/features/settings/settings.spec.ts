import { test, expect } from '../../../fixtures/uiTest';
import { getAdminClient } from '../../../seed/seedPersona';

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
  });
});
