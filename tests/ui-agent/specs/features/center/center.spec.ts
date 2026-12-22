import fs from 'node:fs';
import { test, expect, FROZEN_NOW } from '../../../fixtures/uiTest';
import { dismissDailyBrief, openSubsection, sendTextAnswer, startPracticeMode } from '../../../fixtures/uiActions';
import { getAdminClient } from '../../../seed/seedPersona';

test.describe('feature: center panel', () => {
  test.describe('P05 returning learner', () => {
    test.use({ persona: 'P05-returning' });

    test('CTR-02 composer is disabled and announced while the focus choice is pending', async ({ page, uiSession }) => {
      await expect(page.getByTestId('recommended-next-step')).toBeVisible({ timeout: 30000 });
      await startPracticeMode(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toHaveAttribute('placeholder', 'Type your answer…');

      // The server only gates the composer while a Practice/Study focus choice
      // is pending (modeGoalPending).
      const mocks = uiSession.mocks;
      expect(mocks).toBeTruthy();
      mocks!.focusGate = true;

      await page.locator('label').filter({ hasText: /Study Mode/i }).first().click();
      const switchDialog = page.getByTestId('activity-exit-dialog');
      await expect(switchDialog).toBeVisible({ timeout: 10000 });
      await switchDialog.getByRole('button', { name: /^switch$/i }).click();

      const focusCard = page.getByTestId('focus-onboarding-card');
      await expect(focusCard).toBeVisible({ timeout: 20000 });
      await expect(focusCard).toContainText('Choose your focus');
      await expect(page.getByTestId('composer-locked-announcement')).toHaveText(/choose your focus to unlock the answer box/i);
      await expect(input).toBeDisabled();

      await focusCard.getByRole('button', { name: /^continue$/i }).click();
      await expect(input).toBeEnabled({ timeout: 30000 });
      await expect(page.getByTestId('composer-locked-announcement')).toHaveCount(0);
      await expect(input).toHaveAttribute('placeholder', 'Type your answer or ask a question…');
    });
  });

  test.describe('P03 struggling learner', () => {
    test.use({ persona: 'P03-struggling' });

    test('CTR-03 mic button starts a voice session with the fake stream and stops again', async ({ page }) => {
      test.setTimeout(240000);
      await startPracticeMode(page);
      const micButton = page.getByTestId('voicehub-mic-button');
      await expect(micButton).toBeVisible({ timeout: 30000 });
      await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
      await expect(micButton).toBeEnabled({ timeout: 90000 });

      await micButton.click();
      const consentAccept = page.getByTestId('mic-consent-accept');
      await consentAccept.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      if (await consentAccept.isVisible().catch(() => false)) {
        await consentAccept.click();
      }

      await expect(micButton).toHaveAttribute('aria-label', 'Pause', { timeout: 90000 });
      await expect(page.getByTestId('app-status-island')).toContainText(/Listening|Ready/, { timeout: 30000 });

      await micButton.click();
      await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
    });

    test('CTR-04 denied microphone permission shows guidance and keeps text mode usable', async ({ page }) => {
      test.setTimeout(180000);
      await startPracticeMode(page);
      await page.evaluate(() => {
        navigator.mediaDevices.getUserMedia = () => Promise.reject(
          new DOMException('Permission denied', 'NotAllowedError'),
        );
      });
      const micButton = page.getByTestId('voicehub-mic-button');
      await expect(micButton).toBeEnabled({ timeout: 30000 });
      await micButton.click();
      const consentAccept = page.getByTestId('mic-consent-accept');
      await expect(consentAccept).toBeVisible({ timeout: 10000 });
      await consentAccept.click();

      const alert = page.getByRole('alert').filter({ hasText: /microphone access was blocked/i });
      await expect(alert).toBeVisible({ timeout: 20000 });
      await expect(page.getByTestId('mic-consent-accept')).toHaveCount(0);

      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      await sendTextAnswer(page, 'I can still answer by typing.');
      await expect(page.getByTestId('conversation-history-log')).toContainText('I can still answer by typing.');
    });

    test('CTR-05 transcript error keeps typed text and retry sends it without a ghost bubble', async ({ page }) => {
      test.setTimeout(180000);
      await startPracticeMode(page);
      let failTranscripts = true;
      let failedRequests = 0;
      await page.route('**/transcript', async (route) => {
        let body: Record<string, unknown> = {};
        try {
          body = route.request().postDataJSON() as Record<string, unknown>;
        } catch {
          body = {};
        }
        if (failTranscripts && typeof body.transcript === 'string' && body.transcript.length > 0) {
          failedRequests += 1;
          await route.fulfill({ status: 500, json: { error: 'Forced transcript failure' } });
          return;
        }
        await route.fallback();
      });

      const unique = 'Keep my typed answer after the server error.';
      const input = page.getByTestId('centerpanel-input');
      await input.fill(unique);
      await page.getByTestId('centerpanel-send').click();

      await expect(page.getByRole('alert').filter({ hasText: "Couldn't send. Try again." })).toBeVisible({ timeout: 30000 });
      expect(failedRequests).toBeGreaterThan(0);
      await expect(input).toHaveValue(unique);
      await expect(page.getByTestId('conversation-history-log')).not.toContainText(unique);

      failTranscripts = false;
      const sent = page.waitForResponse((res) => (
        res.url().includes('/transcript') && res.request().method() === 'POST'
      ), { timeout: 30000 });
      await page.getByTestId('centerpanel-send').click();
      expect((await sent).status()).toBe(200);
      await expect(input).toHaveValue('');
      await expect(page.getByTestId('conversation-history-log')).toContainText(unique);
    });

    test('CTR-06 downloads the visible transcript file from Session Utilities', async ({ page }) => {
      test.setTimeout(180000);
      await startPracticeMode(page);
      const unique = 'Transcript download marker answer.';
      await sendTextAnswer(page, unique);

      const controls = page.getByTestId('panel-section-right.controls');
      await expect(controls).toBeVisible({ timeout: 30000 });
      if (await controls.getAttribute('data-open') === 'false') {
        await controls.getByRole('button').first().click();
      }
      const downloadPromise = page.waitForEvent('download', { timeout: 15000 });
      await page.getByRole('button', { name: /download transcript/i }).last().click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toMatch(/^immigo_transcript_.*\.txt$/);
      const filePath = await download.path();
      expect(filePath).toBeTruthy();
      const content = fs.readFileSync(filePath!, 'utf8');
      expect(content).toContain(unique);
      expect(content).toContain('Correct! Here is the next question.');
    });

    test('CTR-07 clear conversation uses confirm: cancel keeps, confirm clears, reports stay reachable', async ({ page }) => {
      test.setTimeout(180000);
      await startPracticeMode(page);
      const unique = 'Keep this message until clear is confirmed.';
      await sendTextAnswer(page, unique);

      const right = page.locator('aside').last();
      await right.getByRole('button', { name: /collapse panel/i }).click();
      const clear = right.getByRole('button', { name: /^clear conversation$/i });
      await expect(clear).toBeVisible({ timeout: 10000 });

      let cancelMessage = '';
      page.once('dialog', async (dialog) => {
        cancelMessage = dialog.message();
        await dialog.dismiss();
      });
      await clear.click();
      await expect.poll(() => cancelMessage).toContain("removes today's conversation");
      await expect(page.getByTestId('conversation-history-log')).toContainText(unique);

      let acceptMessage = '';
      page.once('dialog', async (dialog) => {
        acceptMessage = dialog.message();
        await dialog.accept();
      });
      await clear.click();
      await expect.poll(() => acceptMessage).toContain("removes today's conversation");
      await expect(page.getByTestId('conversation-history-log')).toHaveCount(0);
      await expect(page.getByTestId('centerpanel-input')).toBeVisible();

      await openSubsection(page, 'left.dailyReports');
      const archive = page.getByTestId('panel-subsection-left.dailyReports');
      const reportRow = archive.locator('ul > li').first();
      await expect(reportRow).toBeVisible({ timeout: 20000 });
      await reportRow.locator('button').first().click();
      const viewer = page.getByRole('dialog', { name: /progress report/i });
      await expect(viewer).toBeVisible({ timeout: 15000 });
      await expect(viewer.getByTestId('report-markdown')).toContainText('Daily progress for');
    });

    test('CTR-10 focus mode collapses both side panels and restores them while the composer works', async ({ page }) => {
      test.setTimeout(180000);
      await dismissDailyBrief(page);
      await startPracticeMode(page);
      const asides = page.locator('aside');
      await expect(asides).toHaveCount(2);
      await page.getByRole('button', { name: /enter focus interview/i }).click();
      await expect(page.getByRole('button', { name: /exit focus interview/i })).toBeVisible();
      await expect(page.getByTestId('panel-scroll')).toHaveCount(0);
      await expect.poll(async () => {
        const widths = await asides.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().width));
        return widths.every((width) => width <= 80);
      }, { timeout: 10000 }).toBe(true);

      await sendTextAnswer(page, 'Focus mode keeps the composer usable.');
      await expect(page.getByTestId('conversation-history-log')).toContainText('Focus mode keeps the composer usable.');

      await page.getByRole('button', { name: /exit focus interview/i }).click();
      await expect(page.getByRole('button', { name: /enter focus interview/i })).toBeVisible();
      await expect(page.getByTestId('panel-scroll')).toHaveCount(2);
      await expect.poll(async () => {
        const widths = await asides.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().width));
        return widths.every((width) => width > 120);
      }, { timeout: 10000 }).toBe(true);
    });

    test('CTR-12 ending practice replaces the composer with the locked ended line', async ({ page, uiSession }) => {
      await startPracticeMode(page);
      const exitButton = page.getByTestId('activity-exit-button');
      await expect(exitButton).toBeVisible({ timeout: 10000 });
      await exitButton.click();
      await page.getByRole('button', { name: /^end practice$/i }).click();

      const ended = page.getByTestId('ended-composer');
      await expect(ended).toBeVisible({ timeout: 20000 });
      await expect(ended).toHaveAttribute('data-situation', 'practiceEnded');
      await expect(ended).toContainText(/this practice has ended/i);
      await expect(page.getByTestId('centerpanel-input')).toHaveCount(0);
      await expect(page.getByTestId('centerpanel-send')).toHaveCount(0);

      const db = getAdminClient();
      await expect.poll(async () => {
        const { data } = await db
          .from('learning_activities')
          .select('ended_at')
          .eq('user_id', uiSession.seeded.userId)
          .order('started_at', { ascending: false })
          .limit(1);
        return Boolean(data?.[0]?.ended_at);
      }, { timeout: 15000 }).toBe(true);
    });
  });

  test.describe('P10 very active learner', () => {
    test.use({ persona: 'P10-very-active' });

    test('CTR-09 jump-to-latest appears when scrolled up and returns to the end', async ({ page, uiSession }) => {
      test.setTimeout(180000);
      const db = getAdminClient();
      const { data: sessionRows, error: sessionError } = await db
        .from('sessions')
        .select('id')
        .eq('user_id', uiSession.seeded.userId)
        .order('started_at', { ascending: false })
        .limit(1);
      expect(sessionError).toBeNull();
      const sessionId = sessionRows?.[0]?.id;
      expect(sessionId).toBeTruthy();
      const rows = Array.from({ length: 30 }, (_, index) => ({
        id: crypto.randomUUID(),
        session_id: sessionId,
        user_id: uiSession.seeded.userId,
        role: index % 2 === 0 ? 'user' : 'assistant',
        content: `Seeded history message ${index + 1}`,
        created_at: new Date(FROZEN_NOW.getTime() - (60 - index) * 1000).toISOString(),
      }));
      const inserted = await db.from('messages').insert(rows as never);
      expect(inserted.error).toBeNull();

      await page.reload();
      const log = page.getByTestId('conversation-history-log');
      await expect(log).toContainText('Seeded history message 30', { timeout: 30000 });
      const brief = page.getByTestId('daily-brief-card');
      if (await brief.isVisible().catch(() => false)) {
        await brief.getByRole('button', { name: /not now/i }).first().click();
        await expect(brief).toHaveCount(0);
      }
      const jump = page.getByTestId('jump-to-latest');
      await expect(jump).toHaveCount(0);

      await log.evaluate((node) => {
        node.scrollTop = 0;
        node.dispatchEvent(new Event('scroll'));
      });
      await expect(jump).toBeVisible({ timeout: 10000 });
      await jump.click();
      await expect(jump).toHaveCount(0, { timeout: 10000 });
      await expect.poll(async () => log.evaluate((node) => (
        node.scrollHeight - node.scrollTop - node.clientHeight
      )), { timeout: 10000 }).toBeLessThan(40);
    });
  });
});
