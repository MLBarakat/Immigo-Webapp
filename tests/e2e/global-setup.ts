import { chromium, FullConfig } from '@playwright/test';
import path from 'path';
import fs from 'fs';

type FullConfigWithFilteredProjects = FullConfig & {
  filteredProjects?: ReadonlyArray<{ name?: string }>;
};

/**
 * A cold Vite dev server answers `/` at once but transforms and optimizes the
 * app lazily, so the first test's `page.goto` could exceed its 30 s timeout.
 * Load the app once in a throwaway browser until the sign-in form renders, so
 * every test starts against a warm server. Failures here are not fatal: the
 * tests themselves report any real problem.
 */
async function warmUpDevServer(baseURL: string) {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(baseURL, { timeout: 120000 });
    await page.getByTestId('auth-email').waitFor({ state: 'visible', timeout: 120000 });
  } catch {
    // Warm-up is best effort.
  } finally {
    await browser.close();
  }
}

async function globalSetup(config: FullConfig) {
  // UI-agent projects sign in their own seeded personas and do not use the
  // legacy shared E2E user. Playwright exposes the selected projects on the
  // non-public `filteredProjects` before global setup runs (`config.projects`
  // is unfiltered). Keep running the hook for mixed runs and for direct calls
  // with no project filter (SAFE-01).
  const filteredProjects = (config as FullConfigWithFilteredProjects).filteredProjects;
  const isUiOnlyRun =
    Array.isArray(filteredProjects) &&
    filteredProjects.length > 0 &&
    filteredProjects.every(project => typeof project.name === 'string' && project.name.startsWith('ui-'));
  if (isUiOnlyRun) {
    await warmUpDevServer(config.projects[0].use.baseURL || 'http://localhost:3000');
    return;
  }

  const storagePath = path.join(process.cwd(), 'test-results', 'e2e-auth-state.json');
  fs.mkdirSync(path.dirname(storagePath), { recursive: true });

  const baseURL = config.projects[0].use.baseURL || 'http://localhost:3000';
  const email = process.env.E2E_USER_EMAIL || 'e2e-test@immigo.app';
  const password = process.env.E2E_USER_PASSWORD || 'E2ETest123!';

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  const context = await browser.newContext();
  const page = await context.newPage();

  // The dev server can be started with any env file, and a reused server once
  // pointed this suite at a hosted project. Read the URL the app really booted
  // with, before any auth call, and stop if it is not local.
  const supabaseUrls: string[] = [];
  page.on('console', message => {
    const match = /VITE_SUPABASE_URL:\s*(\S+)/.exec(message.text());
    if (match?.[1]) supabaseUrls.push(match[1]);
  });

  try {
    await page.goto(baseURL);
    // Wait up to 10s for the page to log VITE_SUPABASE_URL (the dev server
    // logs it on boot). A cold or loaded server can take longer than 2s.
    let remote: string | undefined;
    for (let i = 0; i < 100; i += 1) {
      await page.waitForTimeout(100);
      remote = supabaseUrls.find(
        url => !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\]|::1)(:\d+)?\/?$/.test(url),
      );
      if (remote) break;
    }
    if (remote) {
      throw new Error(
        `E2E refused: the app is using a non-local Supabase project (${remote}). ` +
          'Start the dev server with "npm run dev -- --mode e2e" so Vite loads .env.e2e.',
      );
    }
    const emailInput = page.getByTestId('auth-email');
    // `isVisible({ timeout })` does not wait, and a cold dev server can render
    // the auth form a moment after `load`. Wait explicitly before deciding.
    await emailInput.waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
    if (await emailInput.isVisible().catch(() => false)) {
      await emailInput.fill(email);
      await page.getByTestId('auth-password').fill(password);
      await page.getByTestId('auth-submit').click();
      await page.getByTestId('auth-email').waitFor({ state: 'hidden', timeout: 30000 }).catch(() => {});
    }

    const stillOnAuthPage = await emailInput.isVisible().catch(() => false);
    if (stillOnAuthPage) {
      throw new Error(
        'E2E global setup could not authenticate. Start local Supabase, apply migrations, and run "npm run seed:e2e" before the suite.',
      );
    }

    await context.storageState({ path: storagePath });
  } finally {
    await browser.close();
  }
}

export default globalSetup;
