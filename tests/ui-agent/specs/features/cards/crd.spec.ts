import { test, expect } from '../../../fixtures/uiTest';
import { sendTextAnswer, startPracticeMode, startStandardInterview } from '../../../fixtures/uiActions';
import { getAdminClient } from '../../../seed/seedPersona';

async function dismissDailyBrief(page: import('@playwright/test').Page): Promise<void> {
  const brief = page.getByTestId('daily-brief-card');
  await expect(brief).toBeVisible({ timeout: 30000 });
  await brief.getByRole('button', { name: /not now/i }).first().click();
  await expect(brief).toHaveCount(0);
}

test.describe('feature: cards (CRD)', () => {
  test.describe('P03 struggling learner', () => {
    test.use({ persona: 'P03-struggling' });

    test('CRD-03 Daily Brief shows yesterday strip, priorities, metrics, come-back', async ({ page, uiSession }) => {
      const card = page.getByTestId('daily-brief-card');
      await expect(card).toBeVisible({ timeout: 30000 });

      // Yesterday strip: P03 has a report for 2026-12-13 (1 correct, 3 incorrect → 4 answered).
      const yesterday = page.getByTestId('brief-yesterday');
      await expect(yesterday).toBeVisible({ timeout: 15000 });
      await expect(yesterday).toContainText('Practice · 4 answered · 1 correct');

      // Metrics reflect seeded weekly progress.
      await expect(page.getByTestId('brief-metrics')).toBeVisible();

      // Priorities: P03 has weak categories with due items.
      await expect(page.getByTestId('brief-priorities')).toBeVisible();

      // Come-back line when the engine provides one.
      if (uiSession.mocks?.expectation.comeBack) {
        await expect(page.getByTestId('brief-come-back')).toBeVisible();
      }

      // Sanity: the report row exists in the DB.
      const db = getAdminClient();
      await expect.poll(async () => {
        const { data } = await db
          .from('daily_progress_reports')
          .select('date')
          .eq('user_id', uiSession.seeded.userId)
          .limit(1);
        return data?.[0]?.date ?? null;
      }, { timeout: 15000 }).toBeTruthy();
    });
  });

  test.describe('P02 day 0', () => {
    test.use({ persona: 'P02-day0' });

    test('CRD-07 Interview Not Started card starts an interview row', async ({ page, uiSession }) => {
      await dismissDailyBrief(page);
      await startStandardInterview(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      await expect(page.getByTestId('activity-exit-button')).toBeVisible({ timeout: 10000 });

      await page.getByTestId('activity-exit-button').click();
      const dialog = page.getByTestId('activity-exit-dialog');
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).toContainText(/hasn't started yet/i);
      await dialog.getByRole('button', { name: /^exit$/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });

      const card = page.getByTestId('interview-not-started-card');
      await expect(card).toBeVisible({ timeout: 20000 });
      await card.getByRole('button', { name: /^start interview$/i }).click();
      await expect(card).toBeHidden({ timeout: 20000 });
      await expect(input).toBeEnabled({ timeout: 30000 });

      const db = getAdminClient();
      await expect.poll(async () => {
        const { data } = await db
          .from('mock_exams')
          .select('status')
          .eq('user_id', uiSession.seeded.userId)
          .order('created_at', { ascending: false })
          .limit(1);
        return data?.[0]?.status ?? null;
      }, { timeout: 15000 }).toBe('in_progress');
    });
  });

  test.describe('P09 budget met', () => {
    test.use({ persona: 'P09-budget-met' });

    test('CRD-11 Session summary recommends the bonus set first and keeps Finish for today', async ({ page, uiSession }) => {
      const setPlan = uiSession.mocks?.expectedSetPlan;
      expect(setPlan).toBeTruthy();
      expect(setPlan!.kind).toBe('bonus');
      const size = setPlan!.size;
      expect(size).toBeGreaterThan(0);

      await dismissDailyBrief(page);
      await startPracticeMode(page);
      for (let i = 1; i <= size; i += 1) {
        await sendTextAnswer(page, `Bonus brief answer ${i}`);
        if (i < size) {
          await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 20000 });
        }
      }
      const summary = page.getByTestId('session-summary-card');
      await expect(summary).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('summary-recommended')).toContainText(/bonus set/i);
      const grid = summary.getByTestId('card-action-grid').first();
      await expect(grid.getByRole('button').first()).toHaveText(/bonus set/i);
      await expect(summary.getByRole('button', { name: /finish for today/i })).toBeVisible();
    });
  });

  test.describe('P05 returning learner', () => {
    test.use({ persona: 'P05-returning' });

    test('CRD-13 action buttons have equal width and at least 44px touch targets on mobile', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const brief = page.getByTestId('welcome-back-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      const grid = brief.getByTestId('card-action-grid').first();
      const buttons = grid.getByRole('button');
      await expect(buttons.first()).toBeVisible({ timeout: 10000 });

      await expect.poll(async () => {
        const boxes = await buttons.evaluateAll((elements) => elements.map((element) => {
          const rect = element.getBoundingClientRect();
          return { width: rect.width, height: rect.height };
        }));
        if (boxes.length < 2) return false;
        const widths = boxes.map((box) => box.width);
        return Math.max(...widths) - Math.min(...widths) <= 1
          && boxes.every((box) => box.width >= 44 && box.height >= 44);
      }, { timeout: 10000 }).toBe(true);
    });
  });
});
