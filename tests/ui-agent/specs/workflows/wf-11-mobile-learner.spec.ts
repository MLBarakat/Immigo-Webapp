import { test, expect } from '../../fixtures/uiTest';
import { completeCurrentSet } from '../../fixtures/uiActions';
import { expectNoHorizontalOverflow } from '../../fixtures/layoutAssertions';

test.use({ viewport: { width: 390, height: 844 } });

test.describe('workflow: WF-11 mobile learner', () => {
  test.use({ persona: 'P03-struggling' });

  test('WF-11 bottom nav, CTA to centre, practice and summary on 390x844', async ({ page, uiSession }) => {
    test.setTimeout(240000);
    const nav = page.getByRole('navigation', { name: 'Workspace navigation' });
    await expect(nav).toBeVisible({ timeout: 30000 });
    const chat = nav.getByRole('button', { name: 'Chat' });
    const library = nav.getByRole('button', { name: 'Library' });
    const controls = nav.getByRole('button', { name: 'Controls' });
    await expect(chat).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
    await expectNoHorizontalOverflow(page, 'mobile chat');

    await library.click();
    await expect(library).toHaveAttribute('aria-current', 'page');
    await expectNoHorizontalOverflow(page, 'mobile library');

    await controls.click();
    await expect(controls).toHaveAttribute('aria-current', 'page');
    const panel = page.getByTestId('recommended-next-step');
    await expect(panel).toBeVisible({ timeout: 30000 });
    await expectNoHorizontalOverflow(page, 'mobile controls');

    // RGT-11: the Next Step CTA switches to the centre workspace.
    await page.getByTestId('recommendation-primary-cta').click();
    await expect(chat).toHaveAttribute('aria-current', 'page', { timeout: 30000 });
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });

    const setPlan = uiSession.mocks?.expectedSetPlan;
    expect(setPlan).toBeTruthy();
    const size = setPlan!.size;
    expect(size).toBeGreaterThan(0);
    await completeCurrentSet(page, size, 'Mobile answer');
    await expect(page.getByTestId('session-summary-card')).toBeVisible({ timeout: 30000 });
    await expectNoHorizontalOverflow(page, 'mobile summary');
  });
});
