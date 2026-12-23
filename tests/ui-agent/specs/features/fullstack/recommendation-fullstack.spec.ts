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
/** Key paths of a JSON value down to `depth` levels, e.g. ["plan", "plan.primary", "plan.primary.actionId"]. */
function keyPaths(value: unknown, prefix = '', depth = 2): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || depth < 0) return [];
  const paths: string[] = [];
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key;
    paths.push(path, ...keyPaths(child, path, depth - 1));
  }
  return paths;
}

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

  test('FST-01 the engine-driven mock serves the same plan shape as the real handler (contract)', async ({ page, uiSession }) => {
    test.setTimeout(180000);
    await useRealRecommendationHandler(page, adapter);
    await page.reload();
    await expect.poll(() => adapter.calls.some((call) => call.action === 'plan'), { timeout: 60000 }).toBe(true);
    const real = JSON.parse(adapter.calls.find((call) => call.action === 'plan')?.body ?? '{}') as Record<string, unknown>;

    const mockPlan = uiSession.mocks?.expectation.plan;
    expect(mockPlan, 'the mock has a plan').toBeTruthy();
    const realPlanPaths = keyPaths(real.plan);
    const mockPlanPaths = keyPaths(mockPlan);
    expect(mockPlanPaths.length, 'mock plan has fields to compare').toBeGreaterThan(5);
    expect(realPlanPaths.length, 'real plan has fields to compare').toBeGreaterThan(5);

    // Every field the mock gives the UI exists in the real response, so the UI
    // tier cannot depend on a field the server never sends.
    const invented = mockPlanPaths.filter((path) => !realPlanPaths.includes(path));
    expect(invented, `fields the mock invents (absent from the real plan):\n${invented.join('\n')}`).toEqual([]);

    // The real response carries the top-level fields the mock also returns.
    for (const key of ['engineMode', 'snapshotId', 'plan']) {
      expect(Object.keys(real), `real response has ${key}`).toContain(key);
    }
    await page.unrouteAll({ behavior: 'ignoreErrors' });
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
