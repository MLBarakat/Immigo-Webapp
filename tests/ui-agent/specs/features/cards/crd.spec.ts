import { test, expect, FROZEN_NOW, mockActiveUserSessions } from '../../../fixtures/uiTest';
import { installEngineMocks } from '../../../fixtures/apiMocks';
import { sendTextAnswer, startPracticeMode, startStandardInterview } from '../../../fixtures/uiActions';
import { getAdminClient } from '../../../seed/seedPersona';

async function dismissDailyBrief(page: import('@playwright/test').Page): Promise<void> {
  const brief = page.getByTestId('daily-brief-card');
  await expect(brief).toBeVisible({ timeout: 30000 });
  await brief.getByRole('button', { name: /not now/i }).first().click();
  await expect(brief).toHaveCount(0);
}

test.describe('feature: cards (CRD)', () => {
  test.describe('P03 struggling learner', () => {
    test.use({ persona: 'P03-struggling' });

    test('CRD-03 Daily Brief shows yesterday strip, priorities, metrics, come-back', async ({ page, uiSession }) => {
      const card = page.getByTestId('daily-brief-card');
      await expect(card).toBeVisible({ timeout: 30000 });

      // Yesterday strip: P03 has a report for 2026-12-13 (1 correct, 3 incorrect → 4 answered).
      const yesterday = page.getByTestId('brief-yesterday');
      await expect(yesterday).toBeVisible({ timeout: 15000 });
      await expect(yesterday).toContainText('Practice · 4 answered · 1 correct');

      // Metrics reflect seeded weekly progress.
      await expect(page.getByTestId('brief-metrics')).toBeVisible();

      // Priorities: P03 has weak categories with due items.
      await expect(page.getByTestId('brief-priorities')).toBeVisible();

      // Come-back line when the engine provides one.
      if (uiSession.mocks?.expectation.comeBack) {
        await expect(page.getByTestId('brief-come-back')).toBeVisible();
      }

      // Sanity: the report row exists in the DB.
      const db = getAdminClient();
      await expect.poll(async () => {
        const { data } = await db
          .from('daily_progress_reports')
          .select('date')
          .eq('user_id', uiSession.seeded.userId)
          .limit(1);
        return data?.[0]?.date ?? null;
      }, { timeout: 15000 }).toBeTruthy();
    });
  });

  test.describe('P02 day 0', () => {
    test.use({ persona: 'P02-day0' });

    test('CRD-07 Interview Not Started card starts an interview row', async ({ page, uiSession }) => {
      await dismissDailyBrief(page);
      await startStandardInterview(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      await expect(page.getByTestId('activity-exit-button')).toBeVisible({ timeout: 10000 });

      await page.getByTestId('activity-exit-button').click();
      const dialog = page.getByTestId('activity-exit-dialog');
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).toContainText(/hasn't started yet/i);
      await dialog.getByRole('button', { name: /^exit$/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });

      const card = page.getByTestId('interview-not-started-card');
      await expect(card).toBeVisible({ timeout: 20000 });
      await card.getByRole('button', { name: /^start interview$/i }).click();
      await expect(card).toBeHidden({ timeout: 20000 });
      await expect(input).toBeEnabled({ timeout: 30000 });

      const db = getAdminClient();
      await expect.poll(async () => {
        const { data } = await db
          .from('mock_exams')
          .select('status')
          .eq('user_id', uiSession.seeded.userId)
          .order('created_at', { ascending: false })
          .limit(1);
        return data?.[0]?.status ?? null;
      }, { timeout: 15000 }).toBe('in_progress');
    });
  });

  test.describe('P09 budget met', () => {
    test.use({ persona: 'P09-budget-met' });

    test('CRD-11 Session summary recommends the bonus set first and keeps Finish for today', async ({ page, uiSession }) => {
      const setPlan = uiSession.mocks?.expectedSetPlan;
      expect(setPlan).toBeTruthy();
      expect(setPlan!.kind).toBe('bonus');
      const size = setPlan!.size;
      expect(size).toBeGreaterThan(0);

      await dismissDailyBrief(page);
      await startPracticeMode(page);
      for (let i = 1; i <= size; i += 1) {
        await sendTextAnswer(page, `Bonus brief answer ${i}`);
        if (i < size) {
          await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 20000 });
        }
      }
      const summary = page.getByTestId('session-summary-card');
      await expect(summary).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('summary-recommended')).toContainText(/bonus set/i);
      const grid = summary.getByTestId('card-action-grid').first();
      await expect(grid.getByRole('button').first()).toHaveText(/bonus set/i);
      await expect(summary.getByRole('button', { name: /finish for today/i })).toBeVisible();
    });

    test('CRD-04 Daily Brief stays suppressed when dismissed and while practice is in progress', async ({ page }) => {
      test.setTimeout(180000);
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      await brief.getByRole('button', { name: /not now/i }).first().click();
      await expect(brief).toHaveCount(0);

      // Dismissed per account-day: a reload does not bring it back.
      await page.reload();
      await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
      await expect(brief).toHaveCount(0);

      // An active practice session also keeps it suppressed.
      await startPracticeMode(page);
      await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
      await expect(brief).toHaveCount(0);

      // Reload with an in-progress activity still shows no Daily Brief.
      await page.reload();
      await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
      await expect(brief).toHaveCount(0);
    });
  });

  test.describe('P08 completed exam', () => {
    test.use({ persona: 'P08-interview-done' });

    test('CRD-09 interview report load failure shows error and retry loads the report', async ({ page, uiSession }) => {
      const brief = page.getByTestId('daily-brief-card');
      const marker = page.getByTestId('mock-exam-review-card');
      await expect(brief.or(marker).first()).toBeVisible({ timeout: 30000 });
      if (await brief.isVisible().catch(() => false)) {
        await brief.getByRole('button', { name: /not now/i }).first().click();
        await expect(brief).toHaveCount(0);
      }
      await expect(marker).toBeVisible({ timeout: 30000 });

      let failReview = true;
      let failedRequests = 0;
      await page.route('**/transcript', async (route) => {
        let body: Record<string, unknown> = {};
        try {
          body = route.request().postDataJSON() as Record<string, unknown>;
        } catch {
          body = {};
        }
        if (failReview && body.examReview === true) {
          failedRequests += 1;
          await route.fulfill({ status: 500, json: { error: 'Forced report load failure' } });
          return;
        }
        await route.fallback();
      });

      await marker.getByRole('button').first().click();
      const report = page.getByTestId('interview-report-card');
      await expect(report).toBeVisible({ timeout: 20000 });
      const alert = report.getByRole('alert');
      await expect(alert).toContainText(/we couldn’t load this report/i, { timeout: 30000 });
      expect(failedRequests).toBeGreaterThan(0);
      await expect(report.getByRole('button', { name: /try again/i })).toBeVisible();

      failReview = false;
      await report.getByRole('button', { name: /try again/i }).click();
      await expect(report.getByRole('alert')).toHaveCount(0, { timeout: 20000 });
      const review = uiSession.mocks?.examReview;
      expect(review).toBeTruthy();
      const civics = review!.scorecard.civics as { correct: number; total: number };
      await expect(report).toContainText(new RegExp(`${civics.correct}\\s*(/|of|out of)\\s*${civics.total}`), { timeout: 20000 });
    });
  });

  test.describe('P03 struggling learner active practice', () => {
    test.use({ persona: 'P03-struggling' });

    test('CRD-14 a second tab shows the in-progress banner and Continue resumes the activity', async ({ page, context, uiSession }) => {
      test.setTimeout(180000);
      await dismissDailyBrief(page);
      await startPracticeMode(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      await sendTextAnswer(page, 'First tab started this practice.');

      const second = await context.newPage();
      await second.clock.setFixedTime(FROZEN_NOW);
      await mockActiveUserSessions(second);
      const secondMocks = await installEngineMocks(second, { userId: uiSession.seeded.userId });
      expect(secondMocks.expectedSetPlan).toBeTruthy();
      await second.goto('/');

      const card = second.getByTestId('activity-in-progress-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      await expect(card.getByRole('button', { name: /continue practice/i })).toBeVisible();
      await expect(card.getByRole('button', { name: /end practice/i })).toBeVisible();

      await card.getByRole('button', { name: /continue practice/i }).click();
      await expect(card).toHaveCount(0, { timeout: 20000 });
      const secondInput = second.getByTestId('centerpanel-input');
      await expect(secondInput).toBeEnabled({ timeout: 30000 });
      await second.close();
    });
  });

  test.describe('P10 very active learner', () => {
    test.use({ persona: 'P10-very-active' });

    test('CRD-12 past soft guidance puts Finish for today first and keeps the bonus set available', async ({ page, uiSession }) => {
      test.setTimeout(240000);
      const setPlan = uiSession.mocks?.expectedSetPlan;
      expect(setPlan).toBeTruthy();
      expect(setPlan!.kind).toBe('bonus');
      expect(setPlan!.finishFirst).toBe(true);
      const size = setPlan!.size;
      expect(size).toBeGreaterThan(0);

      await dismissDailyBrief(page);
      await startPracticeMode(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      for (let i = 1; i <= size; i += 1) {
        await sendTextAnswer(page, `Soft guidance answer ${i}`);
        if (i < size) await expect(input).toBeEnabled({ timeout: 20000 });
      }

      const summary = page.getByTestId('session-summary-card');
      await expect(summary).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('summary-recommended')).toContainText(/finish for today/i);
      const grid = summary.getByTestId('card-action-grid').first();
      await expect(grid.getByRole('button')).toHaveCount(2);
      await expect(grid.getByRole('button').first()).toHaveText(/finish for today/i);
      await expect(grid.getByRole('button').nth(1)).toHaveText(/bonus set/i);
      await expect(grid.getByRole('button').nth(1)).toBeEnabled();
      // Today's total includes this set on top of the seeded answers.
      const answeredToday = uiSession.mocks!.expectation.practiceAnsweredToday + size;
      await expect(summary.getByTestId('summary-today-progress')).toContainText(String(answeredToday));
    });
  });

  test.describe('P05 returning learner', () => {
    test.use({ persona: 'P05-returning' });

    test('CRD-13 action buttons have equal width and at least 44px touch targets on mobile', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const brief = page.getByTestId('welcome-back-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      const grid = brief.getByTestId('card-action-grid').first();
      const buttons = grid.getByRole('button');
      await expect(buttons.first()).toBeVisible({ timeout: 10000 });

      await expect.poll(async () => {
        const boxes = await buttons.evaluateAll((elements) => elements.map((element) => {
          const rect = element.getBoundingClientRect();
          return { width: rect.width, height: rect.height };
        }));
        if (boxes.length < 2) return false;
        const widths = boxes.map((box) => box.width);
        return Math.max(...widths) - Math.min(...widths) <= 1
          && boxes.every((box) => box.width >= 44 && box.height >= 44);
      }, { timeout: 10000 }).toBe(true);
    });
  });
});
