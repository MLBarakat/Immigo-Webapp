import { test, expect } from '../../../fixtures/uiTest';
import { sendTextAnswer, startPracticeMode } from '../../../fixtures/uiActions';
import { getAdminClient } from '../../../seed/seedPersona';

async function dismissDailyBrief(page: import('@playwright/test').Page): Promise<void> {
  const brief = page.getByTestId('daily-brief-card');
  await expect(brief).toBeVisible({ timeout: 30000 });
  await brief.getByRole('button', { name: /not now/i }).first().click();
  await expect(brief).toHaveCount(0);
}

test.describe('feature: practice and study', () => {
  test.describe('P03 struggling learner', () => {
    test.use({ persona: 'P03-struggling' });

    test('PRC-02 study set ends naturally and offers the engine next-step options', async ({ page, uiSession }) => {
      test.setTimeout(180000);
      const setPlan = uiSession.mocks?.expectedStudySetPlan;
      expect(setPlan).toBeTruthy();
      const size = setPlan!.size;
      expect(size).toBeGreaterThan(0);

      await dismissDailyBrief(page);
      await expect(page.getByRole('radio', { name: /Study Mode/i })).toBeEnabled({ timeout: 30000 });
      await page.locator('label').filter({ hasText: /Study Mode/i }).first().click();
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      await expect(input).toHaveAttribute('placeholder', 'Type your answer or ask a question…');

      for (let i = 1; i <= size; i += 1) {
        await sendTextAnswer(page, `Study answer ${i}`);
        if (i < size) {
          await expect(input).toBeEnabled({ timeout: 20000 });
        }
      }
      const summary = page.getByTestId('session-summary-card');
      await expect(summary).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('summary-recommended')).toBeVisible();
      await expect(summary.getByRole('button', { name: /next set/i })).toBeVisible();
      await expect(summary.getByRole('button', { name: /finish for today/i })).toBeVisible();
    });

    test('PRC-06 exit works from practice, study and interview modes', async ({ page, uiSession }) => {
      test.setTimeout(180000);
      const db = getAdminClient();
      const latestActivity = async () => {
        const { data } = await db
          .from('learning_activities')
          .select('mode, ended_at, outcome')
          .eq('user_id', uiSession.seeded.userId)
          .order('started_at', { ascending: false })
          .limit(1);
        return data?.[0] ?? null;
      };

      await dismissDailyBrief(page);

      // Practice: cancel keeps the session; confirm ends it.
      await startPracticeMode(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      await page.getByTestId('activity-exit-button').click();
      let dialog = page.getByTestId('activity-exit-dialog');
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).toContainText(/end this practice\?/i);
      await dialog.getByRole('button', { name: /keep going/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });
      await expect(input).toBeEnabled();

      await page.getByTestId('activity-exit-button').click();
      dialog = page.getByTestId('activity-exit-dialog');
      await expect(dialog).toContainText(/end this practice\?/i);
      await dialog.getByRole('button', { name: /^end practice$/i }).click();
      await expect(page.getByTestId('ended-composer')).toHaveAttribute('data-situation', 'practiceEnded', { timeout: 20000 });
      await expect.poll(async () => {
        const row = await latestActivity();
        return row ? { mode: row.mode, ended: Boolean(row.ended_at), outcome: row.outcome } : null;
      }, { timeout: 15000 }).toEqual({ mode: 'practice', ended: true, outcome: 'exited' });

      // Study: confirm ends it.
      await expect(page.getByRole('radio', { name: /Study Mode/i })).toBeEnabled({ timeout: 30000 });
      await page.locator('label').filter({ hasText: /Study Mode/i }).first().click();
      await expect(input).toBeEnabled({ timeout: 30000 });
      await expect(input).toHaveAttribute('placeholder', 'Type your answer or ask a question…');
      await page.getByTestId('activity-exit-button').click();
      dialog = page.getByTestId('activity-exit-dialog');
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).toContainText(/end this study session\?/i);
      await dialog.getByRole('button', { name: /^end study$/i }).click();
      await expect(page.getByTestId('ended-composer')).toHaveAttribute('data-situation', 'studyEnded', { timeout: 20000 });
      await expect.poll(async () => {
        const row = await latestActivity();
        return row ? { mode: row.mode, ended: Boolean(row.ended_at), outcome: row.outcome } : null;
      }, { timeout: 15000 }).toEqual({ mode: 'study', ended: true, outcome: 'exited' });

      // Interview: zero answers ends the activity and offers the not-started card.
      await expect(page.getByRole('radio', { name: /Interview Simulation/i })).toBeEnabled({ timeout: 30000 });
      await page.locator('label').filter({ hasText: /Interview Simulation/i }).first().click();
      await expect(input).toBeEnabled({ timeout: 30000 });
      await expect(page.getByTestId('activity-exit-button')).toBeVisible({ timeout: 10000 });
      await page.getByTestId('activity-exit-button').click();
      dialog = page.getByTestId('activity-exit-dialog');
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).toContainText(/exit this interview\?/i);
      await expect(dialog).toContainText(/hasn't started yet/i);
      await dialog.getByRole('button', { name: /^exit$/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });
      await expect(page.getByTestId('interview-not-started-card')).toBeVisible({ timeout: 20000 });
      await expect.poll(async () => {
        const row = await latestActivity();
        return row ? { mode: row.mode, ended: Boolean(row.ended_at), outcome: row.outcome } : null;
      }, { timeout: 15000 }).toEqual({ mode: 'standard', ended: true, outcome: 'exited' });
    });
  });

  test.describe('P06 special 65/20 learner', () => {
    test.use({ persona: 'P06-special-65-20' });

    test('PRC-04 reduced exam and set plan match the 65/20 exception rules and wording', async ({ page, uiSession }) => {
      test.setTimeout(240000);
      const db = getAdminClient();
      const { data: settings } = await db
        .from('user_settings')
        .select('age_residency_exception')
        .eq('user_id', uiSession.seeded.userId)
        .maybeSingle();
      expect(settings?.age_residency_exception).toBe('special_65_20');

      const mocks = uiSession.mocks;
      expect(mocks).toBeTruthy();
      expect(mocks!.expectation.plan.examFormat).toMatchObject({
        testVersion: '2020',
        poolKind: 'special_65_20',
        poolSize: 20,
        questionsAsked: 10,
        passMark: 6,
        failAtIncorrect: 5,
        englishRequired: false,
      });
      const setPlan = mocks!.expectedSetPlan;
      expect(setPlan).toBeTruthy();
      expect(setPlan).toMatchObject({
        size: 5,
        kind: 'core',
        estMinutes: 4,
        reasons: ['final_week', 'weekly_share'],
      });

      const brief = page.getByTestId('daily-brief-card');
      await expect(page.getByTestId('recommended-next-step').or(brief).first()).toBeVisible({ timeout: 30000 });
      if (await brief.isVisible().catch(() => false)) {
        await brief.getByRole('button', { name: /not now/i }).first().click();
        await expect(brief).toHaveCount(0);
      }

      const section = page.getByTestId('panel-section-right.learningProfile');
      await expect(section).toBeVisible({ timeout: 30000 });
      if (await section.getAttribute('data-open') === 'false') {
        await section.getByRole('button').first().click();
      }
      const profile = page.getByTestId('learning-profile');
      await expect(profile).toBeVisible({ timeout: 15000 });
      await expect(profile).toContainText('65 or older, green card for 20+ years');

      await startPracticeMode(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      for (let i = 1; i <= setPlan!.size; i += 1) {
        await sendTextAnswer(page, `65/20 practice answer ${i}`);
        if (i < setPlan!.size) await expect(input).toBeEnabled({ timeout: 20000 });
      }
      const summary = page.getByTestId('session-summary-card');
      await expect(summary).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('summary-set-plan')).toContainText('Next set: 5 questions, about 4 min');
    });
  });

  test.describe('P09 budget met', () => {
    test.use({ persona: 'P09-budget-met' });

    test('PRC-03 bonus set starts with its own size after the budget is met', async ({ page, uiSession }) => {
      test.setTimeout(240000);
      const setPlan = uiSession.mocks?.expectedSetPlan;
      expect(setPlan).toBeTruthy();
      expect(setPlan!.kind).toBe('bonus');
      const size = setPlan!.size;
      expect(size).toBeGreaterThan(0);

      await dismissDailyBrief(page);
      await startPracticeMode(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      for (let i = 1; i <= size; i += 1) {
        await sendTextAnswer(page, `First set answer ${i}`);
        if (i < size) await expect(input).toBeEnabled({ timeout: 20000 });
      }
      const summary = page.getByTestId('session-summary-card');
      await expect(summary).toBeVisible({ timeout: 30000 });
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

      for (let i = 1; i <= size; i += 1) {
        await sendTextAnswer(page, `Bonus set answer ${i}`);
        if (i < size) await expect(input).toBeEnabled({ timeout: 20000 });
      }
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
});
