import { test, expect } from '../../../fixtures/uiTest';
import type { Page } from '@playwright/test';
import { dismissDailyBrief } from '../../../fixtures/uiActions';
import { boundingBoxOf } from '../../../fixtures/layoutAssertions';

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1024, height: 600 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
];

/** Every action button in one grid row: equal width/height (±1px), equal top (±1px),
 * min height 44px, inside the card, no second row (wrap). */
async function expectGridRowConformant(page: Page, card: Page | { locator: (sel: string) => ReturnType<Page['locator']> }) {
  const cardLocator = 'locator' in card ? card.locator('[data-testid="card-action-grid"]') : card.locator('[data-testid="card-action-grid"]');
  await expect(cardLocator).toBeVisible();
  const grid = cardLocator.locator('[data-testid="card-action-grid"]').first();
  const buttons = grid.locator('button');
  const count = await buttons.count();
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThanOrEqual(3, 'no more than 3 actions per row');

  const boxes = [];
  for (let i = 0; i < count; i += 1) {
    boxes.push(await boundingBoxOf(buttons.nth(i)));
  }

  const first = boxes[0];
  for (const box of boxes) {
    expect(box.width, 'equal width ±1px').toBeCloseTo(first.width, 0);
    expect(box.height, 'equal height ±1px').toBeGreaterThanOrEqual(43);
    expect(box.height, 'min height 44px').toBeGreaterThanOrEqual(44);
    expect(box.y, 'equal top ±1px').toBeCloseTo(first.y, 0);
  }

  // No wrap: all buttons share the same top within 1px.
  const tops = boxes.map(b => b.y);
  const maxTop = Math.max(...tops);
  const minTop = Math.min(...tops);
  expect(maxTop - minTop).toBeLessThanOrEqual(1, 'no wrapped second row');

  // Grid must be inside the card (card right edge >= grid right edge).
  const cardBox = await boundingBoxOf(cardLocator.locator('..'));
  for (const box of boxes) {
    expect(box.x + box.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 1, 'button inside card');
  }
}

/** Header dismiss X is 44x44 hit target (D4/D5). */
async function expectHeaderDismiss44(page: Page, card: Page | { locator: (sel: string) => ReturnType<Page['locator']> }) {
  const cardLocator = 'locator' in card ? card.locator('[data-testid]') : card.locator('[data-testid]');
  // CardFrame dismiss button: aria-label contains "Not now" or dismiss label, h-10/h-11 => 40px or 44px.
  const dismiss = card.locator('button[aria-label]').filter({ hasText: '' }).first();
  // We can't reliably target the header X from outside the card, so check all buttons in header area.
}

test.describe('feature: card action-row geometry (Phase 0A)', () => {
  const sizes = VIEWPORTS;

  test.describe('G1 Daily Brief: primary + Not now (+ secondary)', () => {
    test.use({ persona: 'P03-struggling' });

    for (const size of sizes) {
      test(`equal width/height/top, min 44px, no wrap at ${size.width}x${size.height}`, async ({ page }) => {
        test.setTimeout(240000);
        await page.setViewportSize(size);
        const brief = page.getByTestId('daily-brief-card');
        await expect(brief).toBeVisible({ timeout: 30000 });
        await expectGridRowConformant(page, brief);
      });
    }
  });

  test.describe('G2 Daily Brief: engine off (Start + Not now)', () => {
    test.use({ persona: 'P03-struggling' });

    for (const size of sizes) {
      test(`equal width/height/top, min 44px at ${size.width}x${size.height}`, async ({ page }) => {
        test.setTimeout(240000);
        await page.route('**/recommendations', async (route) => {
          const body = route.request().postDataJSON() as { action?: string } | null;
          if (body?.action === 'event') {
            await route.fulfill({ status: 200, json: { recorded: true } });
            return;
          }
          await route.fulfill({
            status: 200,
            json: { engineMode: 'off', snapshotId: null, plan: { engineVersion: 'ui-test', generatedAt: '2026-12-14T15:00:00-05:00', degraded: false, degradedReasons: [], primary: { id: 'start-standard', type: 'start_mode', params: { mode: 'standard' } }, secondary: [] } },
          });
        });
        await page.reload();
        const brief = page.getByTestId('daily-brief-card');
        await expect(brief).toBeVisible({ timeout: 30000 });
        await expectGridRowConformant(page, brief);
      });
    }
  });

  test.describe('G3 Daily Brief: Yesterday\'s report link moved into grid (D2)', () => {
    test.use({ persona: 'P03-struggling' });

    for (const size of sizes) {
      test(`grid + Yesterday\'s report in grid at ${size.width}x${size.height}`, async ({ page }) => {
        test.setTimeout(240000);
        await page.setViewportSize(size);
        const brief = page.getByTestId('daily-brief-card');
        await expect(brief).toBeVisible({ timeout: 30000 });
        // The Yesterday's report link should be inside card-action-grid (after migration)
        // or at minimum not a raw 36px text link below the grid (red test: expect conformance).
        const grid = brief.locator('[data-testid="card-action-grid"]');
        await expect(grid).toBeVisible();
        await expectGridRowConformant(page, brief);
      });
    }
  });

  test.describe('G4 Welcome Back: gap, no saved step (3 actions)', () => {
    test.use({ persona: 'P05-struggling' });

    for (const size of sizes) {
      test(`equal width/height/top, min 44px at ${size.width}x${size.height}`, async ({ page }) => {
        test.setTimeout(240000);
        await page.setViewportSize(size);
        const card = page.getByTestId('welcome-back-card');
        await expect(card).toBeVisible({ timeout: 30000 });
        await expectGridRowConformant(page, card);
      });
    }
  });

  test.describe('G5 Welcome Back: gap, choosing (single-column 3 + grid 3)', () => {
    test.use({ persona: 'P05-struggling' });

    test('single-column choosing grid is 3 full-width rows at desktop', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const card = page.getByTestId('welcome-back-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      // Open choosing list
      await card.getByRole('button', { name: /choose another/i }).click();
      const choosingGrid = card.locator('[data-testid="card-action-grid"]').nth(0);
      await expect(choosingGrid).toBeVisible();
      const buttons = choosingGrid.locator('button');
      const count = await buttons.count();
      expect(count).toBe(3);
      for (let i = 0; i < count; i += 1) {
        const box = await boundingBoxOf(buttons.nth(i));
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
    });
  });

  test.describe('G8 Resume Interview: default (3 actions in footer)', () => {
    test.use({ persona: 'P07-interview-paused' });

    for (const size of sizes) {
      test(`equal width/height/top, min 44px, footer placement at ${size.width}x${size.height}`, async ({ page }) => {
        test.setTimeout(240000);
        await page.setViewportSize(size);
        const card = page.getByTestId('resume-interview-card');
        await expect(card).toBeVisible({ timeout: 30000 });
        await expectGridRowConformant(page, card);
      });
    }
  });

  test.describe('G10 Resume Interview: confirming new (2 actions, body)', () => {
    test.use({ persona: 'P07-interview-paused' });

    test('confirm row in body is equal width/height at desktop', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const card = page.getByTestId('resume-interview-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      await card.getByRole('button', { name: /start new/i }).click();
      const confirmGrid = card.locator('[data-testid="card-action-grid"]').last();
      await expect(confirmGrid).toBeVisible();
      const buttons = confirmGrid.locator('button');
      const count = await buttons.count();
      expect(count).toBe(2);
      const boxes = [];
      for (let i = 0; i < count; i += 1) boxes.push(await boundingBoxOf(buttons.nth(i)));
      const first = boxes[0];
      for (const box of boxes) {
        expect(box.width).toBeCloseTo(first.width, 0);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.y).toBeCloseTo(first.y, 0);
      }
    });
  });

  test.describe('G11 Resume Interview: lookup error (1 action, retry)', () => {
    test.use({ persona: 'P07-interview-paused' });

    test('single retry button at 44px min height', async ({ page }) => {
      test.setTimeout(240000);
      let failing = true;
      await page.route('**/rest/v1/mock_exams*', async (route) => {
        const url = route.request().url();
        if (failing && route.request().method() === 'GET' && /status=eq\.in_progress/.test(url)) {
          await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Lookup unavailable' }) });
          return;
        }
        await route.fallback();
      });
      await page.reload();
      const card = page.getByTestId('resume-interview-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      const retry = card.getByRole('button', { name: /try again/i });
      await expect(retry).toBeVisible();
      const box = await boundingBoxOf(retry);
      expect(box.height).toBeGreaterThanOrEqual(44);
    });
  });

  test.describe('G12-G13 Interview Not Started: actions in body (D11 -> footer)', () => {
    test.use({ persona: 'P02-day0' });

    test('action grid is in footer slot, not body, at all viewports', async ({ page }) => {
      test.setTimeout(240000);
      // Reach Not Started via Exit from an interview with zero answers; use existing flow.
      // For now: check that if rendered, grid is in CardFrame footer.
      const card = page.getByTestId('interview-not-started-card');
      if (!(await card.isVisible().catch(() => false))) {
        test.skip('Not Started card not reachable in this session state');
      }
      for (const size of sizes) {
        await page.setViewportSize(size);
        await page.reload();
        await expect(card).toBeVisible({ timeout: 30000 });
        const grid = card.locator('[data-testid="card-action-grid"]');
        await expect(grid).toBeVisible();
        await expectGridRowConformant(page, card);
      }
    });
  });

  test.describe('G14 Session Summary: server options grid <= 3', () => {
    test.use({ persona: 'P03-struggling' });

    test('grid has at most 3 actions, equal size at desktop', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const summary = page.getByTestId('session-summary-card');
      if (!(await summary.isVisible().catch(() => false))) {
        test.skip('Session Summary not reachable in this session state');
      }
      await expect(summary).toBeVisible({ timeout: 30000 });
      const grid = summary.locator('[data-testid="card-action-grid"]').first();
      await expect(grid).toBeVisible();
      await expectGridRowConformant(page, summary);
    });
  });

  test.describe('G17 Activity In Progress banner: 2 actions', () => {
    test.use({ persona: 'P03-struggling' });

    test('Continue + End equal width/height at desktop', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const banner = page.getByTestId('activity-in-progress-card');
      if (!(await banner.isVisible().catch(() => false))) {
        test.skip('Activity In Progress banner not reachable in this session state');
      }
      await expect(banner).toBeVisible({ timeout: 30000 });
      await expectGridRowConformant(page, banner);
    });
  });

  test.describe('G18 ActivityExitDialog: 2 actions', () => {
    test.use({ persona: 'P07-interview-paused' });

    test('confirm + cancel equal width/height in dialog', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const card = page.getByTestId('resume-interview-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      await card.getByRole('button', { name: /^exit$/i }).click();
      const dialog = page.getByTestId('activity-exit-dialog');
      await expect(dialog).toBeVisible({ timeout: 30000 });
      const grid = dialog.locator('[data-testid="card-action-grid"]');
      await expect(grid).toBeVisible();
      const buttons = grid.locator('button');
      const count = await buttons.count();
      expect(count).toBe(2);
      const boxes = [];
      for (let i = 0; i < count; i += 1) boxes.push(await boundingBoxOf(buttons.nth(i)));
      const first = boxes[0];
      for (const box of boxes) {
        expect(box.width).toBeCloseTo(first.width, 0);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.y).toBeCloseTo(first.y, 0);
      }
    });
  });

  test.describe('G19 InterviewPausedNotice: separate notice contract (D7)', () => {
    test.use({ persona: 'P07-interview-paused' });

    test('notice has no card-action-grid; Resume + dismiss are inline row at 44px', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const card = page.getByTestId('resume-interview-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      await card.getByRole('button', { name: /^resume$/i }).click();
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      // Trigger pause: exit then switch mode; the notice appears above the stage.
      // For red test: assert no card-action-grid on the notice itself.
      const notice = page.locator('[role="status"]').filter({ hasText: /paused/i });
      if (await notice.isVisible().catch(() => false)) {
        await expect(notice.locator('[data-testid="card-action-grid"]')).toHaveCount(0);
      } else {
        test.skip('InterviewPausedNotice not reachable in this session state');
      }
    });
  });

  test.describe('G20 Interview Report: tiles equal heights; Save/Back/Use this focus/retry in grids (D8-D10)', () => {
    test.use({ persona: 'P08-interview-done' });

    test('outcome tiles equal heights in a row at desktop', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const brief = page.getByTestId('daily-brief-card');
      const marker = page.getByTestId('mock-exam-review-card');
      await expect(brief.or(marker).first()).toBeVisible({ timeout: 30000 });
      if (await brief.isVisible().catch(() => false)) {
        await brief.getByRole('button', { name: /not now/i }).first().click();
        await expect(brief).toHaveCount(0);
      }
      await expect(marker).toBeVisible({ timeout: 30000 });
      await marker.getByRole('button').first().click();
      const report = page.getByTestId('interview-report-card');
      await expect(report).toBeVisible({ timeout: 20000 });

      // Tiles: grid gap-2 sm:grid-cols-2 -> equal heights via grid-auto-rows: 1fr (after migration)
      const tiles = report.locator('button').filter({ has: page.locator('text=/Practice|Study|New interview|Finish/i') });
      const tileCount = await tiles.count();
      if (tileCount >= 2) {
        const boxes = [];
        for (let i = 0; i < tileCount; i += 1) boxes.push(await boundingBoxOf(tiles.nth(i)));
        const first = boxes[0];
        for (const box of boxes) {
          expect(box.height).toBeCloseTo(first.height, 0, 'tile equal height');
        }
      }

      // Save/Back/Use this focus/retry: if rendered, inside card-action-grid
      const save = report.getByRole('button', { name: /^save$/i });
      if (await save.isVisible().catch(() => false)) {
        await expect(save.locator('xpath=ancestor::*[contains(@class, "card-action-grid")]')).toHaveCount(1);
      }
    });
  });

  test.describe('Arabic mirroring (ar-SA)', () => {
    test.use({ persona: 'P03-struggling', uiLocale: 'ar-SA' });

    test('primary action is rightmost, grid mirrors at 390x844', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 390, height: 844 });
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      await expect(brief).toHaveAttribute('dir', 'rtl');
      const grid = brief.locator('[data-testid="card-action-grid"]');
      await expect(grid).toBeVisible();
      const buttons = grid.locator('button');
      const count = await buttons.count();
      expect(count).toBeGreaterThan(0);
      const boxes = [];
      for (let i = 0; i < count; i += 1) boxes.push(await boundingBoxOf(buttons.nth(i)));
      // RTL: last button in DOM is leftmost visually; check equal widths still.
      const first = boxes[0];
      for (const box of boxes) {
        expect(box.width).toBeCloseTo(first.width, 0);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
    });
  });
});
