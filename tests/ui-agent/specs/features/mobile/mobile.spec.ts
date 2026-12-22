import { test, expect } from '../../../fixtures/uiTest';
import { cardScrollMetrics, expectCardFitsViewport } from '../../../fixtures/layoutAssertions';

test.describe('feature: mobile', () => {
  test.describe('P05 returning learner', () => {
    test.use({ persona: 'P05-returning' });

    test('MOB-04 card stage fits 360x640 and its actions are reachable', async ({ page }) => {
      const card = page.getByTestId('welcome-back-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      await page.setViewportSize({ width: 360, height: 640 });

      const stage = page.getByTestId('card-stage');
      await expect(stage).toBeVisible();
      const stageCard = page.getByTestId('card-stage-card');
      await expect(stageCard).toBeVisible();

      await expect.poll(async () => {
        const metrics = await cardScrollMetrics(stageCard);
        return metrics.scrollHeight <= metrics.clientHeight + 1;
      }, { timeout: 10000 }).toBe(true);
      await expectCardFitsViewport(stageCard, 'card 360x640');

      const actions = card.getByTestId('card-action-grid').first().getByRole('button');
      await expect(actions.first()).toBeVisible({ timeout: 10000 });
      const count = await actions.count();
      for (let index = 0; index < count; index += 1) {
        const action = actions.nth(index);
        await expect(action).toBeEnabled();
        await expect(action).toBeInViewport();
      }
    });
  });
});
