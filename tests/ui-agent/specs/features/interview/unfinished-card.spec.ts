import { test, expect } from '../../../fixtures/uiTest';
import { getAdminClient } from '../../../seed/seedPersona';

/**
 * The unfinished-interview card (persona P07). Ports legacy workspace-cards
 * E5, E8, E21 (Cancel path) and PRC-06 (Exit leaves the interview paused).
 */
test.describe('feature: unfinished interview card', () => {
  test.use({ persona: 'P07-interview-paused' });

  const messageCount = async (userId: string) => {
    const { count, error } = await getAdminClient()
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId);
    if (error) throw error;
    return count ?? 0;
  };

  const inProgress = async (userId: string) => {
    const { data, error } = await getAdminClient()
      .from('mock_exams')
      .select('id, status, current_index')
      .eq('user_id', userId)
      .eq('status', 'in_progress');
    if (error) throw error;
    return data ?? [];
  };

  test('INT-16 the unfinished interview takes precedence over the Daily Brief and adds no chat message', async ({ page, uiSession }) => {
    const card = page.getByTestId('resume-interview-card');
    await expect(card).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('daily-brief-card')).toBeHidden();
    await expect(page.getByTestId('conversation-history-log')).toHaveCount(0);
    expect(await messageCount(uiSession.seeded.userId)).toBe(0);
  });

  test('INT-17 Start new asks for confirmation; Cancel keeps the unfinished interview untouched', async ({ page, uiSession }) => {
    const userId = uiSession.seeded.userId;
    const card = page.getByTestId('resume-interview-card');
    await expect(card).toBeVisible({ timeout: 30000 });
    const before = await inProgress(userId);
    expect(before).toHaveLength(1);

    await card.getByRole('button', { name: /start new/i }).click();
    await expect(card).toContainText(/closes the unfinished interview without a report/i);
    await card.getByRole('button', { name: /cancel/i }).click();
    await expect(card).toBeVisible();
    await expect(card).not.toContainText(/closes the unfinished interview without a report/i);

    const after = await inProgress(userId);
    expect(after.map((row) => row.id)).toEqual(before.map((row) => row.id));
    expect(after[0].current_index).toBe(before[0].current_index);

    await card.getByRole('button', { name: /^resume$/i }).click();
    await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
  });

  test('INT-18 a failed unfinished-interview lookup shows an alert and Try again, and withholds the Daily Brief', async ({ page }) => {
    // Fail only the in-progress lookup, then let the app reload to make it run again.
    let failing = true;
    await page.route('**/rest/v1/mock_exams*', async (route) => {
      const url = route.request().url();
      if (failing && route.request().method() === 'GET' && /status=eq\.in_progress/.test(url)) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Lookup unavailable' }) });
        return;
      }
      await route.fallback();
    });
    await page.reload();

    const card = page.getByTestId('resume-interview-card');
    await expect(card).toBeVisible({ timeout: 30000 });
    await expect(card.getByRole('alert')).toBeVisible();
    await expect(card.getByRole('button', { name: /try again/i })).toBeVisible();
    await expect(page.getByTestId('daily-brief-card')).toBeHidden();

    failing = false;
    await card.getByRole('button', { name: /try again/i }).click();
    await expect(card.getByRole('alert')).toBeHidden({ timeout: 20000 });
    await expect(card.getByRole('button', { name: /^resume$/i })).toBeVisible();
  });

  test('INT-19 Exit from a resumed interview leaves it paused, and Resume after a reload continues it', async ({ page, uiSession }) => {
    test.setTimeout(180000);
    const card = page.getByTestId('resume-interview-card');
    await expect(card).toBeVisible({ timeout: 30000 });
    await card.getByRole('button', { name: /^resume$/i }).click();
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });

    await page.getByTestId('activity-exit-button').click();
    const dialog = page.getByTestId('activity-exit-dialog');
    await expect(dialog).toContainText(/exit this interview/i);
    await expect(dialog).toContainText(/progress is saved/i);
    await dialog.getByRole('button', { name: /^exit$/i }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('ended-composer')).toHaveAttribute('data-situation', 'interviewPaused');
    expect((await inProgress(uiSession.seeded.userId))).toHaveLength(1);

    await page.reload();
    await expect(card).toBeVisible({ timeout: 30000 });
    await card.getByRole('button', { name: /^resume$/i }).click();
    await expect(input).toBeEnabled({ timeout: 30000 });
  });
});
