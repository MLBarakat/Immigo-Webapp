import { test, expect } from '../../../fixtures/uiTest';
import { openSubsection } from '../../../fixtures/uiActions';
import { getAdminClient } from '../../../seed/seedPersona';

test.describe('feature: right panel', () => {
  test.describe('RGT-03 secondary options', () => {
    test.use({ persona: 'P03-struggling' });

    test('RGT-03 renders engine secondary options and opens their target UI', async ({ page, uiSession }) => {
      const panel = page.getByTestId('recommended-next-step');
      await expect(panel).toBeVisible({ timeout: 30000 });
      const expectedSecondary = (uiSession.mocks?.expectation.plan.secondary ?? [])
        .filter((action) => typeof action.id === 'string' && typeof action.type === 'string');
      expect(expectedSecondary.length).toBeGreaterThan(0);
      const buttons = panel.getByTestId('recommendation-secondary');
      await expect(buttons).toHaveCount(Math.min(expectedSecondary.length, 2));
      await expect(buttons.first()).toBeEnabled();

      // P03's secondary is set_location_state, which opens Account Settings.
      await buttons.first().click();
      const dialog = page.getByRole('dialog').filter({ hasText: /account settings/i }).first();
      await expect(dialog).toBeVisible({ timeout: 15000 });
    });
  });

  test.describe('RGT-05 learning modes and question bank', () => {
    test.use({ persona: 'P02-day0' });

    test('RGT-05 selecting a mode starts that activity and the question bank selection persists', async ({ page, uiSession }) => {
      const modeInputs = page.locator('input[name="simulation-mode"]');
      await expect(modeInputs).toHaveCount(3, { timeout: 30000 });
      const studyRadio = page.getByRole('radio', { name: /study mode/i });
      await expect(studyRadio).toBeEnabled({ timeout: 30000 });
      await page.locator('label').filter({ hasText: /Study Mode/i }).first().click();
      await expect(studyRadio).toBeChecked({ timeout: 15000 });

      const db = getAdminClient();
      await expect.poll(async () => {
        const { data } = await db
          .from('learning_activities')
          .select('mode')
          .eq('user_id', uiSession.seeded.userId)
          .is('ended_at', null)
          .order('started_at', { ascending: false })
          .limit(1);
        return data?.[0]?.mode ?? null;
      }, { timeout: 15000 }).toBe('study');

      await openSubsection(page, 'right.questionBank');
      const version2008 = page.getByRole('radio', { name: /2008/i });
      await expect(version2008).toHaveCount(1);
      await page.locator('label').filter({ hasText: /2008/i }).first().click();
      await expect(version2008).toBeChecked();
      await expect.poll(async () => {
        const { data } = await db
          .from('user_settings')
          .select('question_bank_test_version')
          .eq('user_id', uiSession.seeded.userId)
          .maybeSingle();
        return data?.question_bank_test_version ?? null;
      }, { timeout: 15000 }).toBe('2008');
    });
  });

  test.describe('RGT-08 weekly goal education', () => {
    test.use({ persona: 'P02-day0' });

    test('RGT-08 shows why, how and today figures from the engine', async ({ page, uiSession }) => {
      const goalsSection = page.getByTestId('panel-section-right.learningGoals');
      await expect(goalsSection).toBeVisible({ timeout: 30000 });
      if (await goalsSection.getAttribute('data-open') === 'false') {
        await goalsSection.getByRole('button').first().click();
      }
      await openSubsection(page, 'right.weeklyGoal');
      const education = page.getByTestId('weekly-goal-education');
      await expect(education).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('weekly-goal-why')).not.toHaveText(/^\s*$/);

      const mocks = uiSession.mocks;
      expect(mocks).toBeTruthy();
      const answered = mocks!.expectation.practiceAnsweredToday;
      const budget = mocks!.expectation.practiceDailyTarget;
      await expect(page.getByTestId('weekly-goal-today')).toContainText(`${answered} of ${budget}`);

      const how = page.getByTestId('weekly-goal-how');
      await expect(how).toBeVisible();
      await how.locator('summary').click();
      await expect(how.locator('summary')).toHaveText(/how this is worked out/i);
      await expect(how).toContainText(/what is left to learn/i);
      await expect(how).toContainText(/your time/i);
      await expect(how).toContainText(/your pace/i);
    });
  });

  test.describe('RGT-10 controls', () => {
    test.use({ persona: 'P02-day0' });

    test('RGT-10 theme, font size and language apply immediately and persist', async ({ page, uiSession }) => {
      const db = getAdminClient();
      const html = page.locator('html');
      await expect(page.getByRole('button', { name: /increase font size/i })).toBeVisible({ timeout: 30000 });

      // Theme via Application Settings.
      await page.getByRole('button', { name: /open application settings/i }).click();
      const dialog = page.getByRole('dialog').filter({ hasText: /application settings/i }).first();
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await dialog.getByRole('radio', { name: /^dark$/i }).click();
      await expect.poll(async () => html.evaluate((el) => el.classList.contains('dark'))).toBe(true);
      await expect.poll(async () => {
        const { data } = await db.from('user_settings').select('theme').eq('user_id', uiSession.seeded.userId).maybeSingle();
        return data?.theme ?? null;
      }, { timeout: 15000 }).toBe('dark');
      await dialog.getByRole('button', { name: /close/i }).first().click();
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

      // All three survive a reload from the saved settings.
      await page.reload();
      await expect(html).toHaveAttribute('lang', 'es-ES', { timeout: 30000 });
      await expect.poll(async () => html.evaluate((el) => el.classList.contains('dark'))).toBe(true);
      expect(await html.getAttribute('data-font-size')).toBe(newFont);
    });
  });
});
