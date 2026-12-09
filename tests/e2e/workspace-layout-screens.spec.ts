import fs from 'fs';
import path from 'path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { completeOnboardingIfNeeded, ensureAuthenticated } from './fixtures/auth';

// Serial so the Arabic run (which changes the saved session) is the last one to touch the shared auth state.
test.describe.configure({ mode: 'serial' });

/**
 * R4 screenshots for the workspace layout: desktop and mobile, light and dark, LTR and RTL (ar-SA).
 * Sets the e2e user's theme and language through the local service role, and restores the defaults afterward.
 */

// A cold Vite dev server plus a fresh sign-in per test can exceed the default 30 s navigation limit on this machine.
test.use({ navigationTimeout: 120000 });

const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR || 'test-results/workspace-layout-screens';

type Theme = 'light' | 'dark';
type Language = 'en-US' | 'ar-SA';

function serviceConfig(): { url: string; key: string; email: string } {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error('Screenshot E2E needs VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (local stack). Refusing to run without them.');
  }
  return { url, key, email: process.env.E2E_USER_EMAIL || 'e2e-test@immigo.app' };
}

async function userFor(config: { url: string; key: string; email: string }): Promise<{ id: string; user_metadata: Record<string, unknown> }> {
  const auth = { apikey: config.key, Authorization: `Bearer ${config.key}` };
  const listing = await fetch(`${config.url}/auth/v1/admin/users?per_page=1000`, { headers: auth });
  if (!listing.ok) throw new Error(`user lookup failed: ${listing.status}`);
  const users = (await listing.json()) as { users: Array<{ id: string; email?: string; user_metadata?: Record<string, unknown> }> };
  const user = users.users.find((candidate) => candidate.email?.toLowerCase() === config.email.toLowerCase());
  if (!user) throw new Error(`E2E user ${config.email} not found. Run npm run seed:e2e first.`);
  return { id: user.id, user_metadata: user.user_metadata ?? {} };
}

async function setSettings(patch: { theme: Theme; language: Language }): Promise<void> {
  const config = serviceConfig();
  const user = await userFor(config);
  const auth = { apikey: config.key, Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/json' };
  // The app reads user_metadata.settings first on sign-in, so the language and theme must be set there too.
  const metadata = user.user_metadata;
  const settings = { ...((metadata.settings as Record<string, unknown> | undefined) ?? {}), theme: patch.theme, language: patch.language };
  const metaResponse = await fetch(`${config.url}/auth/v1/admin/users/${user.id}`, {
    method: 'PUT',
    headers: auth,
    body: JSON.stringify({ user_metadata: { ...metadata, settings } }),
  });
  if (!metaResponse.ok) throw new Error(`user metadata update failed: ${metaResponse.status}`);
  // Upsert: the seeded user has no user_settings row until the app creates one, and a PATCH would silently match zero rows.
  const response = await fetch(`${config.url}/rest/v1/user_settings?on_conflict=user_id`, {
    method: 'POST',
    headers: { ...auth, Prefer: 'resolution=merge-duplicates,return=minimal' },
    // The e2e fixtures assume an established learner, so the welcome flow is marked complete.
    body: JSON.stringify([{
      user_id: user.id,
      theme: patch.theme,
      language: patch.language,
      has_seen_welcome: true,
      onboarding_status: 'completed',
      onboarding_completed_at: new Date().toISOString(),
    }]),
  });
  if (!response.ok) throw new Error(`settings update failed: ${response.status}`);
  // The language menu also writes profiles.language, which the app reads as a fallback, so reset it too.
  const profile = await fetch(`${config.url}/rest/v1/profiles?id=eq.${user.id}`, {
    method: 'PATCH',
    headers: { ...auth, Prefer: 'return=minimal' },
    body: JSON.stringify({ language: patch.language }),
  });
  if (!profile.ok) throw new Error(`profile language update failed: ${profile.status}`);
  // The shared auth state keeps the session token from an earlier sign-in, and that token carries the old metadata.
  // Reset it to an empty but valid state so every test signs in fresh with the settings written above.
  // No cookies key: ensureAuthenticated then signs in through the form instead of reusing this state.
  fs.writeFileSync(path.join(process.cwd(), 'test-results', 'e2e-auth-state.json'), JSON.stringify({ origins: [] }));
}

async function openWorkspace(page: Page, context: BrowserContext, language: Language): Promise<void> {
  // The saved auth state carries localStorage from earlier tests, so set the language for this context explicitly.
  await context.addInitScript((lng: string) => {
    window.localStorage.setItem('i18nextLng', lng);
  }, language);
  await ensureAuthenticated(context, page);
  await page.goto('/');
  await completeOnboardingIfNeeded(page);
  if (language === 'ar-SA') {
    // Choose Arabic the way a learner does: the header language menu. The menu persists the choice.
    await page.getByRole('button', { name: 'Select Language', exact: true }).click();
    await page.getByRole('menuitem', { name: /العربية/ }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar-SA', { timeout: 30000 });
  }
}

const combinations: Array<{ theme: Theme; language: Language; label: string }> = [
  { theme: 'light', language: 'en-US', label: 'light-ltr' },
  { theme: 'dark', language: 'en-US', label: 'dark-ltr' },
  { theme: 'light', language: 'ar-SA', label: 'light-rtl' },
];

// English desktop first. The Arabic desktop case runs last (see the end of this file).
for (const combination of combinations.filter((candidate) => candidate.language === 'en-US')) {
  test.describe(`desktop 1280x800 ${combination.label}`, () => {
    test.use({ viewport: { width: 1280, height: 800 } });

    test.beforeAll(async () => {
      await setSettings({ theme: combination.theme, language: combination.language });
    });

    test('captures the first-visit workspace', async ({ page, context }) => {
      await openWorkspace(page, context, combination.language);
      const header = page.getByRole('button', { name: combination.language === 'ar-SA' ? 'الأداء والتقارير' : 'Performance & Reports', exact: true });
      await expect(header).toBeVisible({ timeout: 30000 });
      if (combination.language === 'ar-SA') {
        await expect(page.locator('html')).toHaveAttribute('lang', 'ar-SA');
      }
      await page.screenshot({ path: `${SCREENSHOT_DIR}/desktop-${combination.label}.png` });
    });

    test.afterAll(async () => {
      await setSettings({ theme: 'light', language: 'en-US' });
    });
  });
}

// Mobile Arabic is not captured here: the mobile language control lives in a different menu and needs its own flow.
for (const combination of combinations.filter((candidate) => candidate.language === 'en-US')) {
  test.describe(`mobile 390x844 ${combination.label}`, () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test.beforeAll(async () => {
      await setSettings({ theme: combination.theme, language: combination.language });
    });

    test('captures the Library tab', async ({ page, context }) => {
      await openWorkspace(page, context, combination.language);
      const isArabic = combination.language === 'ar-SA';
      await page.getByRole('button', { name: isArabic ? 'المكتبة' : 'Library', exact: true }).click();
      const header = isArabic ? 'الأداء والتقارير' : 'Performance & Reports';
      await expect(page.getByRole('button', { name: header, exact: true })).toBeVisible({ timeout: 30000 });
      await page.screenshot({ path: `${SCREENSHOT_DIR}/mobile-library-${combination.label}.png` });
    });

    test.afterAll(async () => {
      await setSettings({ theme: 'light', language: 'en-US' });
    });
  });
}

// Arabic desktop last: choosing ar-SA changes the saved session, so nothing English runs after it.
for (const combination of combinations.filter((candidate) => candidate.language === 'ar-SA')) {
  test.describe(`desktop 1280x800 ${combination.label}`, () => {
    test.use({ viewport: { width: 1280, height: 800 } });

    test.beforeAll(async () => {
      await setSettings({ theme: combination.theme, language: combination.language });
    });

    test('captures the first-visit workspace in Arabic', async ({ page, context }) => {
      await openWorkspace(page, context, combination.language);
      await expect(page.getByRole('button', { name: 'الأداء والتقارير', exact: true })).toBeVisible({ timeout: 30000 });
      await expect(page.locator('html')).toHaveAttribute('lang', 'ar-SA');
      await page.screenshot({ path: `${SCREENSHOT_DIR}/desktop-${combination.label}.png` });
    });

    test.afterAll(async () => {
      await setSettings({ theme: 'light', language: 'en-US' });
    });
  });
}
