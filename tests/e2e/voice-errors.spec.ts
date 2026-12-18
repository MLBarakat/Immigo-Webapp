import { test, expect, type Route } from '@playwright/test';
import { ensureAuthenticated } from './fixtures/auth';
import { mockCompleteSession, SILENT_MP3_BASE64 } from './fixtures/network';
import { startLearningMode } from './fixtures/activity';

const startTurn = {
  responseText: 'Here is the next question.',
  audioData: SILENT_MP3_BASE64,
  verdict: null,
  needsConfirmation: false,
  nextItemId: null,
  nextQuestion: null,
};

/**
 * Route a /transcript request by its body rather than call order: a fresh load
 * first asks for the Daily Brief welcome banner, and starting a Practice mode
 * takes a session-start turn plus a mode-goal (focus) turn before the learner's
 * answer. Only actual answer turns should reach the `answer` handler.
 */
async function handleTranscript(
  route: Route,
  onAnswer: () => Promise<void>,
): Promise<void> {
  const body = route.request().postDataJSON() as Record<string, unknown>;
  if (body.welcomeBanner === true) {
    await route.fulfill({ status: 200, json: { responseText: 'A short daily note.', isNewUser: false } });
    return;
  }
  if (body.sessionStart === true || body.modeGoalResponse === true) {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(startTurn) });
    return;
  }
  if (body.activitySummary === true) {
    await route.fulfill({
      status: 200,
      json: {
        activityId: body.activityId,
        mode: 'practice',
        outcome: null,
        answered: 0,
        correct: 0,
        partial: 0,
        incorrect: 0,
      },
    });
    return;
  }
  await onAnswer();
}

test.describe('Voice error recovery', () => {
  test.beforeEach(async ({ context, page }) => {
    await ensureAuthenticated(context, page);
  });

  test('surfaces error state when transcript request fails', async ({ page }) => {
    // The mode-start turns and the welcome-banner lookup must succeed so the
    // composer mounts; every later transcript call fails, which is the answer
    // the learner sends.
    await page.route('**/transcript', async (route: Route) => {
      await handleTranscript(route, async () => {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Service Unavailable' }),
        });
      });
    });
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    const input = page.getByTestId('centerpanel-input');
    await input.fill('This answer hits the failing transcript endpoint');
    await page.getByTestId('centerpanel-send').click();

    // Error banner/alert should surface.
    const errorAlert = page.locator('[role="alert"]').filter({ hasText: /error|unavailable|500|503|fail/i });
    await expect(errorAlert.first()).toBeVisible({ timeout: 60000 });
  });

  test('recovers on retry after transient failure', async ({ page }) => {
    // The mode-start turns succeed, the first answer fails, and the retry
    // succeeds. The welcome banner is a separate transcript request and must
    // not consume the failure.
    let answerCount = 0;
    await page.route('**/transcript', async (route: Route) => {
      await handleTranscript(route, async () => {
        answerCount += 1;
        if (answerCount === 1) {
          await route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Service Unavailable' }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ...startTurn,
            responseText: 'Recovered successfully.',
          }),
        });
      });
    });
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    const input = page.getByTestId('centerpanel-input');
    await input.fill('First attempt');
    await page.getByTestId('centerpanel-send').click();

    const log = page.getByTestId('conversation-history-log');
    await expect(log).toContainText('First attempt', { timeout: 15000 });

    // Retry the same answer; the mocked endpoint recovers.
    await input.fill('Second attempt');
    await page.getByTestId('centerpanel-send').click();
    await expect(log).toContainText('Recovered successfully.', { timeout: 30000 });
  });
});
