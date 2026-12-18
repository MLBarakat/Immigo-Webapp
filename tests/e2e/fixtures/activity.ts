import { expect, type Page } from '@playwright/test';

export type LearningMode = 'practice' | 'study' | 'interview';

const MODE_LABEL: Record<LearningMode, RegExp> = {
  practice: /Practice Mode/i,
  study: /Study Mode/i,
  interview: /Interview Simulation/i,
};

const MODE_CHOICE_LABEL: Record<LearningMode, RegExp> = {
  practice: /^Practice$/i,
  study: /^Study$/i,
  interview: /^Interview Simulation$/i,
};

const CONTINUE_LABEL: Record<LearningMode, RegExp> = {
  practice: /^Continue Practice Mode/i,
  study: /^Continue Study Mode/i,
  interview: /^Continue Interview Simulation/i,
};

const MODE_PLAN_PRIMARY: Record<LearningMode, { id: string; type: string; params: Record<string, string> }> = {
  practice: { id: 'start-practice', type: 'start_mode', params: { mode: 'practice' } },
  study: { id: 'start-study', type: 'start_mode', params: { mode: 'study' } },
  interview: { id: 'start-standard', type: 'start_mode', params: { mode: 'standard' } },
};

/**
 * Install a minimal server plan with the requested mode as its primary action.
 * The progress block keeps the response structurally valid so both the Daily
 * Brief card and the right-panel Recommended Next Step (which needs progress
 * facts) render their start action.
 */
async function installStartPlanMock(page: Page, mode: LearningMode): Promise<void> {
  await page.route('**/recommendations', async route => {
    const body = route.request().postDataJSON?.() as Record<string, unknown> | undefined;
    if (body?.action === 'event') {
      await route.fulfill({ status: 200, json: { recorded: true } });
      return;
    }
    await route.fulfill({
      status: 200,
      json: {
        engineMode: 'on',
        snapshotId: 'e2e-start-snapshot',
        plan: {
          engineVersion: 'e2e',
          generatedAt: '2026-11-29T12:00:00.000Z',
          degraded: false,
          degradedReasons: [],
          primary: MODE_PLAN_PRIMARY[mode],
          secondary: [],
          progress: {
            coverage: { seen: 0, mastered: 0, poolSize: 0 },
            pacing: { proposedWeeklyTarget: 20 },
            categories: [],
            items: {},
          },
        },
      },
    });
  });
}

async function isInputUsable(page: Page): Promise<boolean> {
  const input = page.getByTestId('centerpanel-input');
  if (await input.count() === 0) return false;
  return input.first().isEnabled().catch(() => false);
}

/**
 * Start from a card that is currently visible. Returns false when no start
 * surface is on screen (the caller may reload with a plan mock).
 */
async function startFromVisibleCard(page: Page, mode: LearningMode): Promise<boolean> {
  const daily = page.getByTestId('daily-brief-card');
  if (await daily.isVisible().catch(() => false)) {
    const startButton = daily.getByRole('button', { name: /^(start|start an interview simulation)$/i }).first();
    if (await startButton.count() > 0) {
      await expect(startButton).toBeEnabled({ timeout: 20000 });
      await startButton.click();
      return true;
    }
  }

  const welcome = page.getByTestId('welcome-back-card');
  if (await welcome.isVisible().catch(() => false)) {
    const choose = welcome.getByRole('button', { name: /choose another/i }).first();
    if (await choose.count() > 0) {
      await choose.click();
      const choice = welcome.getByRole('button', { name: MODE_CHOICE_LABEL[mode] }).first();
      await expect(choice).toBeVisible({ timeout: 10000 });
      await choice.click();
      return true;
    }
  }

  const cta = page.getByTestId('recommendation-primary-cta');
  if (await cta.isVisible().catch(() => false)) {
    await expect(cta).toBeEnabled({ timeout: 20000 });
    await cta.click();
    return true;
  }

  return false;
}

/**
 * Start a learning activity so the composer mounts and unlocks.
 *
 * The workspace does not mount the composer until an activity is active, so
 * scenarios that exercise the conversation need to start a mode first. The
 * caller must have installed its transcript mock before calling this helper:
 * starting a mode asks the server for the first turn.
 *
 * The helper handles every idle state a returning learner can see:
 * - an active activity (the composer is already usable);
 * - a same-day open Practice/Study activity (the in-progress banner offers
 *   Continue / End);
 * - a start surface already on screen (Daily Brief card, Welcome back card,
 *   or the right-panel Recommended Next Step);
 * - no start surface at all (for example the Daily Brief was already acted in
 *   this browser, so it does not return after a reload). The helper installs
 *   a minimal recommendations plan and reloads, then starts from the Daily
 *   Brief when it renders or from the Recommended Next Step CTA otherwise.
 */
export async function startLearningMode(page: Page, mode: LearningMode = 'practice'): Promise<void> {
  const input = page.getByTestId('centerpanel-input');

  if (await isInputUsable(page)) return;

  // 1. Same-day open Practice/Study activity.
  const inProgress = page.getByTestId('activity-in-progress-card');
  if (await inProgress.isVisible().catch(() => false)) {
    const continueButton = inProgress.getByRole('button', { name: CONTINUE_LABEL[mode] });
    if (await continueButton.count() > 0) {
      await continueButton.first().click();
      await expect(input).toBeEnabled({ timeout: 30000 });
      return;
    }
    const endButton = inProgress.getByRole('button', { name: /^End /i });
    if (await endButton.count() > 0) {
      await endButton.first().click();
      await expect(inProgress).toBeHidden({ timeout: 20000 });
    }
  }

  // 2. A start surface already on screen.
  if (await startFromVisibleCard(page, mode)) {
    await expect(input).toBeEnabled({ timeout: 30000 });
    return;
  }

  // Give asynchronous card hydration a brief chance before reloading.
  const surface = page.locator('[data-testid="daily-brief-card"], [data-testid="welcome-back-card"], [data-testid="recommendation-primary-cta"]');
  await surface.first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  if (await startFromVisibleCard(page, mode)) {
    await expect(input).toBeEnabled({ timeout: 30000 });
    return;
  }

  // 3. Fresh-load plan: the Daily Brief may be suppressed (acted earlier in
  //    this browser) and no card renders until the server plan is available.
  await installStartPlanMock(page, mode);
  await page.reload();
  await surface.first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});

  if (await startFromVisibleCard(page, mode)) {
    await expect(input).toBeEnabled({ timeout: 30000 });
    return;
  }

  // Last resort: select the requested mode in the Learning Modes panel (this
  // only changes the preference) and wait for the composer to unlock.
  const option = page.locator('label').filter({ hasText: MODE_LABEL[mode] }).first();
  await expect(option).toBeVisible({ timeout: 20000 });
  const radio = option.locator('input[type="radio"]').first();
  await expect(radio).toBeEnabled({ timeout: 20000 });
  if (!(await radio.isChecked())) {
    await option.click();
  }
  await expect(input).toBeEnabled({ timeout: 30000 });
}

/**
 * Start a standard Interview Simulation from the Daily Brief card.
 *
 * The card always offers a "Start an Interview Simulation" action. When the
 * recommendation engine is on, a server-authored primary action (for example
 * "Confirm test") may appear first; that action opens Application Settings
 * instead of starting a turn, so prefer the explicit start action.
 *
 * If no Daily Brief card is visible (for example after a reload suppressed it),
 * falls back to the right-panel Recommended Next Step CTA, then to the Welcome
 * back card's mode chooser.
 */
export async function startInterviewSimulation(page: Page): Promise<void> {
  // If the auth page is showing, the sign-in did not complete; re-authenticate.
  const authEmail = page.getByTestId('auth-email');
  if (await authEmail.isVisible().catch(() => false)) {
    throw new Error('startInterviewSimulation: page is on the auth page; sign-in did not complete');
  }

  const brief = page.getByTestId('daily-brief-card');
  const cta = page.getByTestId('recommendation-primary-cta');
  const welcome = page.getByTestId('welcome-back-card');

  // The start surfaces render after the workspace hydrates its async card
  // state. Wait (bounded) until at least one is visible before branching so a
  // slow first paint does not fall through to the "no card" error.
  await expect.poll(async () => (
    (await brief.isVisible().catch(() => false))
    || (await cta.isVisible().catch(() => false))
    || (await welcome.isVisible().catch(() => false))
  ), { timeout: 30000 }).toBe(true);

  if (await brief.isVisible().catch(() => false)) {
    const start = brief.getByRole('button', {
      name: /^(start|start an interview simulation|ابدأ|ابدأ محاكاة مقابلة|ابدأ محاكاة المقابلة)$/i,
    });
    const startButton = (await start.count()) > 0
      ? start.first()
      : brief.getByRole('button', { name: /confirm test/i }).first();
    await expect(startButton).toBeEnabled({ timeout: 20000 });
    await startButton.click();
    await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
    const consentAccept = page.getByTestId('mic-consent-accept');
    if (await consentAccept.isVisible({ timeout: 2000 }).catch(() => false)) {
      await consentAccept.click();
    }
    return;
  }

  // Fallback: right-panel Recommended Next Step CTA.
  if (await cta.isVisible().catch(() => false)) {
    await expect(cta).toBeEnabled({ timeout: 20000 });
    await cta.click();
    await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
    const consentAccept = page.getByTestId('mic-consent-accept');
    if (await consentAccept.isVisible({ timeout: 2000 }).catch(() => false)) {
      await consentAccept.click();
    }
    return;
  }

  // Fallback: welcome-back card → choose Interview Simulation.
  if (await welcome.isVisible().catch(() => false)) {
    const choose = welcome.getByRole('button', { name: /choose another/i }).first();
    if (await choose.count() > 0) {
      await choose.click();
      const interview = welcome.getByRole('button', { name: /^Interview Simulation$/i }).first();
      await expect(interview).toBeVisible({ timeout: 10000 });
      await interview.click();
      await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
      return;
    }
  }

  throw new Error('startInterviewSimulation: no Daily Brief card, recommendation CTA, or Welcome back card visible');
}
