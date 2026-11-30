import { test as base, Page, BrowserContext } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import { E2E_CONFIG } from '../config';

export const TEST_USER_EMAIL = E2E_CONFIG.auth.email;
export const TEST_USER_PASSWORD = E2E_CONFIG.auth.password;

export async function createE2EStorageStateIfNeeded(): Promise<string> {
  const statePath = path.join(process.cwd(), 'test-results', 'e2e-auth-state.json');
  if (fs.existsSync(statePath)) return statePath;
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  return statePath;
}

/**
 * E2E scenarios assume an established learner. A freshly seeded user sees the
 * first-run welcome modal, so dismiss it deterministically before the scenario
 * interacts with the workspace. Once skipped, onboarding_status is terminal in
 * user_settings and the modal never reappears.
 */
export async function completeOnboardingIfNeeded(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog');
  for (let step = 0; step < 3; step += 1) {
    if (!(await dialog.isVisible().catch(() => false))) return;
    const skip = page.getByRole('button', { name: /skip for now/i });
    if (!(await skip.isVisible({ timeout: 3000 }).catch(() => false))) return;
    await skip.click();
    // In the three-step engine flow, Step 2's skip advances to Step 3 instead
    // of persisting. Wait for that specific transition before clicking again so
    // a single skip is never saved twice.
    if (await page.getByText('Step 2 of 3').isVisible().catch(() => false)) {
      await page.getByText('Step 3 of 3').waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
    } else {
      await dialog.waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
    }
  }
}

export async function ensureAuthenticated(context: BrowserContext, page: Page, baseURL?: string) {
  const statePath = await createE2EStorageStateIfNeeded();
  if (fs.existsSync(statePath)) {
    try {
      const state = JSON.parse(fs.readFileSync(statePath, 'utf-8'));
      if (state.cookies) {
        await context.addCookies(state.cookies);
        await page.goto(baseURL ?? '/');
        await page.waitForLoadState('domcontentloaded', { timeout: 5000 }).catch(() => {});
        await completeOnboardingIfNeeded(page);
        return;
      }
    } catch {}
  }

  await page.goto(baseURL ?? '/');
  await page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {});

  const emailInput = page.getByTestId('auth-email');
  if (await emailInput.isVisible({ timeout: 5000 }).catch(() => false)) {
    await emailInput.fill(TEST_USER_EMAIL);
    await page.getByTestId('auth-password').fill(TEST_USER_PASSWORD);
    await page.getByTestId('auth-submit').click();
    await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  }

  await completeOnboardingIfNeeded(page);

  try {
    await context.storageState({ path: statePath });
  } catch {}
}
