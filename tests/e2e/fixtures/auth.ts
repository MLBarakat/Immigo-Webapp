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

/**
 * Keep the single-active-device check inside this browser context.
 *
 * Every spec signs in as the same seeded user. The app claims
 * `active_user_sessions` on sign-in and signs out when another device claims
 * the row, so parallel workers would sign each other out through the real
 * table and its realtime channel. This route answers the claim and the read
 * locally, which keeps the product check exercised without cross-test writes.
 */
export async function mockActiveUserSessions(page: Page): Promise<void> {
  let deviceId: string | null = null;
  await page.route('**/rest/v1/active_user_sessions*', async route => {
    const method = route.request().method();
    if (method !== 'GET' && method !== 'HEAD') {
      try {
        const body = route.request().postDataJSON() as { device_id?: unknown } | null;
        if (body && typeof body.device_id === 'string') deviceId = body.device_id;
      } catch {
        // A malformed body is not this mock's concern; the app logs it.
      }
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(deviceId ? [{ device_id: deviceId }] : []),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(deviceId ? [{ device_id: deviceId }] : []),
    });
  });
}

/**
 * Tables owned by the E2E user. Every spec signs in as the same seeded learner,
 * so a row left behind by an earlier scenario (an open activity, a transcript,
 * a finished session) changes the next scenario's first paint. The suite resets
 * these before each test so a run is reproducible from any prior state.
 */
const E2E_RESET_TABLES = [
  'mock_exam_english_answers',
  'mock_exam_answers',
  'graded_answers',
  'messages',
  'learning_activities',
  'mock_exams',
  'session_reports',
  'sessions',
  'recommendation_events',
  'learner_progress_snapshots',
  'daily_progress_reports',
  'feedback',
  'active_user_sessions',
] as const;

function localSupabaseConfig(): { url: string; key: string } {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error(
      'E2E state reset needs VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (local stack). ' +
        'Copy them from `npx supabase status -o env` into .env.e2e.',
    );
  }
  const hostname = new URL(url).hostname;
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(hostname)) {
    throw new Error(`Refusing to reset the E2E user against non-local Supabase: ${url}`);
  }
  return { url, key };
}

/** Read the signed-in user id from the saved Supabase session, if present. */
function userIdFromStorageState(statePath: string): string | null {
  try {
    const state = JSON.parse(fs.readFileSync(statePath, 'utf-8')) as {
      origins?: Array<{ localStorage?: Array<{ name?: string; value?: string }> }>;
    };
    for (const origin of state.origins ?? []) {
      for (const entry of origin.localStorage ?? []) {
        if (!entry.name?.startsWith('sb-') || !entry.name.endsWith('-auth-token') || !entry.value) continue;
        const session = JSON.parse(entry.value) as {
          user?: { id?: unknown };
          currentSession?: { user?: { id?: unknown } };
        };
        const id = session.user?.id ?? session.currentSession?.user?.id;
        if (typeof id === 'string' && id.length > 0) return id;
      }
    }
  } catch {
    // A missing or malformed state file falls back to the admin lookup.
  }
  return null;
}

let cachedE2EUserId: string | null = null;

async function e2eUserId(statePath: string, config: { url: string; key: string }): Promise<string> {
  const fromState = userIdFromStorageState(statePath);
  if (fromState) return fromState;
  if (cachedE2EUserId) return cachedE2EUserId;
  const email = E2E_CONFIG.auth.email;
  const response = await fetch(`${config.url}/auth/v1/admin/users?per_page=1000`, {
    headers: { apikey: config.key, Authorization: `Bearer ${config.key}` },
  });
  if (!response.ok) throw new Error(`E2E user lookup failed: ${response.status}`);
  const body = (await response.json()) as { users: Array<{ id: string; email?: string }> };
  const user = body.users.find(candidate => candidate.email?.toLowerCase() === email.toLowerCase());
  if (!user) throw new Error(`E2E user ${email} not found. Run npm run seed:e2e first.`);
  cachedE2EUserId = user.id;
  return user.id;
}

/**
 * Delete everything the seeded learner produced in earlier scenarios. Runs
 * before the first navigation of each test only, so a spec that calls this
 * helper again after a reload keeps the state it just created. Service-role
 * access is local-only, matching `npm run seed:e2e` and the layout reset.
 */
export async function resetE2EUserState(statePath: string): Promise<void> {
  const config = localSupabaseConfig();
  const userId = await e2eUserId(statePath, config);
  const headers = {
    apikey: config.key,
    Authorization: `Bearer ${config.key}`,
    Prefer: 'return=minimal',
  };
  for (const table of E2E_RESET_TABLES) {
    const response = await fetch(`${config.url}/rest/v1/${table}?user_id=eq.${userId}`, {
      method: 'DELETE',
      headers,
    });
    if (!response.ok) {
      throw new Error(`E2E reset of ${table} failed: ${response.status} ${await response.text()}`);
    }
  }
}

export async function ensureAuthenticated(
  context: BrowserContext,
  page: Page,
  baseURL?: string,
  options: { resetState?: boolean } = {},
) {
  // A fresh page starts at about:blank. Reset only there: a spec may call this
  // helper again after a reload and must keep the state it has just created.
  const firstCallInPage = page.url() === 'about:blank';
  await mockActiveUserSessions(page);
  if (firstCallInPage) {
    if (options.resetState !== false) {
      await resetE2EUserState(await createE2EStorageStateIfNeeded());
    }
    // Start every scenario from the same empty browser storage. The shared
    // Playwright storage state carries an access token that expires (and a
    // rotated refresh token that only works in one context) plus any app keys
    // present at seed time. Clear everything except the requested language,
    // once per tab, so a later reload keeps the session and settings the test
    // just created.
    await context.clearCookies();
    await page.addInitScript(() => {
      try {
        if (window.sessionStorage.getItem('e2e-storage-cleared') === '1') return;
        window.sessionStorage.setItem('e2e-storage-cleared', '1');
        for (const key of Object.keys(window.localStorage)) {
          if (key === 'i18nextLng') continue;
          window.localStorage.removeItem(key);
        }
      } catch {
        // Storage may be blocked on about:blank; the next document retries.
      }
    });
    await page.goto(baseURL ?? '/');
    await page.waitForLoadState('domcontentloaded', { timeout: 30000 }).catch(() => {});

    const emailInput = page.getByTestId('auth-email');
    await emailInput.waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
    if (await emailInput.isVisible().catch(() => false)) {
      await emailInput.fill(TEST_USER_EMAIL);
      await page.getByTestId('auth-password').fill(TEST_USER_PASSWORD);
      await page.getByTestId('auth-submit').click();
      // Wait until the form is gone before using the workspace; networkidle
      // alone can resolve before the sign-in request finishes on a cold server.
      await emailInput.waitFor({ state: 'hidden', timeout: 30000 }).catch(() => {});
      await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
    }
  } else {
    // Reusing the same page across tests (or after a spec-triggered reload):
    // clear app storage so state from an earlier scenario (e.g. acted daily
    // brief, font size, layout flags) cannot leak into this one, but keep the
    // Supabase auth session and the state the test has just created on reload.
    // A navigation started by the test can replace the execution context
    // between the load-state wait and the evaluate, so retry only that case.
    for (let attempt = 0; ; attempt += 1) {
      try {
        await page.waitForLoadState('domcontentloaded', { timeout: 30000 });
        await page.evaluate(() => {
          for (const key of Object.keys(window.localStorage)) {
            if (!key.startsWith('sb-') && key !== 'i18nextLng') window.localStorage.removeItem(key);
          }
        });
        break;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const contextReplaced = /Execution context was destroyed|Cannot find context|frame was detached/i.test(message);
        if (!contextReplaced || attempt >= 4) throw error;
      }
    }
    await page.goto(baseURL ?? '/');
    await page.waitForLoadState('domcontentloaded', { timeout: 30000 }).catch(() => {});
  }

  await completeOnboardingIfNeeded(page);
}
