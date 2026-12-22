import { test, expect } from '../../../fixtures/uiTest';
import { sendTextAnswer, startStandardInterview } from '../../../fixtures/uiActions';
import { getAdminClient } from '../../../seed/seedPersona';

async function dismissDailyBrief(page: import('@playwright/test').Page): Promise<void> {
  const brief = page.getByTestId('daily-brief-card');
  await expect(brief).toBeVisible({ timeout: 30000 });
  await brief.getByRole('button', { name: /not now/i }).first().click();
  await expect(brief).toHaveCount(0);
}

test.describe('feature: interview', () => {
  test.describe('P02 day 0', () => {
    test.use({ persona: 'P02-day0' });

    test('INT-02 answering all questions completes the exam and shows the report', async ({ page, uiSession }) => {
      test.setTimeout(240000);
      const brief = page.getByTestId('daily-brief-card');
      await expect(page.getByTestId('recommended-next-step').or(brief).first()).toBeVisible({ timeout: 30000 });
      await dismissDailyBrief(page);

      await startStandardInterview(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });

      const mocks = uiSession.mocks;
      expect(mocks).toBeTruthy();
      const total = mocks!.interview.total;
      expect(total).toBeGreaterThan(0);

      const db = getAdminClient();
      for (let i = 1; i <= total; i += 1) {
        await sendTextAnswer(page, `Interview answer ${i}`);
        if (i < total) {
          await expect(input).toBeEnabled({ timeout: 20000 });
        }
      }

      await expect(page.getByTestId('interview-report-card')).toHaveCount(0);
      const reviewLink = page.getByRole('button', { name: /review this exam/i }).last();
      await expect(reviewLink).toBeVisible({ timeout: 30000 });
      await reviewLink.click();
      await expect(page.getByTestId('interview-report-card')).toBeVisible({ timeout: 30000 });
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

  test.describe('P07 paused interview', () => {
    test.use({ persona: 'P07-interview-paused' });

    test('INT-03 exiting mid-interview keeps the resume index for the next visit', async ({ page, uiSession }) => {
      const card = page.getByTestId('resume-interview-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      await card.getByRole('button', { name: /^resume$/i }).click();
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });

      const db = getAdminClient();
      const { data: before } = await db
        .from('mock_exams')
        .select('id, current_index')
        .eq('user_id', uiSession.seeded.userId)
        .eq('status', 'in_progress')
        .limit(1);
      const examId = String(before?.[0]?.id ?? '');
      const startIndex = Number(before?.[0]?.current_index ?? 0);
      expect(examId).not.toBe('');

      await sendTextAnswer(page, 'I am ready for the next question.');
      await expect(input).toBeEnabled({ timeout: 20000 });

      await page.getByTestId('activity-exit-button').click();
      const dialog = page.getByTestId('activity-exit-dialog');
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).toContainText(/exit this interview/i);
      await expect(dialog).toContainText(/progress is saved/i);
      await dialog.getByRole('button', { name: /^exit$/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });

      const expectedIndex = startIndex + 1;
      await expect.poll(async () => {
        const { data } = await db.from('mock_exams').select('status, current_index').eq('id', examId).maybeSingle();
        return data ? { status: data.status, index: Number(data.current_index) } : null;
      }, { timeout: 15000 }).toEqual({ status: 'in_progress', index: expectedIndex });

      await page.reload();
      const reloaded = page.getByTestId('resume-interview-card');
      await expect(reloaded).toBeVisible({ timeout: 30000 });
      await expect(reloaded).toContainText(new RegExp(`${expectedIndex}\\s*answered`));
      await expect(reloaded.getByRole('button', { name: /^resume$/i })).toBeVisible();
    });

    test('INT-05 cross-version resume switches the bank and resumes without a version error', async ({ page, uiSession }) => {
      const db = getAdminClient();
      const { error } = await db
        .from('user_settings')
        .update({ question_bank_test_version: '2008' } as never)
        .eq('user_id', uiSession.seeded.userId);
      expect(error).toBeNull();
      // P07 has no seeded session row; let the app create today's session first,
      // then mirror the saved 2008 bank edition into the daily session, as the
      // settings-switch flow does, and reload the cross-version state.
      await page.reload();
      await expect(page.getByTestId('resume-interview-card')).toBeVisible({ timeout: 30000 });
      const { data: sessionRows, error: sessionError } = await db
        .from('sessions')
        .update({ test_version: '2008' } as never)
        .eq('user_id', uiSession.seeded.userId)
        .select('id, test_version');
      expect(sessionError).toBeNull();
      expect(sessionRows?.length ?? 0).toBeGreaterThan(0);

      await page.reload();
      const card = page.getByTestId('resume-interview-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      await expect(card).toContainText(/2020/);
      await expect(card).toContainText(/resuming switches your question bank to 2020/i);

      await card.getByRole('button', { name: /^resume$/i }).click();
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      await expect(card).toHaveCount(0);
      await expect(page.getByRole('alert')).toHaveCount(0);

      await expect.poll(async () => {
        const { data: settings } = await db
          .from('user_settings')
          .select('question_bank_test_version')
          .eq('user_id', uiSession.seeded.userId)
          .maybeSingle();
        const { data: exams } = await db
          .from('mock_exams')
          .select('status, test_version')
          .eq('user_id', uiSession.seeded.userId)
          .order('created_at', { ascending: false })
          .limit(1);
        return {
          setting: settings?.question_bank_test_version ?? null,
          status: exams?.[0]?.status ?? null,
          version: exams?.[0]?.test_version ?? null,
        };
      }, { timeout: 15000 }).toEqual({ setting: '2020', status: 'in_progress', version: '2020' });
    });
  });
});
