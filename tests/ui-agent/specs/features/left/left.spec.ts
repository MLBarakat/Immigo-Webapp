import { test, expect } from '../../../fixtures/uiTest';
import { openSubsection } from '../../../fixtures/uiActions';
import { getAdminClient } from '../../../seed/seedPersona';

test.describe('feature: left panel', () => {
  test.describe('LFT-02 activity calendar', () => {
    test.describe('P10 very active', () => {
      test.use({ persona: 'P10-very-active' });

      test('LFT-02 marks seeded active days and shows the streak', async ({ page, uiSession }) => {
        await openSubsection(page, 'left.progress');
        const grid = page.getByTestId('activity-calendar-grid');
        await expect(grid).toBeVisible({ timeout: 30000 });

        const db = getAdminClient();
        const { data, error } = await db
          .from('graded_answers')
          .select('created_at')
          .eq('user_id', uiSession.seeded.userId);
        expect(error).toBeNull();
        const dateKey = (iso: string) => new Intl.DateTimeFormat('en-CA', {
          timeZone: 'America/New_York',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date(iso));
        const activeDates = new Set(
          (data ?? [])
            .map((row) => dateKey(String(row.created_at)))
            .filter((date) => date >= '2026-12-07' && date <= '2026-12-14'),
        );
        expect(activeDates.size).toBeGreaterThan(0);

        const marked = grid.locator('[data-intensity]:not([data-intensity="0"])');
        await expect(marked).toHaveCount(activeDates.size);

        const streak = page.getByTestId('activity-streak');
        await expect(streak).toBeVisible();
        await expect(streak).toContainText(/14-day streak/i);
      });
    });

    test.describe('P01 new learner', () => {
      test.use({ persona: 'P01-new' });

      test('LFT-02 shows the empty calendar state with no history', async ({ page }) => {
        // Escape on step 1 skips onboarding to reach the workspace.
        await expect(page.locator('[data-onboarding-step]')).toBeVisible({ timeout: 20000 });
        await page.keyboard.press('Escape');
        await expect(page.locator('[data-onboarding-step]')).toHaveCount(0, { timeout: 15000 });
        await openSubsection(page, 'left.progress');
        await expect(page.getByTestId('activity-empty')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('activity-calendar-grid')).toHaveCount(0);
      });
    });
  });

  test.describe('LFT-03 question mastery', () => {
    test.use({ persona: 'P03-struggling' });

    test('LFT-03 shows totals, due, weakest and the degraded and empty states', async ({ page, uiSession }) => {
      await openSubsection(page, 'left.questionMastery');
      const section = page.getByTestId('mastery-section');
      await expect(section).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('mastery-totals')).toBeVisible();

      const categories = uiSession.mocks?.expectation.plan.categories ?? [];
      expect(categories.length).toBeGreaterThan(0);
      const totalSeen = categories.reduce((sum, row) => sum + row.seen, 0);
      const totalPool = categories.reduce((sum, row) => sum + row.poolSize, 0)
        || (uiSession.mocks?.expectation.plan.coverage?.poolSize ?? 0);
      await expect(page.getByTestId('mastery-totals')).toContainText(`${totalSeen} / ${totalPool}`);

      const toggle = page.getByTestId('coverage-details-toggle');
      if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(section.locator('li[data-testid^="mastery-category-"]')).toHaveCount(categories.length);
      await expect(page.getByTestId('mastery-weakest-marker')).toHaveCount(1);
      const dueCategories = categories.filter((row) => row.dueCount > 0).length;
      await expect(page.getByTestId('mastery-due-badge')).toHaveCount(dueCategories);

      // Degraded plan shape.
      const mocks = uiSession.mocks;
      expect(mocks).toBeTruthy();
      mocks!.forceDegraded = true;
      await page.reload();
      await openSubsection(page, 'left.questionMastery');
      await expect(page.getByTestId('mastery-degraded-note')).toBeVisible({ timeout: 30000 });

      // Forced recommendations failure: the engine-off empty state.
      await page.route('**/recommendations', async (route) => {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'forced failure' }) });
      });
      await page.reload();
      await openSubsection(page, 'left.questionMastery');
      const empty = page.getByTestId('mastery-empty-message');
      await expect(empty).toBeVisible({ timeout: 30000 });
      await expect(empty).not.toHaveText(/^\s*$/);
    });
  });

  test.describe('LFT-04 coverage details toggle', () => {
    test.use({ persona: 'P04-final-week' });

    test('LFT-04 toggles with mouse and keyboard and keeps seeded counts', async ({ page, uiSession }) => {
      await openSubsection(page, 'left.questionMastery');
      const toggle = page.getByTestId('coverage-details-toggle');
      await expect(toggle).toBeVisible({ timeout: 30000 });

      if (await toggle.getAttribute('aria-expanded') === 'true') {
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      }
      await toggle.focus();
      await page.keyboard.press('Enter');
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('#coverage-focus-details')).toBeVisible();

      const categories = uiSession.mocks?.expectation.plan.categories ?? [];
      expect(categories.length).toBeGreaterThan(0);
      await expect(page.locator('li[data-testid^="mastery-category-"]')).toHaveCount(categories.length);
      const totalSeen = categories.reduce((sum, row) => sum + row.seen, 0);
      const totalPool = categories.reduce((sum, row) => sum + row.poolSize, 0)
        || (uiSession.mocks?.expectation.plan.coverage?.poolSize ?? 0);
      await expect(page.getByTestId('mastery-totals')).toContainText(`${totalSeen} / ${totalPool}`);

      await page.keyboard.press('Space');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator('#coverage-focus-details')).toHaveCount(0);
    });
  });

  test.describe('LFT-08 removed saved-focus copy', () => {
    test.use({ persona: 'P02-day0' });

    test('LFT-08 left panel has no saved-focus block', async ({ page }) => {
      const left = page.locator('aside').filter({ hasText: /Performance/i }).first();
      await expect(left).toBeVisible({ timeout: 30000 });
      await expect(left).not.toContainText(/saved focus/i);
      await expect(page.getByText(/saved focus/i)).toHaveCount(0);
    });
  });
});
