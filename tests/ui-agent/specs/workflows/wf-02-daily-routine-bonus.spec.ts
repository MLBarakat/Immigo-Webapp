import { test, expect } from '../../fixtures/uiTest';
import { completeCurrentSet, dismissDailyBrief, startPracticeMode } from '../../fixtures/uiActions';
import { getAdminClient } from '../../seed/seedPersona';

test.describe('workflow: WF-02 daily routine to bonus', () => {
  test.use({ persona: 'P09-budget-met' });

  test('WF-02 daily brief, recommended practice, summary, bonus and finish for today', async ({ page, uiSession }) => {
    test.setTimeout(240000);
    const brief = page.getByTestId('daily-brief-card');
    await expect(brief).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('brief-metrics')).toBeVisible();
    await expect(page.getByTestId('brief-priorities')).toBeVisible();

    const setPlan = uiSession.mocks?.expectedSetPlan;
    expect(setPlan).toBeTruthy();
    expect(setPlan!.kind).toBe('bonus');
    const size = setPlan!.size;
    expect(size).toBeGreaterThan(0);

    await dismissDailyBrief(page);
    await startPracticeMode(page);
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });
    await completeCurrentSet(page, size, 'Routine answer');

    const summary = page.getByTestId('session-summary-card');
    await expect(summary).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('summary-set-plan')).toContainText(String(size));
    await expect(page.getByTestId('summary-today-progress')).toBeVisible();
    await expect(page.getByTestId('summary-tomorrow')).toBeVisible();
    await expect(page.getByTestId('summary-recommended')).toContainText(/bonus set/i);
    await expect(summary.getByRole('button', { name: /finish for today/i })).toBeVisible();

    await summary.getByRole('button', { name: /bonus set/i }).click();
    await expect(summary).toHaveCount(0, { timeout: 20000 });
    await expect(input).toBeEnabled({ timeout: 30000 });

    const db = getAdminClient();
    await expect.poll(async () => {
      const { data } = await db
        .from('learning_activities')
        .select('mode, ended_at')
        .eq('user_id', uiSession.seeded.userId)
        .is('ended_at', null)
        .order('started_at', { ascending: false })
        .limit(1);
      return data?.[0]?.mode ?? null;
    }, { timeout: 15000 }).toBe('practice');

    await completeCurrentSet(page, size, 'Bonus answer');
    await expect(page.getByTestId('conversation-history-log')).toContainText('That is the end of this set.');
    await expect(input).toHaveCount(0);
    const bonusActivityId = uiSession.mocks?.practice.activityId;
    expect(bonusActivityId).toBeTruthy();
    await expect.poll(async () => {
      const { data } = await db
        .from('learning_activities')
        .select('ended_at, outcome')
        .eq('id', bonusActivityId)
        .maybeSingle();
      return data ? { ended: Boolean(data.ended_at), outcome: data.outcome } : null;
    }, { timeout: 15000 }).toEqual({ ended: true, outcome: 'completed' });
  });
});
