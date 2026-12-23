import { test, expect } from '../../../fixtures/uiTest';

test.describe('feature: mobile keyboard', () => {
  test.use({ persona: 'P03-struggling' });

  test('MOB-03 with the on-screen keyboard open (short viewport) the focused composer and Send stay on screen', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: 'Workspace navigation' });
    await expect(nav).toBeVisible({ timeout: 30000 });
    await nav.getByRole('button', { name: 'Controls' }).click();
    await page.getByTestId('recommendation-primary-cta').click();
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });

    // A phone keyboard takes roughly half of an 844 px viewport.
    await page.setViewportSize({ width: 390, height: 420 });
    await input.focus();
    await input.fill('typing with the keyboard open');
    await expect(input).toBeFocused();

    for (const target of [input, page.getByTestId('centerpanel-send')]) {
      await expect(target).toBeInViewport({ ratio: 1 });
    }
    const box = await input.boundingBox();
    expect(box && box.y >= 0 && box.y + box.height <= 420, 'composer inside the visible 420 px').toBe(true);
  });
});
