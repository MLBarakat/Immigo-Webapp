import { test, expect } from '../../fixtures/uiTest';
import { openSubsection, translate } from '../../fixtures/uiActions';
import { getAdminClient } from '../../seed/seedPersona';

test.describe('smoke: left and right panels', () => {
  test('LFT-01 left panel analytics values match seeded graded answers', async ({ page, uiSession }) => {
    await openSubsection(page, 'left.sessionAnalytics');
    await expect(page.getByTestId('session-analytics')).toBeVisible({ timeout: 30000 });

    const db = getAdminClient();
    const today = '2026-12-14';
    const { count } = await db
      .from('graded_answers')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', uiSession.seeded.userId)
      .eq('account_date', today);
    // Seed has no answers today, so "Today's Analysis" shows "Not measured".
    expect(count ?? 0).toBe(0);
    await expect(page.getByTestId('session-analytics')).toContainText(/not measured/i);

    await openSubsection(page, 'left.progress');
    const progress = page.getByTestId('progress-panel');
    await expect(progress).toBeVisible({ timeout: 10000 });
    const dueNow = uiSession.mocks?.expectation.plan.reporting?.review.dueNow ?? 0;
    await expect(page.getByTestId('progress-tile-reviews')).toContainText(String(dueNow));
  });

  test('RGT-01 recommended next step renders engine plan (title, mode, reason, time, CTA)', async ({ page, uiSession }) => {
    const expected = uiSession.mocks?.expectation.plan;
    expect(expected).toBeTruthy();
    const primary = expected!.primary;
    const panel = page.getByTestId('recommended-next-step');
    await expect(panel).toBeVisible({ timeout: 30000 });

    await expect(panel).toContainText(translate(primary.titleKey));
    const mode = primary.params.mode;
    if (mode === 'practice' || mode === 'study' || mode === 'standard') {
      await expect(page.getByTestId('recommendation-mode')).toBeVisible();
    }
    const firstReason = primary.reasons[0];
    if (firstReason) {
      const reasonKey = `recommendation.reason.${firstReason.code}`;
      const reasonText = translate(reasonKey, firstReason.params ?? {});
      if (reasonText !== reasonKey) {
        await expect(page.getByTestId('recommendation-reason')).toContainText(reasonText);
      }
    }
    await expect(page.getByTestId('recommendation-time')).toBeVisible();
    await expect(page.getByTestId('recommendation-primary-cta')).toBeEnabled();
  });

  test('RGT-02 primary CTA starts recommended activity and writes an open activity row', async ({ page, uiSession }) => {
    const cta = page.getByTestId('recommendation-primary-cta');
    await expect(cta).toBeVisible({ timeout: 30000 });
    await expect(cta).toBeEnabled({ timeout: 20000 });
    await cta.click();
    await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });

    const db = getAdminClient();
    await expect.poll(async () => {
      const { data } = await db
        .from('learning_activities')
        .select('id, ended_at, mode')
        .eq('user_id', uiSession.seeded.userId)
        .is('ended_at', null)
        .order('started_at', { ascending: false })
        .limit(1);
      return data?.[0]?.mode ?? null;
    }, { timeout: 15000 }).toBe('practice');
  });
});
