import { test, expect } from '../../../fixtures/uiTest';
import { expectCardFitsViewport, expectNoHorizontalOverflow } from '../../../fixtures/layoutAssertions';

test.describe('feature: onboarding in Arabic', () => {
  test.use({ persona: 'P01-new', uiLocale: 'ar-SA' });

  test('ONB-04 onboarding in ar-SA is RTL, readable and stays inside the screen', async ({ page }) => {
    const shell = page.locator('[data-onboarding-step]');
    await expect(shell).toBeVisible({ timeout: 30000 });
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar-SA');
    await expect(shell).toHaveAttribute('dir', 'rtl');
    await expectNoHorizontalOverflow(page, 'Arabic onboarding step 1');

    await shell.getByRole('button').first().click();
    await expect(shell).toHaveAttribute('data-onboarding-step', '2', { timeout: 15000 });
    await expect(shell).toHaveAttribute('dir', 'rtl');
    await expectNoHorizontalOverflow(page, 'Arabic onboarding step 2');

    // Every option is fully inside the dialog and none of its text is clipped.
    const clipped = await shell.evaluate((root) => {
      const bounds = root.getBoundingClientRect();
      const problems: string[] = [];
      for (const el of Array.from(root.querySelectorAll('button, [role="radio"], label'))) {
        const html = el as HTMLElement;
        const rect = html.getBoundingClientRect();
        if (rect.width === 0) continue;
        const text = (el.textContent ?? '').trim().slice(0, 40);
        if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1) problems.push(`outside: ${text}`);
        if (html.scrollWidth > html.clientWidth + 1 && getComputedStyle(html).overflowX !== 'visible') problems.push(`clipped: ${text}`);
      }
      return problems;
    });
    expect(clipped).toEqual([]);
  });
});

test.describe('feature: cards in Arabic and dark theme', () => {
  test.use({ persona: 'P11-arabic', uiTheme: 'dark' });

  test('CRD-15 the daily brief in ar-SA and dark is RTL, themed, and not clipped', async ({ page }) => {
    await expect(page.locator('html')).toHaveClass(/dark/);
    const card = page.getByTestId('daily-brief-card');
    await expect(card).toBeVisible({ timeout: 30000 });
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar-SA');
    await expect(card).toHaveAttribute('dir', 'rtl');
    await expectCardFitsViewport(card, 'Arabic dark daily brief');
    await expectNoHorizontalOverflow(page, 'Arabic dark workspace');

    const outside = await card.evaluate((root) => {
      const bounds = root.getBoundingClientRect();
      return Array.from(root.querySelectorAll('button, p, h1, h2, h3, span'))
        .filter((el) => {
          const rect = (el as HTMLElement).getBoundingClientRect();
          return rect.width > 0 && (rect.left < bounds.left - 1 || rect.right > bounds.right + 1);
        })
        .map((el) => (el.textContent ?? '').trim().slice(0, 40));
    });
    expect(outside, 'text outside the card box').toEqual([]);
  });
});
