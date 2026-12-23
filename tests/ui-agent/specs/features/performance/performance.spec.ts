import { test, expect } from '../../../fixtures/uiTest';

/**
 * PERF-01: the workspace becomes interactive within a budget after a reload
 * of a signed-in session (warm dev server, local Supabase, engine mocks).
 *
 * The budget is deliberately wide. It exists to catch a regression such as a
 * blocking request, an infinite loading state or a large synchronous bundle,
 * not to benchmark the machine. The measured time is attached to the report (first runs: 1.5-2.6 s).
 */
const INTERACTIVE_BUDGET_MS = Number(process.env.UI_PERF_INTERACTIVE_BUDGET_MS ?? 8000);

test.describe('feature: performance budget (PERF-01)', () => {
  test.use({ persona: 'P03-struggling' });

  test('PERF-01 a signed-in reload reaches an interactive workspace within the budget', async ({ page }, testInfo) => {
    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });

    const startedAt = Date.now();
    await page.reload();
    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
    await page.getByTestId('daily-brief-card').getByRole('button').first().waitFor({ state: 'visible' });
    const interactiveMs = Date.now() - startedAt;

    await testInfo.attach('perf-01-timing.json', {
      body: JSON.stringify({ interactiveMs, budgetMs: INTERACTIVE_BUDGET_MS }, null, 2),
      contentType: 'application/json',
    });
    console.log(`PERF-01 interactiveMs=${interactiveMs}`);

    expect(interactiveMs).toBeLessThanOrEqual(INTERACTIVE_BUDGET_MS);
  });
});
