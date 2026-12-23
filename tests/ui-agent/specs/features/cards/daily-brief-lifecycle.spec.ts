import { test, expect, FROZEN_NOW } from '../../../fixtures/uiTest';
import { getAdminClient } from '../../../seed/seedPersona';

/**
 * Daily Brief lifecycle. Ports legacy workspace-cards E1, E2, E3, E4, E19, E20
 * and the same-day Welcome back case from CRD-05.
 */
const DAY_MS = 86_400_000;

test.describe('feature: Daily Brief lifecycle', () => {
  test.describe('P03 struggling learner', () => {
    test.use({ persona: 'P03-struggling' });

    const messageCount = async (userId: string) => {
      const { count, error } = await getAdminClient()
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId);
      if (error) throw error;
      return count ?? 0;
    };

    test('CRD-16 one Daily Brief, no chat message, one plan request; reload re-presents it until acted on', async ({ page, uiSession }) => {
      test.setTimeout(180000);
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      await expect(brief).toHaveCount(1);
      // The history log only mounts once a message exists.
      await expect(page.getByTestId('conversation-history-log')).toHaveCount(0);
      expect(await messageCount(uiSession.seeded.userId)).toBe(0);
      const plans = uiSession.mocks!.requests.recommendations.filter((request) => request.action === 'plan');
      expect(plans).toHaveLength(1);

      await page.reload();
      await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });

      await page.getByTestId('daily-brief-card').getByRole('button', { name: /not now/i }).first().click();
      await expect(page.getByTestId('daily-brief-card')).toHaveCount(0);
      await page.reload();
      await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('daily-brief-card')).toHaveCount(0);
    });

    test('CRD-17 a dismissed Brief stays hidden the same day and reappears the next local day', async ({ page }) => {
      test.setTimeout(180000);
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      await brief.getByRole('button', { name: /not now/i }).first().click();
      await expect(brief).toHaveCount(0);
      await page.reload();
      await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
      await expect(brief).toHaveCount(0);

      await page.clock.setFixedTime(new Date(new Date(FROZEN_NOW).getTime() + DAY_MS));
      await page.reload();
      await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
    });

    test('CRD-18 accepting the Brief records exactly one accepted event', async ({ page, uiSession }) => {
      test.setTimeout(180000);
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      const primary = brief.getByTestId('card-action-grid').getByRole('button').filter({ hasNotText: /not now/i }).first();
      await expect(primary).toBeVisible();
      await primary.click();
      await expect(brief).toHaveCount(0, { timeout: 30000 });
      await expect.poll(() => uiSession.mocks!.requests.recommendations
        .filter((request) => request.action === 'event' && request.event === 'accepted').length, { timeout: 15000 }).toBe(1);
      await page.waitForTimeout(1000); // negative check: no second accepted event may follow
      expect(uiSession.mocks!.requests.recommendations
        .filter((request) => request.action === 'event' && request.event === 'accepted')).toHaveLength(1);
    });

    test('CRD-19 with the engine off the Brief shows the neutral note and the interview call to action', async ({ page }) => {
      test.setTimeout(180000);
      await page.route('**/recommendations', async (route) => {
        const body = route.request().postDataJSON() as { action?: string } | null;
        if (body?.action === 'event') {
          await route.fulfill({ status: 200, json: { recorded: true } });
          return;
        }
        await route.fulfill({
          status: 200,
          json: {
            engineMode: 'off',
            snapshotId: null,
            plan: {
              engineVersion: 'ui-test',
              generatedAt: FROZEN_NOW,
              degraded: false,
              degradedReasons: [],
              primary: { id: 'start-standard', type: 'start_mode', params: { mode: 'standard' } },
              secondary: [],
            },
          },
        });
      });
      await page.reload();
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      await expect(brief).toContainText('A short daily note.');
      await expect(brief.getByRole('button', { name: /start an interview simulation/i })).toBeVisible();
    });

    test('CRD-20 the account-local midnight rollover presents the next day Brief while the page is idle', async ({ page, uiSession }) => {
      test.setTimeout(180000);
      await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
      const welcomeDates = () => uiSession.mocks!.requests.transcript
        .filter((request) => request.welcomeBanner === true)
        .map((request) => String(request.localDate));
      const today = welcomeDates().at(-1);
      expect(today).toBeTruthy();

      await page.clock.setFixedTime(new Date(new Date(FROZEN_NOW).getTime() + DAY_MS));
      // The coordinator re-checks the account date on window focus as well as on its timer.
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await expect.poll(() => welcomeDates().at(-1), { timeout: 20000 }).not.toBe(today);
      await expect(page.getByTestId('daily-brief-card')).toBeVisible();
    });
  });

  test.describe('P02 day 0', () => {
    test.use({ persona: 'P02-day0' });

    test('CRD-21 Welcome back appears once for a same-day finished activity and stays hidden after Not now', async ({ page, uiSession }) => {
      test.setTimeout(180000);
      const db = getAdminClient();
      const userId = uiSession.seeded.userId;
      const nowIso = FROZEN_NOW;
      const started = new Date(new Date(FROZEN_NOW).getTime() - 2 * 3_600_000).toISOString();
      const ended = new Date(new Date(FROZEN_NOW).getTime() - 3_600_000).toISOString();
      const sessionId = crypto.randomUUID();
      const { data: settings } = await db.from('user_settings').select('account_timezone').eq('user_id', userId).maybeSingle();
      const localDate = new Intl.DateTimeFormat('en-CA', { timeZone: settings?.account_timezone ?? 'America/New_York' }).format(new Date(nowIso));
      const s = await db.from('sessions').insert({
        id: sessionId, user_id: userId, status: 'active', started_at: started, local_date: localDate,
        local_timezone: settings?.account_timezone ?? 'America/New_York', current_mode: 'practice', test_version: '2020',
      });
      expect(s.error).toBeNull();
      const a = await db.from('learning_activities').insert({
        id: crypto.randomUUID(), user_id: userId, session_id: sessionId, mode: 'practice', test_version: '2020',
        focus_category_ids: [], exam_id: null, started_at: started, last_activity_at: ended, ended_at: ended,
        outcome: 'exited', summary_shown_at: null,
      });
      expect(a.error).toBeNull();

      await page.reload();
      const welcome = page.getByTestId('welcome-back-card');
      await expect(welcome).toBeVisible({ timeout: 30000 });
      await expect(welcome).toContainText(/welcome back/i);
      await expect(page.getByTestId('daily-brief-card')).toBeHidden();

      await welcome.getByTestId('card-action-grid').getByRole('button', { name: /not now/i }).click();
      await expect(welcome).toBeHidden();
      await page.reload();
      await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('welcome-back-card')).toBeHidden();
    });
  });
});
