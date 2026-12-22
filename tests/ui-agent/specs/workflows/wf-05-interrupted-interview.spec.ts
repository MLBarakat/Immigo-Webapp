import { test, expect } from '../../fixtures/uiTest';
import { sendTextAnswer } from '../../fixtures/uiActions';
import { getAdminClient } from '../../seed/seedPersona';

test.describe('workflow: WF-05 interrupted interview and resume', () => {
  test.use({ persona: 'P07-interview-paused' });

  test('WF-05 exit mid-interview, resume next visit, finish and show report', async ({ page, uiSession }) => {
    test.setTimeout(240000);
    const db = getAdminClient();
    const card = page.getByTestId('resume-interview-card');
    await expect(card).toBeVisible({ timeout: 30000 });
    await expect(card.getByRole('button', { name: /^resume$/i })).toBeVisible();

    // Resume the paused attempt and answer one more question.
    await card.getByRole('button', { name: /^resume$/i }).click();
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });
    const { data: before } = await db
      .from('mock_exams')
      .select('id, current_index, question_ids')
      .eq('user_id', uiSession.seeded.userId)
      .eq('status', 'in_progress')
      .limit(1);
    const examId = String(before?.[0]?.id ?? '');
    const startIndex = Number(before?.[0]?.current_index ?? 0);
    const total = Array.isArray(before?.[0]?.question_ids) ? before![0].question_ids.length : 10;
    expect(examId).not.toBe('');
    await sendTextAnswer(page, 'I am ready for the next question.');
    await expect(input).toBeEnabled({ timeout: 20000 });

    // CTR-11 / INT-03: exit keeps the incremented index.
    await page.getByTestId('activity-exit-button').click();
    const dialog = page.getByTestId('activity-exit-dialog');
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(dialog).toContainText(/exit this interview/i);
    await expect(dialog).toContainText(/progress is saved/i);
    await dialog.getByRole('button', { name: /^exit$/i }).click();
    await expect(dialog).toBeHidden({ timeout: 10000 });
    const afterExitIndex = startIndex + 1;
    await expect.poll(async () => {
      const { data } = await db.from('mock_exams').select('status, current_index').eq('id', examId).maybeSingle();
      return data ? { status: data.status, index: Number(data.current_index) } : null;
    }, { timeout: 15000 }).toEqual({ status: 'in_progress', index: afterExitIndex });

    // Next visit shows the Resume card with the saved index.
    await page.reload();
    const reloaded = page.getByTestId('resume-interview-card');
    await expect(reloaded).toBeVisible({ timeout: 30000 });
    await expect(reloaded).toContainText(new RegExp(`${afterExitIndex}\\s*answered`));
    await reloaded.getByRole('button', { name: /^resume$/i }).click();
    await expect(input).toBeEnabled({ timeout: 30000 });

    // Finish the remaining questions and open the report.
    const remaining = Math.max(0, total - afterExitIndex);
    for (let i = 1; i <= remaining; i += 1) {
      await sendTextAnswer(page, `Resume finish answer ${i}`);
      if (i < remaining) await expect(input).toBeEnabled({ timeout: 20000 });
    }
    await expect(page.getByTestId('interview-report-card')).toHaveCount(0);
    const reviewLink = page.getByRole('button', { name: /review this exam/i }).last();
    await expect(reviewLink).toBeVisible({ timeout: 30000 });
    await reviewLink.click();
    await expect(page.getByTestId('interview-report-card')).toBeVisible({ timeout: 30000 });
    await expect.poll(async () => {
      const { data } = await db.from('mock_exams').select('status').eq('id', examId).maybeSingle();
      return data?.status ?? null;
    }, { timeout: 15000 }).toBe('completed');
  });
});
