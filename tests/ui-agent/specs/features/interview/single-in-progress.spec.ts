import { test, expect } from '../../../fixtures/uiTest';
import { getAdminClient } from '../../../seed/seedPersona';

/**
 * INT-06: a learner can have only one in-progress interview. The rule is a
 * partial unique index in the real schema, so the first test exercises the
 * database itself; the second drives the UI path that replaces an unfinished
 * interview ("Start new") and checks the rows it leaves behind.
 */
test.describe('feature: one in-progress interview', () => {
  test.use({ persona: 'P07-interview-paused' });

  const examRows = async (userId: string) => {
    const { data, error } = await getAdminClient()
      .from('mock_exams')
      .select('id, status, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return (data ?? []) as Array<{ id: string; status: string; created_at: string }>;
  };

  test('INT-06 the database refuses a second in-progress interview for the same user', async ({ uiSession }) => {
    const userId = uiSession.seeded.userId;
    const before = await examRows(userId);
    const live = before.filter((row) => row.status === 'in_progress');
    expect(live).toHaveLength(1);

    const second = await getAdminClient().from('mock_exams').insert({
      id: crypto.randomUUID(),
      user_id: userId,
      test_version: '2020',
      status: 'in_progress',
      question_ids: ['ui-q-001'],
      current_index: 0,
      correct_count: 0,
      incorrect_count: 0,
      include_english_simulation: false,
    } as never);
    expect(second.error?.code, 'unique violation').toBe('23505');
    expect(second.error?.message ?? '').toMatch(/mock_exams_one_in_progress_per_user/);

    const after = await examRows(userId);
    expect(after).toHaveLength(before.length);
    expect(after.filter((row) => row.status === 'in_progress')).toHaveLength(1);
  });

  test('INT-06 "Start new" replaces the unfinished interview: the old row is abandoned, exactly one is in progress', async ({ page, uiSession }) => {
    test.setTimeout(180000);
    const userId = uiSession.seeded.userId;
    const [original] = (await examRows(userId)).filter((row) => row.status === 'in_progress');
    expect(original).toBeTruthy();

    const card = page.getByTestId('resume-interview-card');
    await expect(card).toBeVisible({ timeout: 30000 });
    await card.getByRole('button', { name: /^start new$/i }).click();
    // Starting new closes the unfinished interview, so the app asks first.
    await expect(card).toContainText(/closes the unfinished interview without a report/i);
    await card.getByRole('button', { name: /^start new$/i }).click();

    await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
    await expect.poll(async () => {
      const rows = await examRows(userId);
      return {
        inProgress: rows.filter((row) => row.status === 'in_progress').length,
        originalStatus: rows.find((row) => row.id === original.id)?.status,
        replacedByNewRow: rows.some((row) => row.id !== original.id && row.status === 'in_progress'),
      };
    }, { timeout: 20000 }).toEqual({ inProgress: 1, originalStatus: 'abandoned', replacedByNewRow: true });
  });
});
