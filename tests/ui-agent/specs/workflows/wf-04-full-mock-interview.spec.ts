import { test, expect, FROZEN_NOW } from '../../fixtures/uiTest';
import { dismissDailyBrief, sendTextAnswer, startStandardInterview } from '../../fixtures/uiActions';
import { getAdminClient } from '../../seed/seedPersona';

test.describe('workflow: WF-04 full mock interview', () => {
  test.use({ persona: 'P02-day0' });

  test('WF-04 start, timer ticks, answer all questions, complete and show report', async ({ page, uiSession }) => {
    test.setTimeout(300000);
    await dismissDailyBrief(page);
    await startStandardInterview(page);
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });
    await expect(page.getByTestId('activity-exit-button')).toBeVisible({ timeout: 10000 });

    // INT-01: timer appears after the first answer and ticks.
    await sendTextAnswer(page, 'Interview answer 1');
    const timer = page.getByTestId('standard-interview-timer');
    await expect(timer).toBeVisible({ timeout: 20000 });
    const first = (await timer.innerText()).trim();
    await page.clock.setFixedTime(new Date(FROZEN_NOW.getTime() + 5000));
    await expect.poll(async () => (await timer.innerText()).trim(), { timeout: 15000 }).not.toBe(first);

    const mocks = uiSession.mocks;
    expect(mocks).toBeTruthy();
    const total = mocks!.interview.total;
    expect(total).toBeGreaterThan(1);
    for (let i = 2; i <= total; i += 1) {
      await sendTextAnswer(page, `Interview answer ${i}`);
      if (i < total) await expect(input).toBeEnabled({ timeout: 20000 });
    }

    // INT-02 / CRD-08: the exam never auto-opens; the learner opens it from the
    // Review this exam link on the last feedback bubble.
    await expect(page.getByTestId('interview-report-card')).toHaveCount(0);
    const reviewLink = page.getByRole('button', { name: /review this exam/i }).last();
    await expect(reviewLink).toBeVisible({ timeout: 30000 });
    await reviewLink.click();
    await expect(page.getByTestId('interview-report-card')).toBeVisible({ timeout: 30000 });
    const db = getAdminClient();
    await expect.poll(async () => {
      const { data } = await db
        .from('mock_exams')
        .select('status, duration_seconds, completed_at')
        .eq('user_id', uiSession.seeded.userId)
        .order('created_at', { ascending: false })
        .limit(1);
      const row = data?.[0];
      return row ? { status: row.status, duration: row.duration_seconds, completed: Boolean(row.completed_at) } : null;
    }, { timeout: 15000 }).toEqual({ status: 'completed', duration: 180, completed: true });
  });
});
