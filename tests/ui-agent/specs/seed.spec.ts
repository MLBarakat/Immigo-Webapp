import { test, expect } from '../fixtures/uiTest';

/**
 * Seed for the Playwright Test Agents (planner, generator, healer). It signs a
 * seeded persona in through the real auth UI with the frozen clock and engine
 * mocks, then stops at the workspace. Agents copy this setup; change the
 * persona with `test.use({ persona: '...' })`.
 */
test.describe('agent seed', () => {
  test.use({ persona: 'P03-struggling' });

  test('seed: a signed-in learner reaches the workspace', async ({ page }) => {
    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
  });
});
