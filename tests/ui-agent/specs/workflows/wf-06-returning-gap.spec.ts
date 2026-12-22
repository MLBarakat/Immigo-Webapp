import { test, expect } from '../../fixtures/uiTest';
import { completeCurrentSet, dismissDailyBrief } from '../../fixtures/uiActions';

test.describe('workflow: WF-06 returning after a gap', () => {
  test.use({ persona: 'P05-returning' });

  test('WF-06 gap return, daily brief, recommended step and practice', async ({ page, uiSession }) => {
    test.setTimeout(240000);
    const card = page.getByTestId('daily-brief-card');
    await expect(card).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('brief-metrics')).toBeVisible();
    await expect(page.getByTestId('brief-priorities')).toBeVisible();
    // A 6-day gap returns to the Daily Brief, not a same-day WelcomeBack card.
    await expect(page.getByTestId('welcome-back-card')).toHaveCount(0);
    await expect(page.getByTestId('resume-interview-card')).toHaveCount(0);

    await dismissDailyBrief(page);
    const panel = page.getByTestId('recommended-next-step');
    await expect(panel).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('recommendation-primary-cta')).toBeEnabled();
    await page.getByTestId('recommendation-primary-cta').click();
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });

    const setPlan = uiSession.mocks?.expectedSetPlan;
    expect(setPlan).toBeTruthy();
    const size = setPlan!.size;
    expect(size).toBeGreaterThan(0);
    await completeCurrentSet(page, size, 'Returning answer');
    const summary = page.getByTestId('session-summary-card');
    await expect(summary).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('summary-set-plan')).toContainText(String(size));
    await expect(page.getByTestId('summary-today-progress')).toBeVisible();
  });
});
