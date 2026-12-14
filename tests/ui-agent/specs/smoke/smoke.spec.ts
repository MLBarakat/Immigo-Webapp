// SKELETON showing the naming rule: every test title starts with its scenario ID from ui-acceptance.json.
import { test, expect } from '../../fixtures/uiTest';

test.describe('smoke', () => {
  test.use({ persona: 'P03-struggling' });

  test('AUTH-04 sign-out returns to auth page', async ({ workspace: page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /sign out/i }).click();
    await expect(page.getByTestId('auth-email')).toBeVisible();
  });

  test('RGT-01 recommended next step shows mode, reason and CTA', async ({ workspace: page }) => {
    await page.goto('/');
    const card = page.getByTestId('recommended-next-step');
    await expect(card).toBeVisible();
    await expect(card.getByTestId('recommendation-primary-cta')).toBeEnabled();
  });

  test('CRD-02 card fits viewport without scrolling', async ({ workspace: page }) => {
    await page.goto('/');
    // trigger a card via persona P05-returning, then:
    // const m = await page.getByTestId('card-stage-card').evaluate(e => ({ sh: e.scrollHeight, ch: e.clientHeight }));
    // expect(m.sh).toBeLessThanOrEqual(m.ch);
  });
});
