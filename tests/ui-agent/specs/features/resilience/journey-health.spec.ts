import { test, expect } from '../../../fixtures/uiTest';
import type { Page } from '@playwright/test';
import { catalogText } from '../../../fixtures/i18nAssertions';
import { completeCurrentSet, dismissDailyBrief, startPracticeMode } from '../../../fixtures/uiActions';

/**
 * RES-05 came out of the first exploratory session (Phase 5): walk the main
 * journey and fail on anything the browser reports that a learner never sees
 * but that signals a defect: uncaught page errors, console errors, and failed
 * or 4xx/5xx requests that the scenario did not cause on purpose.
 */
const en = (key: string) => catalogText('en-US', 'common', key);

interface Noise {
  pageErrors: string[];
  consoleErrors: string[];
  failedRequests: string[];
}

function watch(page: Page): Noise {
  const noise: Noise = { pageErrors: [], consoleErrors: [], failedRequests: [] };
  page.on('pageerror', (error) => noise.pageErrors.push(error.message.slice(0, 200)));
  page.on('console', (message) => {
    if (message.type() === 'error') noise.consoleErrors.push(message.text().slice(0, 200));
  });
  page.on('requestfailed', (request) => {
    // Aborted navigations and cancelled fetches on unmount are not defects.
    if (request.failure()?.errorText === 'net::ERR_ABORTED') return;
    noise.failedRequests.push(`${request.method()} ${new URL(request.url()).pathname} ${request.failure()?.errorText ?? ''}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) {
      noise.failedRequests.push(`${response.request().method()} ${new URL(response.url()).pathname} -> ${response.status()}`);
    }
  });
  return noise;
}

test.describe('feature: journey health', () => {
  test.use({ persona: 'P03-struggling' });

  test('RES-05 the main journey raises no page errors, console errors or failed requests', async ({ page, uiSession }) => {
    test.setTimeout(240000);
    const noise = watch(page);

    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
    await dismissDailyBrief(page);
    for (const name of [en('header.openNotifications'), en('header.openSettings')]) {
      await page.getByRole('button', { name }).first().click();
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('[role="dialog"][aria-modal="true"]')).toHaveCount(0);
    }

    await startPracticeMode(page);
    const size = uiSession.mocks?.expectedSetPlan?.size ?? 5;
    await completeCurrentSet(page, size, 'Journey answer');
    await expect(page.getByTestId('session-summary-card')).toBeVisible({ timeout: 30000 });

    await page.getByRole('button', { name: en('header.openAccount') }).click();
    await expect(page.getByRole('button', { name: en('header.signOut') })).toBeVisible();

    expect(noise.pageErrors, 'uncaught page errors').toEqual([]);
    expect(noise.consoleErrors, 'console errors').toEqual([]);
    expect(noise.failedRequests, 'failed requests').toEqual([]);
  });
});
