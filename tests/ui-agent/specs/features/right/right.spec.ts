import { test, expect } from '../../../fixtures/uiTest';
import { dismissDailyBrief, openSubsection, startPracticeMode } from '../../../fixtures/uiActions';
import { getAdminClient } from '../../../seed/seedPersona';

test.describe('feature: right panel', () => {

  test.describe('RGT-04 next-step preview remains visible', () => {
    test.use({ persona: 'P03-struggling' });

    test('RGT-04 preview is readable without hover and the panel does not shift on focus', async ({ page }) => {
      const panel = page.getByTestId('recommended-next-step');
      await expect(panel).toBeVisible({ timeout: 30000 });
      const preview = panel.getByTestId('recommendation-preview');
      await expect(preview).toBeVisible();
      await expect(preview).toContainText(/Saved when you start/i);
      await expect(preview).not.toHaveText(/^\s*$/);

      const previewBox = await preview.boundingBox();
      const panelBox = await panel.boundingBox();
      expect(previewBox).not.toBeNull();
      expect(panelBox).not.toBeNull();
      const cta = panel.getByTestId('recommendation-primary-cta');
      await cta.hover();
      await expect(preview).toBeVisible();
      await cta.focus();
      await expect(preview).toBeVisible();
      const previewAfter = await preview.boundingBox();
      const panelAfter = await panel.boundingBox();
      expect(previewAfter?.x).toBeCloseTo(previewBox!.x, 0);
      expect(previewAfter?.y).toBeCloseTo(previewBox!.y, 0);
      expect(previewAfter?.width).toBeCloseTo(previewBox!.width, 0);
      expect(previewAfter?.height).toBeCloseTo(previewBox!.height, 0);
      expect(panelAfter?.width).toBeCloseTo(panelBox!.width, 0);
      expect(panelAfter?.height).toBeCloseTo(panelBox!.height, 0);
    });
  });

  test.describe('RGT-06 learning profile summary', () => {
    test.use({ persona: 'P02-day0' });

    test('RGT-06 profile rows and account name match user_settings and profile rows', async ({ page, uiSession }) => {
      const db = getAdminClient();
      const { data: settings } = await db
        .from('user_settings')
        .select('learning_motivation, interview_timeframe, self_rated_civics, spoken_english_level')
        .eq('user_id', uiSession.seeded.userId)
        .maybeSingle();
      expect(settings).toBeTruthy();

      const section = page.getByTestId('panel-section-right.learningProfile');
      await expect(section).toBeVisible({ timeout: 30000 });
      if (await section.getAttribute('data-open') === 'false') {
        await section.getByRole('button').first().click();
      }
      const profile = page.getByTestId('learning-profile');
      await expect(profile).toBeVisible({ timeout: 15000 });
      await expect(profile).toContainText('Pass my upcoming interview');
      await expect(profile).toContainText('In 1–3 months');
      await expect(profile).toContainText('Some of them');
      await expect(profile).toContainText('I can hold a conversation');
      await expect(profile.getByRole('button', { name: 'Edit' })).toHaveCount(6);

      const { data: profileRow } = await db
        .from('profiles')
        .select('full_name')
        .eq('id', uiSession.seeded.userId)
        .maybeSingle();
      expect(profileRow?.full_name).toBeTruthy();
      await page.getByRole('button', { name: /open account settings/i }).click();
      const dialog = page.getByRole('dialog').filter({ hasText: /account settings/i }).first();
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog.getByLabel('Full Name')).toHaveValue(String(profileRow!.full_name));
      await dialog.getByRole('button', { name: /close/i }).first().click();
      await expect(dialog).toBeHidden({ timeout: 10000 });
    });
  });

  test.describe('RGT-07 focus areas combobox', () => {
    test.use({ persona: 'P03-struggling' });

    test('RGT-07 adds, limits and removes focus areas and rejects unknown text', async ({ page, uiSession }) => {
      const db = getAdminClient();
      await dismissDailyBrief(page);
      await startPracticeMode(page);
      const goalsSection = page.getByTestId('panel-section-right.learningGoals');
      await expect(goalsSection).toBeVisible({ timeout: 30000 });
      if (await goalsSection.getAttribute('data-open') === 'false') {
        await goalsSection.getByRole('button').first().click();
      }
      await openSubsection(page, 'right.focusAreas');
      const wrapper = page.getByTestId('focus-area-input');
      const input = wrapper.getByRole('combobox');
      await expect(input).toBeVisible({ timeout: 15000 });
      await expect(page.getByText('All focus areas', { exact: true })).toBeVisible();

      await input.fill('zzzz');
      const listbox = page.getByRole('listbox');
      await expect(listbox).toBeVisible();
      await expect(listbox).toContainText('No focus areas found');
      await expect(wrapper.locator('button')).toHaveCount(0);
      const { data: unchanged } = await db
        .from('user_settings')
        .select('learning_goal')
        .eq('user_id', uiSession.seeded.userId)
        .maybeSingle();
      expect(unchanged?.learning_goal).toBe('All focus areas');

      const choose = async (query: string, label: string) => {
        await input.fill(query);
        await listbox.getByRole('button', { name: label, exact: true }).click();
      };
      await choose('Rights', 'Rights and Responsibilities');
      await expect(wrapper.getByRole('button', { name: /remove rights and responsibilities/i })).toBeVisible();
      await expect.poll(async () => {
        const { data } = await db.from('user_settings').select('learning_goal').eq('user_id', uiSession.seeded.userId).maybeSingle();
        return data?.learning_goal ?? null;
      }, { timeout: 15000 }).toBe('Rights and Responsibilities');

      await choose('System', 'System of Government');
      await choose('1800', '1800s');
      await expect(wrapper.getByRole('button')).toHaveCount(3);
      await expect(page.getByText('3 of 3 selected')).toBeVisible();

      await input.fill('Holidays');
      const holidays = listbox.locator('li button').filter({ hasText: 'Holidays' });
      await expect(holidays).toBeDisabled();
      await expect.poll(async () => {
        const { data } = await db.from('user_settings').select('learning_goal').eq('user_id', uiSession.seeded.userId).maybeSingle();
        return data?.learning_goal ?? null;
      }, { timeout: 15000 }).toBe('Rights and Responsibilities; System of Government; 1800s');

      await wrapper.getByRole('button', { name: /remove rights and responsibilities/i }).click();
      await expect(wrapper.getByRole('button')).toHaveCount(2);
      await expect.poll(async () => {
        const { data } = await db.from('user_settings').select('learning_goal').eq('user_id', uiSession.seeded.userId).maybeSingle();
        return data?.learning_goal ?? null;
      }, { timeout: 15000 }).toBe('System of Government; 1800s');
    });
  });

  test.describe('RGT-09 weekly goal change', () => {
    test.use({ persona: 'P04-final-week' });

    test('RGT-09 changing the weekly target persists and changes the next set plan', async ({ page, uiSession }) => {
      const db = getAdminClient();
      const mocks = uiSession.mocks;
      expect(mocks).toBeTruthy();
      const oldPlan = mocks!.expectedSetPlan;
      expect(oldPlan).toBeTruthy();

      await dismissDailyBrief(page);
      await startPracticeMode(page);
      const goalsSection = page.getByTestId('panel-section-right.learningGoals');
      await expect(goalsSection).toBeVisible({ timeout: 30000 });
      if (await goalsSection.getAttribute('data-open') === 'false') {
        await goalsSection.getByRole('button').first().click();
      }
      await openSubsection(page, 'right.weeklyGoal');
      const target = page.getByRole('spinbutton', { name: /questions per week/i });
      await expect(target).toBeVisible({ timeout: 15000 });
      await expect(target).toHaveValue('20');
      await target.fill('70');
      await target.blur();
      await expect.poll(async () => {
        const { data } = await db.from('user_settings').select('weekly_graded_answer_target').eq('user_id', uiSession.seeded.userId).maybeSingle();
        return data?.weekly_graded_answer_target ?? null;
      }, { timeout: 15000 }).toBe(70);

      const nextExpectation = mocks!.refreshExpectation();
      const newPlan = nextExpectation.practiceSetPlan;
      expect(newPlan).toBeTruthy();
      expect(newPlan!.size).not.toBe(oldPlan!.size);

      await page.reload();
      const preview = page.getByTestId('recommendation-preview');
      await expect(preview).toBeVisible({ timeout: 30000 });
      await expect(preview).toContainText(`${newPlan!.size} questions`);
    });
  });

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
