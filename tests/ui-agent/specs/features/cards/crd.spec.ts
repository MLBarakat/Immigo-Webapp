import { test, expect } from '../../../fixtures/uiTest';
import { getAdminClient } from '../../../seed/seedPersona';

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
});
