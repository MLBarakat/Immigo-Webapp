import { test, expect } from '../../../fixtures/uiTest';
import type { Page } from '@playwright/test';
import { getAdminClient } from '../../../seed/seedPersona';

/**
 * Interview report and next-step decisions on a learner who has a finished,
 * not-yet-decided interview (persona P08). These ports replace the legacy
 * workspace-cards cases E10, E11, E12 (Practice, Study, New interview), E14,
 * E15 and E22. The database is the oracle for what was saved.
 */
test.describe('feature: interview report decisions', () => {
  test.use({ persona: 'P08-interview-done' });

  const latestExam = async (userId: string) => {
    const { data, error } = await getAdminClient()
      .from('mock_exams')
      .select('id, status, review_decision, review_decision_note, review_decision_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error) throw error;
    return data?.[0] ?? null;
  };

  const examCount = async (userId: string, status: string) => {
    const { count, error } = await getAdminClient()
      .from('mock_exams')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('status', status);
    if (error) throw error;
    return count ?? 0;
  };

  async function openReport(page: Page) {
    const brief = page.getByTestId('daily-brief-card');
    const marker = page.getByTestId('mock-exam-review-card');
    await expect(brief.or(marker).first()).toBeVisible({ timeout: 30000 });
    if (await brief.isVisible().catch(() => false)) {
      await brief.getByRole('button', { name: /not now/i }).first().click();
      await expect(brief).toHaveCount(0);
    }
    await expect(marker).toBeVisible({ timeout: 30000 });
    await marker.getByRole('button').first().click();
    const report = page.getByTestId('interview-report-card');
    await expect(report).toBeVisible({ timeout: 20000 });
    return { report, marker, next: report.getByRole('region', { name: /choose the next step/i }) };
  }

  async function saveChoice(next: import('@playwright/test').Locator, choice: RegExp) {
    await expect(next).toBeVisible({ timeout: 20000 });
    await next.getByRole('button', { name: choice }).first().click();
    await next.getByRole('button', { name: /^save$/i }).click();
  }

  test('INT-10 saving Practice records the decision with the default focus', async ({ page, uiSession }) => {
    test.setTimeout(180000);
    const { report, next } = await openReport(page);
    await saveChoice(next, /^practice/i);
    await expect(report).toBeHidden({ timeout: 20000 });
    await expect.poll(async () => (await latestExam(uiSession.seeded.userId))?.review_decision, { timeout: 15000 }).toBe('practice');
    const row = await latestExam(uiSession.seeded.userId);
    expect(row?.review_decision_note, 'default focus is all areas').toBe('All focus areas');
    expect(row?.review_decision_at).toBeTruthy();
  });

  test('INT-10 saving Study records the decision with the default focus', async ({ page, uiSession }) => {
    test.setTimeout(180000);
    const { report, next } = await openReport(page);
    await saveChoice(next, /^study/i);
    await expect(report).toBeHidden({ timeout: 20000 });
    await expect.poll(async () => (await latestExam(uiSession.seeded.userId))?.review_decision, { timeout: 15000 }).toBe('study');
    expect((await latestExam(uiSession.seeded.userId))?.review_decision_note).toBe('All focus areas');
  });

  test('INT-11 saving New interview records the decision and starts the next interview', async ({ page, uiSession }) => {
    test.setTimeout(180000);
    const userId = uiSession.seeded.userId;
    const before = await examCount(userId, 'in_progress');
    const { report, next } = await openReport(page);
    await saveChoice(next, /new interview/i);
    await expect(report).toBeHidden({ timeout: 30000 });
    await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
    await expect.poll(() => examCount(userId, 'in_progress'), { timeout: 15000 }).toBe(before + 1);
    const decided = await getAdminClient()
      .from('mock_exams')
      .select('review_decision')
      .eq('user_id', userId)
      .eq('status', 'completed');
    expect((decided.data ?? []).map((row) => row.review_decision)).toContain('new_interview');
  });

  test('INT-12 a saved New interview choice survives a failed start and the retry starts it', async ({ page, uiSession }) => {
    test.setTimeout(180000);
    const userId = uiSession.seeded.userId;
    let failStarts = true;
    let failedStarts = 0;
    await page.route('**/transcript', async (route) => {
      let body: Record<string, unknown> = {};
      try { body = route.request().postDataJSON() as Record<string, unknown>; } catch { body = {}; }
      if (body.sessionStart === true && failStarts) {
        failedStarts += 1;
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'start failed' }) });
        return;
      }
      await route.fallback();
    });

    const before = await examCount(userId, 'in_progress');
    const { report, next } = await openReport(page);
    await saveChoice(next, /new interview/i);

    // The decision is saved even though the next interview could not start.
    await expect(report).toContainText(/you chose to start a new interview simulation/i, { timeout: 20000 });
    await expect(report.getByRole('alert')).toBeVisible();
    expect(failedStarts).toBeGreaterThan(0);
    expect((await latestExam(userId))?.review_decision).toBe('new_interview');
    expect(await examCount(userId, 'in_progress'), 'nothing started yet').toBe(before);

    failStarts = false;
    await report.getByRole('button', { name: /try again/i }).click();
    await expect(report).toBeHidden({ timeout: 30000 });
    await expect.poll(() => examCount(userId, 'in_progress'), { timeout: 15000 }).toBe(before + 1);
    // Retrying did not save a second decision.
    const completed = await getAdminClient().from('mock_exams').select('review_decision').eq('user_id', userId).eq('status', 'completed');
    expect((completed.data ?? []).filter((row) => row.review_decision === 'new_interview')).toHaveLength(1);
  });

  test('INT-13 the report expands question-by-question outcomes with the question and the answer', async ({ page, uiSession }) => {
    test.setTimeout(180000);
    const { report } = await openReport(page);
    await report.getByText(/question-by-question/i).click();

    const review = uiSession.mocks?.examReview;
    expect(review, 'seeded exam review').toBeTruthy();
    const outcomes = review!.questionOutcomes as Array<Record<string, unknown>>;
    expect(outcomes.length).toBeGreaterThan(0);
    const first = outcomes[0];
    const questionText = String(first.question ?? first.questionText ?? '');
    expect(questionText, 'seeded outcome has question text').not.toBe('');
    await expect(report).toContainText(questionText);
  });

  test('INT-14 after a reload the report does not reopen by itself and the saved choice is shown when reopened', async ({ page, uiSession }) => {
    test.setTimeout(180000);
    const starts = () => uiSession.mocks!.requests.transcript.filter((request) => request.sessionStart === true).length;
    const { report, next } = await openReport(page);
    const startsBefore = starts();
    await saveChoice(next, /finish for now/i);
    await expect(report).toBeHidden({ timeout: 20000 });
    await expect.poll(async () => (await latestExam(uiSession.seeded.userId))?.review_decision, { timeout: 15000 }).toBe('finish_for_now');
    // Finishing for now closes without another prompt or a new session start.
    expect(starts()).toBe(startsBefore);

    await page.reload();
    await expect(page.getByTestId('interview-report-card')).toBeHidden();
    const brief = page.getByTestId('daily-brief-card');
    const marker = page.getByTestId('mock-exam-review-card');
    await expect(brief.or(marker).first()).toBeVisible({ timeout: 30000 });
    if (await brief.isVisible().catch(() => false)) {
      await brief.getByRole('button', { name: /not now/i }).first().click();
    }
    await expect(marker).toBeVisible({ timeout: 30000 });
    await marker.getByRole('button').first().click();
    await expect(page.getByTestId('interview-report-card')).toBeVisible();
    await expect(page.getByTestId('interview-report-card')).toContainText(/you chose to finish for now|your choice is saved/i);
  });

  test('INT-15 one report card at desktop and phone width; Escape closes it and the marker reopens it', async ({ page }) => {
    test.setTimeout(180000);
    const { report, marker } = await openReport(page);
    await expect(page.getByTestId('interview-report-card')).toHaveCount(1);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId('interview-report-card')).toHaveCount(1);
    await expect(report).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(report).toBeHidden({ timeout: 10000 });
    await expect(marker).toBeVisible();

    await marker.getByRole('button').first().click();
    await expect(page.getByTestId('interview-report-card')).toHaveCount(1);
    await expect(report).toBeVisible();
  });
});
