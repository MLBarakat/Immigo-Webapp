import { expect, test, type Page } from '@playwright/test';
import { completeOnboardingIfNeeded, ensureAuthenticated } from './fixtures/auth';

// Every case resets and then reads the same user's saved workspace_layout.
// Running them in parallel lets one viewport overwrite another's defaults.
test.describe.configure({ mode: 'serial' });

/**
 * R3 browser checks for the workspace layout (E-1.x in the remediation plan).
 * Runs against the local Supabase stack with the seeded e2e user. Fails loudly when setup is missing.
 *
 * Not covered here (reported as not run): E-1.3 modal leg, E-1.4 daily-brief layering,
 * the ar-SA run, dark-mode screenshots, and the second-context sync in E-1.2.
 */

const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR || 'test-results/workspace-layout';

async function resetLayoutForE2EUser(): Promise<void> {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error('Layout E2E needs VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (local stack). Refusing to run without them.');
  }
  const email = process.env.E2E_USER_EMAIL || 'e2e-test@immigo.app';
  const auth = { apikey: key, Authorization: `Bearer ${key}` };
  const listing = await fetch(`${url}/auth/v1/admin/users?per_page=1000`, { headers: auth });
  if (!listing.ok) throw new Error(`user lookup failed: ${listing.status}`);
  const users = (await listing.json()) as { users: Array<{ id: string; email?: string }> };
  const user = users.users.find((candidate) => candidate.email?.toLowerCase() === email.toLowerCase());
  if (!user) throw new Error(`E2E user ${email} not found. Run npm run seed:e2e first.`);
  const reset = await fetch(`${url}/rest/v1/user_settings?user_id=eq.${user.id}`, {
    method: 'PATCH',
    headers: { ...auth, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ workspace_layout: null, workspace_layout_rev: 0 }),
  });
  if (!reset.ok) throw new Error(`layout reset failed: ${reset.status}`);
}

async function openWorkspace(page: Page, context: Parameters<typeof ensureAuthenticated>[0]): Promise<void> {
  await ensureAuthenticated(context, page);
  await page.goto('/');
  await completeOnboardingIfNeeded(page);
  await expect(page.getByRole('button', { name: 'Performance & Reports', exact: true })).toBeVisible({ timeout: 30000 });
}

async function expectInViewport(page: Page, name: string, height: number): Promise<void> {
  const box = await page.getByRole('button', { name, exact: true }).boundingBox();
  expect(box, `${name} is rendered`).not.toBeNull();
  expect(box!.y + box!.height, `${name} bottom edge`).toBeLessThanOrEqual(height);
}

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 1280, height: 700 },
  { width: 1024, height: 600 },
]) {
  test.describe(`desktop ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test('E-1.1 first visit: top-level headers are inside the viewport and the question bank follows the height bucket', async ({ page, context }) => {
      await resetLayoutForE2EUser();
      await openWorkspace(page, context);
      for (const name of ['Performance & Reports', 'USCIS Knowledge Bank', 'Learning Modes', 'Learning Goals', 'Session Utilities']) {
        await expectInViewport(page, name, viewport.height);
      }
      // Learning Modes is open at 640px and taller, and collapsed in the compact band (560–639px).
      const modes = page.getByRole('button', { name: 'Learning Modes', exact: true });
      await expect(modes).toHaveAttribute('aria-expanded', viewport.height >= 640 ? 'true' : 'false');
      // The question bank toggle lives inside Learning Modes, so it is only rendered while that section is open.
      if (viewport.height >= 640) {
        await expect(page.getByRole('button', { name: 'Question Bank', exact: true })).toHaveAttribute('aria-expanded', viewport.height >= 780 ? 'true' : 'false');
      }
      await page.screenshot({ path: `${SCREENSHOT_DIR}/first-visit-${viewport.width}x${viewport.height}.png` });
    });

    test('E-1.2 a collapsed section stays collapsed after reload (saved per device class)', async ({ page, context }) => {
      await resetLayoutForE2EUser();
      await openWorkspace(page, context);
      const toggle = page.getByRole('button', { name: 'Performance & Reports', exact: true });
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      // Layout writes are coalesced for 400 ms and then saved; wait for the write before reloading.
      await page.waitForResponse((response) => response.url().includes('/rest/v1/user_settings') && response.request().method() === 'PATCH', { timeout: 15000 }).catch(() => undefined);
      await page.reload();
      await completeOnboardingIfNeeded(page);
      await expect(page.getByRole('button', { name: 'Performance & Reports', exact: true })).toHaveAttribute('aria-expanded', 'false', { timeout: 30000 });
      await page.getByRole('button', { name: 'Performance & Reports', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Performance & Reports', exact: true })).toHaveAttribute('aria-expanded', 'true');
    });

    test('E-1.3 (partial) a help popover opened near the bottom of a panel stays inside the viewport', async ({ page, context }) => {
      await resetLayoutForE2EUser();
      await openWorkspace(page, context);
      await page.getByRole('button', { name: 'About Performance & Reports', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Performance & Reports', exact: true });
      await expect(dialog).toBeVisible();
      const box = await dialog.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    });
  });
}

test.describe('mobile 390x844', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the Library tab shows the Performance and Knowledge Bank headers, with the performance section open', async ({ page, context }) => {
    await resetLayoutForE2EUser();
    await ensureAuthenticated(context, page);
    await page.goto('/');
    await completeOnboardingIfNeeded(page);
    await page.getByRole('button', { name: 'Library', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Performance & Reports', exact: true })).toHaveAttribute('aria-expanded', 'true', { timeout: 30000 });
    await expect(page.getByRole('button', { name: 'USCIS Knowledge Bank', exact: true })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/mobile-library-390x844.png` });
  });
});
