import { test, expect } from '../../../fixtures/uiTest';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { catalogText } from '../../../fixtures/i18nAssertions';
import { dismissDailyBrief } from '../../../fixtures/uiActions';

const en = (key: string) => catalogText('en-US', 'common', key);

async function contrastViolations(page: Page, label: string): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
  return results.violations.flatMap((violation) => violation.nodes.map(
    (node) => `${label}: ${node.target.join(' ')} - ${node.any[0]?.message ?? violation.help}`,
  ));
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`feature: ${theme} theme`, () => {
    test.use({ persona: 'P03-struggling', uiTheme: theme });

    test(`THM-01 ${theme}: the theme applies and text on the key screens meets 4.5:1`, async ({ page }) => {
      const isDark = theme === 'dark';
      await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(isDark);

      await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
      const problems: string[] = [];
      problems.push(...await contrastViolations(page, `${theme} daily brief`));
      await dismissDailyBrief(page);
      problems.push(...await contrastViolations(page, `${theme} mode picker`));

      await page.getByRole('button', { name: en('header.openNotifications') }).first().click();
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toBeVisible();
      problems.push(...await contrastViolations(page, `${theme} notifications`));
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: en('header.openSettings') }).click();
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toBeVisible();
      problems.push(...await contrastViolations(page, `${theme} application settings`));
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: en('header.openAccount') }).click();
      await expect(page.getByRole('button', { name: en('header.signOut') })).toBeVisible();
      problems.push(...await contrastViolations(page, `${theme} account settings`));

      expect(problems, `${theme} contrast problems`).toEqual([]);
    });
  });
}
