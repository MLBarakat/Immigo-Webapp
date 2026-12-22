import { test, expect } from '../../fixtures/uiTest';
import { completeCurrentSet, dismissDailyBrief, openSubsection, sendTextAnswer, startPracticeMode } from '../../fixtures/uiActions';
import { getAdminClient } from '../../seed/seedPersona';

test.describe('workflow: WF-03 struggling learner remediation', () => {
  test.use({ persona: 'P03-struggling' });

  test('WF-03 mastery due, focus area, study then practice, analytics', async ({ page, uiSession }) => {
    test.setTimeout(240000);
    await dismissDailyBrief(page);

    // LFT-03: Question Mastery shows totals, due items and the weakest marker.
    await openSubsection(page, 'left.questionMastery');
    await expect(page.getByTestId('mastery-section')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('mastery-totals')).toBeVisible();
    const coverageToggle = page.getByTestId('coverage-details-toggle');
    if (await coverageToggle.getAttribute('aria-expanded') === 'false') await coverageToggle.click();
    await expect(coverageToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('mastery-weakest-marker')).toHaveCount(1);
    const categories = uiSession.mocks?.expectation.plan.categories ?? [];
    expect(categories.length).toBeGreaterThan(0);
    const dueCategories = categories.filter((row) => row.dueCount > 0).length;
    if (dueCategories > 0) {
      await expect(page.getByTestId('mastery-due-badge').first()).toBeVisible();
    }

    // PRC-02: complete a Study set and see the engine next-step options.
    const studyPlan = uiSession.mocks?.expectedStudySetPlan;
    expect(studyPlan).toBeTruthy();
    const studySize = studyPlan!.size;
    expect(studySize).toBeGreaterThan(0);
    await expect(page.getByRole('radio', { name: /Study Mode/i })).toBeEnabled({ timeout: 30000 });
    await page.locator('label').filter({ hasText: /Study Mode/i }).first().click();
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });
    await expect(input).toHaveAttribute('placeholder', 'Type your answer or ask a question…');

    // RGT-07: focus areas combobox is present once a learning mode is active.
    const goalsSection = page.getByTestId('panel-section-right.learningGoals');
    await expect(goalsSection).toBeVisible({ timeout: 30000 });
    if (await goalsSection.getAttribute('data-open') === 'false') {
      await goalsSection.getByRole('button').first().click();
    }
    await openSubsection(page, 'right.focusAreas');
    await expect(page.getByTestId('focus-area-input')).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole('combobox', { name: /focus areas/i })).toBeVisible();
    await expect(goalsSection).toContainText(/all focus areas/i);

    for (let i = 1; i <= studySize; i += 1) {
      await sendTextAnswer(page, `Remediation study answer ${i}`);
      if (i < studySize) await expect(input).toBeEnabled({ timeout: 20000 });
    }
    const summary = page.getByTestId('session-summary-card');
    await expect(summary).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('summary-recommended')).toBeVisible();
    await expect(summary.getByRole('button', { name: /next set/i })).toBeVisible();
    await summary.getByRole('button', { name: /finish for today/i }).click();
    await expect(summary).toHaveCount(0, { timeout: 15000 });

    // PRC-01: complete a Practice set and see the session summary.
    const practicePlan = uiSession.mocks?.expectedSetPlan;
    expect(practicePlan).toBeTruthy();
    const practiceSize = practicePlan!.size;
    expect(practiceSize).toBeGreaterThan(0);
    await expect(page.getByRole('radio', { name: /Practice Mode/i })).toBeEnabled({ timeout: 30000 });
    await startPracticeMode(page);
    await expect(input).toBeEnabled({ timeout: 30000 });
    await completeCurrentSet(page, practiceSize, 'Remediation practice answer');
    await expect(summary).toBeVisible({ timeout: 30000 });

    // LFT-01: analytics and progress panels still render real counts.
    await openSubsection(page, 'left.sessionAnalytics');
    await expect(page.getByTestId('session-analytics')).toBeVisible({ timeout: 30000 });
    await openSubsection(page, 'left.progress');
    await expect(page.getByTestId('progress-panel')).toBeVisible({ timeout: 10000 });
    const db = getAdminClient();
    await expect.poll(async () => {
      const { data } = await db
        .from('learning_activities')
        .select('ended_at')
        .eq('user_id', uiSession.seeded.userId)
        .order('started_at', { ascending: false })
        .limit(1);
      return Boolean(data?.[0]?.ended_at);
    }, { timeout: 15000 }).toBe(true);
  });
});
