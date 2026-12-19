import { test, expect } from '../../fixtures/uiTest';
import { expectNoHorizontalOverflow } from '../../fixtures/layoutAssertions';
import { openSubsection, sendTextAnswer } from '../../fixtures/uiActions';

test.use({ viewport: { width: 390, height: 844 } });

test.describe('smoke: mobile 390x844', () => {
  test('MOB-01 bottom tabs switch panels and keep tab state', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: 'Workspace navigation' });
    await expect(nav).toBeVisible({ timeout: 30000 });
    const chat = nav.getByRole('button', { name: 'Chat' });
    const library = nav.getByRole('button', { name: 'Library' });
    const controls = nav.getByRole('button', { name: 'Controls' });
    await expect(chat).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });

    await library.click();
    await expect(library).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('daily-brief-card')).toHaveCount(0);
    await openSubsection(page, 'left.sessionAnalytics');
    await expect(page.getByTestId('session-analytics')).toBeVisible();

    await controls.click();
    await expect(controls).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('recommended-next-step')).toBeVisible();
    await expect(page.getByTestId('session-analytics')).toHaveCount(0);

    await library.click();
    await expect(page.getByTestId('session-analytics')).toBeVisible();
    await chat.click();
    await expect(chat).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('daily-brief-card')).toBeVisible();
  });

  test.describe('P10 long history', () => {
    test.use({ persona: 'P10-very-active' });

    test('MOB-02 no horizontal overflow on any tab in light and dark', async ({ page }) => {
      const nav = page.getByRole('navigation', { name: 'Workspace navigation' });
      await expect(nav).toBeVisible({ timeout: 30000 });
      for (const tab of ['Chat', 'Library', 'Controls']) {
        await nav.getByRole('button', { name: tab }).click();
        await page.waitForTimeout(200);
        await expectNoHorizontalOverflow(page, `mobile ${tab}`);
      }
      // Open an activity to check the dense center layout too.
      await nav.getByRole('button', { name: 'Controls' }).click();
      const modesSection = page.getByTestId('panel-section-right.learningModes').getByRole('button').first();
      if (await modesSection.count() > 0 && await modesSection.getAttribute('aria-expanded') === 'false') {
        await modesSection.click();
      }
      await openSubsection(page, 'right.learnHow');
      const option = page.locator('label').filter({ hasText: /Practice Mode/i }).first();
      await option.waitFor({ state: 'visible', timeout: 20000 });
      await option.click();
      await nav.getByRole('button', { name: 'Chat' }).click();
      await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
      await sendTextAnswer(page, 'A short answer for the dense mobile view.');
      await expectNoHorizontalOverflow(page, 'mobile active chat');
    });
  });
});
