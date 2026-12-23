import { test, expect, FROZEN_NOW, mockActiveUserSessions } from '../../../fixtures/uiTest';
import { installEngineMocks } from '../../../fixtures/apiMocks';
import { dismissDailyBrief, sendTextAnswer, startPracticeMode } from '../../../fixtures/uiActions';
import { getAdminClient } from '../../../seed/seedPersona';
import type { Locator } from '@playwright/test';

/**
 * Chat persistence. Ports legacy workspace-cards E-E1: reloading twice and
 * opening a second tab neither duplicates nor reorders messages.
 */
async function expectOrderedOnce(log: Locator, first: string, second: string): Promise<void> {
  await expect(log).toContainText(first, { timeout: 30000 });
  await expect(log).toContainText(second);
  const text = (await log.textContent()) ?? '';
  expect(text.split(first).length - 1, `"${first}" appears once`).toBe(1);
  expect(text.split(second).length - 1, `"${second}" appears once`).toBe(1);
  expect(text.indexOf(first), 'order is preserved').toBeLessThan(text.indexOf(second));
}

test.describe('feature: chat persistence', () => {
  test.use({ persona: 'P03-struggling' });

  test('CTR-16 reloading twice and opening a second tab shows each message once and in order', async ({ page, context, uiSession }) => {
    test.setTimeout(240000);
    const first = 'Persistence check alpha';
    const second = 'Persistence check bravo';

    await dismissDailyBrief(page);
    await startPracticeMode(page);
    await sendTextAnswer(page, first);
    await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 20000 });
    await sendTextAnswer(page, second);

    // Both user messages are stored once, in order.
    await expect.poll(async () => {
      const { data } = await getAdminClient()
        .from('messages')
        .select('content, created_at')
        .eq('user_id', uiSession.seeded.userId)
        .order('created_at', { ascending: true });
      return (data ?? []).map((row) => String(row.content)).filter((content) => content.includes('Persistence check'));
    }, { timeout: 20000 }).toEqual([first, second]);

    await page.reload();
    await page.reload();
    await expectOrderedOnce(page.getByTestId('conversation-history-log'), first, second);

    const other = await context.newPage();
    await other.clock.setFixedTime(FROZEN_NOW);
    await mockActiveUserSessions(other);
    await installEngineMocks(other, { userId: uiSession.seeded.userId });
    await other.goto('/');
    await expectOrderedOnce(other.getByTestId('conversation-history-log'), first, second);
  });
});
