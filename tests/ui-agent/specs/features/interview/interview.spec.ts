import { test, expect } from '../../../fixtures/uiTest';
import { openSubsection, sendTextAnswer, startStandardInterview } from '../../../fixtures/uiActions';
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
      // The link lives on the feedback bubble: no standalone marker message is stored.
      const stored = await db.from('messages').select('content, actions').eq('user_id', uiSession.seeded.userId);
      expect(stored.error).toBeNull();
      expect((stored.data ?? []).some((row) => String(row.content).includes('[[MOCK_EXAM_REVIEW:'))).toBe(false);
      expect((stored.data ?? []).some((row) => JSON.stringify(row.actions ?? []).includes('mock_exam') || JSON.stringify(row.actions ?? []).toLowerCase().includes('review'))).toBe(true);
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

    test('INT-07 the English simulation toggle controls whether the reading stage appears', async ({ page, uiSession }) => {
      test.setTimeout(240000);
      const mocks = uiSession.mocks;
      expect(mocks).toBeTruthy();
      const db = getAdminClient();
      const latestExam = async () => {
        const { data } = await db
          .from('mock_exams')
          .select('status, include_english_simulation, english_stage')
          .eq('user_id', uiSession.seeded.userId)
          .order('created_at', { ascending: false })
          .limit(1);
        const row = data?.[0];
        return row ? {
          status: row.status,
          englishIncluded: row.include_english_simulation === true,
          stage: row.english_stage ?? null,
        } : null;
      };

      // Wait for the brief itself: checking visibility once races the fetch.
      await dismissDailyBrief(page);
      // The toggle lives in the Question Bank subsection, which starts collapsed.
      await openSubsection(page, 'right.questionBank');
      const checkbox = page.getByLabel(/include reading and writing practice/i);
      await expect(checkbox).toBeVisible({ timeout: 30000 });
      await expect(checkbox).not.toBeChecked();
      mocks!.expectation.plan.examFormat.questionsAsked = 4;

      // Toggle off: completing civics completes the exam with no English stage.
      await startStandardInterview(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      for (let i = 1; i <= 4; i += 1) {
        await sendTextAnswer(page, `No-English civics answer ${i}`);
        if (i < 4) await expect(input).toBeEnabled({ timeout: 20000 });
      }
      await expect(page.getByRole('button', { name: /review this exam/i }).last()).toBeVisible({ timeout: 30000 });
      await expect.poll(latestExam, { timeout: 15000 }).toEqual({
        status: 'completed',
        englishIncluded: false,
        stage: 'none',
      });
      await expect(page.getByText(/start voice for reading/i)).toHaveCount(0);
      await page.getByRole('button', { name: /review this exam/i }).last().click();
      const report = page.getByTestId('interview-report-card');
      await expect(report).toBeVisible({ timeout: 30000 });
      await expect(report.getByText(/reading practice/i)).toHaveCount(0);
      await report.getByRole('button', { name: /close/i }).first().click();
      await expect(report).toHaveCount(0, { timeout: 10000 });

      // Toggle on: after civics, the reading stage actions appear instead of completing.
      await page.reload();
      await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
      // A completed exam today means the same-day Welcome back card shows
      // instead of the Daily Brief (F-19). Wait for whichever card applies.
      const afterReloadCard = page.getByTestId('welcome-back-card').or(page.getByTestId('daily-brief-card')).first();
      await expect(afterReloadCard).toBeVisible({ timeout: 30000 });
      await afterReloadCard.getByRole('button', { name: /not now/i }).first().click();
      await expect(afterReloadCard).toHaveCount(0);
      await openSubsection(page, 'right.questionBank');
      await checkbox.check();
      await expect(checkbox).toBeChecked();
      await expect.poll(async () => {
        const { data } = await db
          .from('user_settings')
          .select('include_english_simulation')
          .eq('user_id', uiSession.seeded.userId)
          .maybeSingle();
        return data?.include_english_simulation ?? null;
      }, { timeout: 15000 }).toBe(true);

      await startStandardInterview(page);
      await expect(input).toBeEnabled({ timeout: 30000 });
      for (let i = 1; i <= 4; i += 1) {
        await sendTextAnswer(page, `English-enabled civics answer ${i}`);
        if (i < 4) await expect(input).toBeEnabled({ timeout: 20000 });
      }
      await expect(page.getByRole('button', { name: /start voice for reading/i })).toBeVisible({ timeout: 30000 });
      await expect(page.getByRole('button', { name: /skip reading practice/i })).toBeVisible();
      await expect(page.getByText(/next is english reading practice/i)).toBeVisible();
      await expect.poll(latestExam, { timeout: 15000 }).toEqual({
        status: 'in_progress',
        englishIncluded: true,
        stage: 'reading',
      });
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

    test('INT-09 Pause and switch leaves a paused notice with the answered count; Resume continues and Dismiss hides it', async ({ page, uiSession }) => {
      test.setTimeout(240000);
      const db = getAdminClient();
      const card = page.getByTestId('resume-interview-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      await card.getByRole('button', { name: /^resume$/i }).click();
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      await sendTextAnswer(page, 'One more answer before switching.');
      await expect(input).toBeEnabled({ timeout: 20000 });

      const examIndex = async () => {
        const { data } = await db.from('mock_exams').select('status, current_index')
          .eq('user_id', uiSession.seeded.userId).eq('status', 'in_progress').limit(1);
        return data?.[0] ? { status: data[0].status, index: Number(data[0].current_index) } : null;
      };
      const paused = await examIndex();
      expect(paused?.status).toBe('in_progress');

      // Switch to Practice mid-interview: the dialog offers Pause and switch.
      await page.locator('label').filter({ hasText: /Practice Mode/i }).first().click();
      const dialog = page.getByTestId('activity-exit-dialog');
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expect(dialog).toContainText(/end this interview simulation and start practice/i);
      await dialog.getByRole('button', { name: /^pause and switch$/i }).click();
      await expect(dialog).toBeHidden({ timeout: 20000 });

      const notice = page.getByRole('status').filter({ hasText: /interview paused/i }).first();
      await expect(notice).toBeVisible({ timeout: 15000 });
      const shown = Number(/(\d+)\s+answered/i.exec((await notice.textContent()) ?? '')?.[1] ?? '-1');
      expect(shown).toBeGreaterThan(0);
      const after = await examIndex();
      expect(after?.status).toBe('in_progress');
      expect(after?.index).toBe(paused?.index);

      // The chosen mode (Practice) is now the running activity; the interview is
      // only paused, and Resume on the notice is the way back into it.
      await expect(page.getByTestId('activity-exit-button')).toHaveAccessibleName(/exit practice/i, { timeout: 15000 });
      await notice.getByRole('button', { name: /^resume$/i }).click();
      await expect(page.getByTestId('activity-exit-button')).toHaveAccessibleName(/exit interview/i, { timeout: 30000 });
      await expect(input).toBeEnabled({ timeout: 30000 });
      await expect(notice).toBeHidden({ timeout: 10000 });

      // Pause again and dismiss the notice: it goes away and the exam stays resumable.
      await page.locator('label').filter({ hasText: /Study Mode/i }).first().click();
      await page.getByTestId('activity-exit-dialog').getByRole('button', { name: /^pause and switch$/i }).click();
      await expect(notice).toBeVisible({ timeout: 15000 });
      await page.getByRole('button', { name: /dismiss pause notice/i }).click();
      await expect(notice).toBeHidden({ timeout: 10000 });
      expect((await examIndex())?.status).toBe('in_progress');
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

  test.describe('P08 completed exam', () => {
    test.use({ persona: 'P08-interview-done' });

    test('INT-08 report decision: Back saves nothing, Save is final, and the saved choice replaces the buttons', async ({ page, uiSession }) => {
      test.setTimeout(180000);
      const db = getAdminClient();
      const savedDecision = async () => {
        const { data } = await db
          .from('mock_exams')
          .select('review_decision, review_decision_at')
          .eq('user_id', uiSession.seeded.userId)
          .order('created_at', { ascending: false })
          .limit(1);
        return data?.[0] ? { choice: data[0].review_decision ?? null, stamped: Boolean(data[0].review_decision_at) } : null;
      };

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

      const next = report.getByRole('region', { name: /choose the next step/i });
      await expect(next).toBeVisible({ timeout: 20000 });
      await expect(next).toContainText(/cannot be changed/i);
      await expect(next.getByRole('button', { name: /recommended for you/i }).or(next.getByText(/recommended for you/i)).first()).toBeVisible();

      // Choosing then Back leaves everything untouched.
      await next.getByRole('button', { name: /finish for now/i }).click();
      await expect(next.getByRole('button', { name: /^save$/i })).toBeEnabled();
      await next.getByRole('button', { name: /^back$/i }).click();
      await expect(next.getByRole('button', { name: /finish for now/i })).toBeVisible();
      expect(await savedDecision()).toEqual({ choice: null, stamped: false });

      // Practice asks for a focus area; it defaults to all areas, so Save is allowed.
      await next.getByRole('button', { name: /practice/i }).first().click();
      await expect(next.getByLabel(/focus/i).first()).toBeVisible();
      await expect(next.getByRole('button', { name: /^save$/i })).toBeEnabled();
      await next.getByRole('button', { name: /^back$/i }).click();
      expect(await savedDecision()).toEqual({ choice: null, stamped: false });

      // Save the final choice.
      await next.getByRole('button', { name: /finish for now/i }).click();
      await next.getByRole('button', { name: /^save$/i }).click();
      await expect(report).toBeHidden({ timeout: 20000 });
      await expect.poll(savedDecision, { timeout: 15000 }).toEqual({ choice: 'finish_for_now', stamped: true });

      // Reopening shows the saved choice and offers no way to change it.
      await expect(marker).toBeVisible({ timeout: 20000 });
      await marker.getByRole('button').first().click();
      await expect(report).toBeVisible({ timeout: 20000 });
      await expect(report.getByRole('status').filter({ hasText: /your choice is saved/i })).toContainText(/finish for now/i);
      await expect(report.getByRole('button', { name: /^save$/i })).toHaveCount(0);
      await expect(report.getByRole('button', { name: /new interview/i })).toHaveCount(0);
    });
  });
});
