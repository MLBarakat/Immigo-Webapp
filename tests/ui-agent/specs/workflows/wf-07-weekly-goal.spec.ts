import { test, expect } from '../../fixtures/uiTest';
import { completeCurrentSet, dismissDailyBrief, openSubsection, startPracticeMode } from '../../fixtures/uiActions';
import { getAdminClient } from '../../seed/seedPersona';

test.describe('workflow: WF-07 weekly goal management', () => {
  test.use({ persona: 'P04-final-week' });

  test('WF-07 read weekly goal education, change target and run a sized practice set', async ({ page, uiSession }) => {
    test.setTimeout(240000);
    await dismissDailyBrief(page);
    await startPracticeMode(page);
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });
    const goalsSection = page.getByTestId('panel-section-right.learningGoals');
    await expect(goalsSection).toBeVisible({ timeout: 30000 });
    if (await goalsSection.getAttribute('data-open') === 'false') {
      await goalsSection.getByRole('button').first().click();
    }
    await openSubsection(page, 'right.weeklyGoal');

    // RGT-08: why / how / today education from the engine.
    const education = page.getByTestId('weekly-goal-education');
    await expect(education).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('weekly-goal-why')).not.toHaveText(/^\s*$/);
    const mocks = uiSession.mocks;
    expect(mocks).toBeTruthy();
    await expect(page.getByTestId('weekly-goal-today')).toContainText(`${mocks!.expectation.practiceAnsweredToday} of ${mocks!.expectation.practiceDailyTarget}`);
    const how = page.getByTestId('weekly-goal-how');
    await expect(how).toBeVisible();
    await how.locator('summary').click();
    await expect(how).toContainText(/what is left to learn/i);
    await expect(how).toContainText(/your time/i);
    await expect(how).toContainText(/your pace/i);

    // RGT-09: change the weekly target and persist it.
    const target = page.getByRole('spinbutton', { name: /questions per week/i });
    await expect(target).toBeVisible();
    const current = Number(await target.inputValue());
    const next = Number.isFinite(current) && current > 0 ? current + 5 : 25;
    await target.fill(String(next));
    await target.blur();
    const db = getAdminClient();
    await expect.poll(async () => {
      const { data } = await db
        .from('user_settings')
        .select('weekly_graded_answer_target')
        .eq('user_id', uiSession.seeded.userId)
        .maybeSingle();
      return data?.weekly_graded_answer_target ?? null;
    }, { timeout: 15000 }).toBe(next);

    // PRC-01: a practice set still runs to its engine set size.
    const setPlan = uiSession.mocks?.expectedSetPlan;
    expect(setPlan).toBeTruthy();
    const size = setPlan!.size;
    expect(size).toBeGreaterThan(0);
    await completeCurrentSet(page, size, 'Weekly goal answer');
    await expect(page.getByTestId('session-summary-card')).toBeVisible({ timeout: 30000 });
  });
});
