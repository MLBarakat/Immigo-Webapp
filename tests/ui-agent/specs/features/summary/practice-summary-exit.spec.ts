import { test, expect, FROZEN_NOW } from '../../../fixtures/uiTest';
import { dismissDailyBrief, sendTextAnswer, startPracticeMode } from '../../../fixtures/uiActions';
import { getAdminClient } from '../../../seed/seedPersona';

/**
 * Practice set end, session summary and Exit. Ports legacy workspace-cards
 * E-P1, E-P3, CTR-12 and the PRC-06 next-day interruption case.
 */
test.describe('feature: practice summary and exit', () => {
  test.use({ persona: 'P03-struggling' });

  const activitiesFor = async (userId: string) => {
    const { data, error } = await getAdminClient()
      .from('learning_activities')
      .select('id, mode, outcome, ended_at, last_activity_at')
      .eq('user_id', userId);
    if (error) throw error;
    return data ?? [];
  };

  test('CRD-22 a Practice set ends at its frozen size, locks the composer and offers the server next steps', async ({ page, uiSession }) => {
    test.setTimeout(240000);
    const setPlan = uiSession.mocks!.expectedSetPlan;
    expect(setPlan, 'engine set plan').toBeTruthy();
    const size = setPlan!.size;
    expect(size).toBeGreaterThan(0);

    await dismissDailyBrief(page);
    await startPracticeMode(page);
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });
    for (let i = 1; i <= size; i += 1) {
      await sendTextAnswer(page, `Set answer ${i}`);
      if (i < size) await expect(input).toBeEnabled({ timeout: 20000 });
    }

    const summary = page.getByTestId('session-summary-card');
    await expect(summary).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('card-stage').getByTestId('session-summary-card')).toBeVisible();
    await expect(summary.getByRole('button', { name: /finish for today/i })).toBeVisible();
    await expect(page.getByTestId('ended-composer')).toBeVisible();
    await expect(page.getByTestId('centerpanel-input')).toHaveCount(0);
  });

  test('CRD-23 the summary come-back line comes from the server and names the count', async ({ page, uiSession }) => {
    test.setTimeout(240000);
    const comeBack = { at: new Date(new Date(FROZEN_NOW).getTime() + 18 * 3_600_000).toISOString(), count: 8 };
    (uiSession.mocks!.expectation as { comeBack?: unknown }).comeBack = comeBack;
    const size = uiSession.mocks!.expectedSetPlan!.size;

    await dismissDailyBrief(page);
    await startPracticeMode(page);
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });
    for (let i = 1; i <= size; i += 1) {
      await sendTextAnswer(page, `Come-back answer ${i}`);
      if (i < size) await expect(input).toBeEnabled({ timeout: 20000 });
    }
    const line = page.getByTestId('summary-come-back');
    await expect(line).toBeVisible({ timeout: 30000 });
    await expect(line).toContainText('8');
  });

  test('CRD-24 Exit from Practice asks first, Keep going continues, End practice replaces the input and shows the summary', async ({ page, uiSession }) => {
    test.setTimeout(240000);
    await dismissDailyBrief(page);
    await startPracticeMode(page);
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });

    await page.getByTestId('activity-exit-button').click();
    const dialog = page.getByTestId('activity-exit-dialog');
    await expect(dialog).toContainText(/end this practice/i);
    await dialog.getByRole('button', { name: /keep going/i }).click();
    await expect(dialog).toBeHidden();
    await expect(input).toBeEnabled();

    await page.getByTestId('activity-exit-button').click();
    await dialog.getByRole('button', { name: /end practice/i }).click();
    await expect(dialog).toBeHidden();

    const ended = page.getByTestId('ended-composer');
    await expect(ended).toBeVisible();
    await expect(ended).toHaveAttribute('data-situation', 'practiceEnded');
    await expect(page.getByTestId('centerpanel-input')).toHaveCount(0);
    await expect(page.getByTestId('centerpanel-send')).toHaveCount(0);
    await expect(page.getByTestId('session-summary-card')).toBeVisible({ timeout: 20000 });
    await expect.poll(async () => (await activitiesFor(uiSession.seeded.userId))
      .filter((row) => row.outcome === 'exited').length, { timeout: 15000 }).toBeGreaterThan(0);
  });

  test('CRD-25 an activity left open yesterday is closed as interrupted at its last activity and its summary is shown', async ({ page, uiSession }) => {
    test.setTimeout(180000);
    const db = getAdminClient();
    const userId = uiSession.seeded.userId;
    const yesterdayStart = new Date(new Date(FROZEN_NOW).getTime() - 22 * 3_600_000).toISOString();
    const lastActivity = new Date(new Date(FROZEN_NOW).getTime() - 21 * 3_600_000).toISOString();
    const localDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })
      .format(new Date(yesterdayStart));
    const activityId = crypto.randomUUID();
    // One session row per account-day: reuse yesterday's if the persona has it.
    const existing = await db.from('sessions').select('id').eq('user_id', userId).eq('local_date', localDate).maybeSingle();
    let sessionId = existing.data?.id as string | undefined;
    if (!sessionId) {
      sessionId = crypto.randomUUID();
      const s = await db.from('sessions').insert({
        id: sessionId, user_id: userId, status: 'active', started_at: yesterdayStart, local_date: localDate,
        local_timezone: 'America/New_York', current_mode: 'practice', test_version: '2020',
      });
      expect(s.error).toBeNull();
    }
    const a = await db.from('learning_activities').insert({
      id: activityId, user_id: userId, session_id: sessionId, mode: 'practice', test_version: '2020',
      focus_category_ids: [], exam_id: null, started_at: yesterdayStart, last_activity_at: lastActivity,
      ended_at: null, outcome: null, summary_shown_at: null,
    });
    expect(a.error).toBeNull();

    await page.reload();
    await expect.poll(async () => {
      const row = (await activitiesFor(userId)).find((item) => item.id === activityId);
      return row ? { outcome: row.outcome, endedAt: row.ended_at ? new Date(row.ended_at).toISOString() : null } : null;
    }, { timeout: 30000 }).toEqual({ outcome: 'interrupted', endedAt: lastActivity });
    await expect(page.getByTestId('session-summary-card')).toBeVisible({ timeout: 30000 });
  });
});
