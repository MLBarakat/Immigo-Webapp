import { test, expect } from '../../../fixtures/uiTest';
import { startRecommendationAdapter, useRealRecommendationHandler, type RecommendationAdapter } from '../../../fixtures/localRecommendationAdapter';
import { getAdminClient } from '../../../seed/seedPersona';

/**
 * FST-01 (full-stack tier): the Daily Brief and Controls panel are driven by
 * the REAL recommendation Lambda handler running locally against the local
 * Supabase, not by the engine-driven mock. This covers what the mocked tier
 * cannot: the real bearer-token check, the real RLS-scoped reads, the real
 * plan snapshot write, and the response the UI actually receives.
 */
test.describe('feature: recommendation full stack (FST-01)', () => {
  test.use({ persona: 'P03-struggling' });

  let adapter: RecommendationAdapter;
  test.beforeAll(async () => { adapter = await startRecommendationAdapter(); });
  test.afterAll(async () => { await adapter?.stop(); });
  test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });

  test('FST-01 the real handler returns a plan for the signed-in learner, persists a snapshot, and the UI renders it', async ({ page, uiSession }) => {
    test.setTimeout(180000);
    const userId = uiSession.seeded.userId;
    const admin = getAdminClient();
    const count = async () => {
      const { count: rows, error } = await admin
        .from('learner_progress_snapshots')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId);
      if (error) throw error;
      return rows ?? 0;
    };
    const before = await count();

    await useRealRecommendationHandler(page, adapter);
    await page.reload();
    await expect.poll(() => adapter.calls.some((call) => call.action === 'plan'), { timeout: 60000 }).toBe(true);

    const planCall = adapter.calls.find((call) => call.action === 'plan');
    expect(planCall?.status, 'real handler status').toBe(200);
    const body = JSON.parse(planCall?.body ?? '{}') as {
      engineMode: string;
      snapshotId: string | null;
      plan: { primary: unknown };
    };
    expect(body.engineMode).toBe('on');
    expect(body.plan.primary, 'plan has a primary recommendation').toBeTruthy();
    expect(typeof body.snapshotId).toBe('string');

    // The UI renders what the real handler returned.
    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });

    // The real handler wrote its plan snapshot under the learner's own token (RLS).
    await expect.poll(count, { message: 'plan snapshot persisted' }).toBeGreaterThan(before);
    expect(adapter.calls.some((call) => call.action === 'plan' && call.status === 200)).toBe(true);
  });

  test('FST-01 the real handler rejects a request without a valid token', async ({ page }) => {
    await useRealRecommendationHandler(page, adapter);
    const status = await page.evaluate(async () => {
      const res = await fetch('/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer not-a-real-token' },
        body: JSON.stringify({ action: 'plan' }),
      });
      return res.status;
    });
    expect(status).toBe(401);
  });
});
