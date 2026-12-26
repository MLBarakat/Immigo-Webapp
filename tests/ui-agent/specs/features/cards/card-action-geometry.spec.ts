import { test, expect } from '../../../fixtures/uiTest';
import type { Locator, Page } from '@playwright/test';
import { boundingBoxOf, type Box } from '../../../fixtures/layoutAssertions';
import { dismissDailyBrief, sendTextAnswer, startPracticeMode, startStandardInterview } from '../../../fixtures/uiActions';

/**
 * Phase 0A card action-row geometry (plan §3A.2 step 3, audit section 5).
 *
 * Every action row is measured in the rendered browser:
 * - at most 3 actions per row (no 3+1 wrap);
 * - equal width and height (±1 px), equal top (±1 px);
 * - minimum height 44 px;
 * - inside the card;
 * - action rows live in the card grid, not as 36 px text-link rows;
 * - confirm/retry/Not-Started rows live in the footer, not the clippable body.
 *
 * Scenario IDs CRD-36..CRD-45 are registered in ui-acceptance.json.
 */

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1024, height: 600 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
];

function expectEqual(actual: number, expected: number, label: string): void {
  expect(Math.abs(actual - expected), label).toBeLessThanOrEqual(1);
}

async function boxesOf(locator: Locator): Promise<Box[]> {
  const count = await locator.count();
  const boxes: Box[] = [];
  for (let index = 0; index < count; index += 1) {
    boxes.push(await boundingBoxOf(locator.nth(index)));
  }
  return boxes;
}

/** Every visible card-action-grid inside the root is one row of equal, 44px buttons. */
async function expectGridRowsConformant(card: Locator): Promise<void> {
  const grids = card.getByTestId('card-action-grid');
  await expect(grids.first()).toBeVisible();
  const gridCount = await grids.count();
  const cardBox = await boundingBoxOf(card);
  for (let gridIndex = 0; gridIndex < gridCount; gridIndex += 1) {
    const grid = grids.nth(gridIndex);
    if (!(await grid.isVisible())) continue;
    const buttons = grid.getByRole('button');
    const count = await buttons.count();
    expect(count, 'a row has 1 to 3 actions').toBeGreaterThan(0);
    expect(count, 'no more than 3 actions per row (no 3+1 wrap)').toBeLessThanOrEqual(3);
    const boxes = await boxesOf(buttons);
    const first = boxes[0];
    for (const box of boxes) {
      expectEqual(box.width, first.width, 'equal width ±1px');
      expectEqual(box.height, first.height, 'equal height ±1px');
      expectEqual(box.y, first.y, 'equal top ±1px');
      expect(box.height, 'min height 44px').toBeGreaterThanOrEqual(44);
      expect(box.x + box.width, 'action stays inside the card').toBeLessThanOrEqual(cardBox.x + cardBox.width + 1);
    }
  }
}

/** Action controls (not header controls, not ReasonChips) must be 44px grid buttons. */
async function expectAllActionsInGrid(card: Locator): Promise<void> {
  const buttons = card.locator('button');
  const count = await buttons.count();
  for (let index = 0; index < count; index += 1) {
    const button = buttons.nth(index);
    if (!(await button.isVisible())) continue;
    const exempt = await button.evaluate((element) => (
      Boolean(element.closest('header')) || element.getAttribute('role') === 'button'
    ));
    if (exempt) continue;
    const inGrid = await button.evaluate((element) => Boolean(element.closest('[data-testid="card-action-grid"]')));
    expect(inGrid, `action "${await button.innerText()}" must be a CardActionGrid button`).toBe(true);
    const box = await boundingBoxOf(button);
    expect(box.height, `action "${await button.innerText()}" min height 44px`).toBeGreaterThanOrEqual(44);
  }
}

async function dismissBriefIfVisible(page: Page): Promise<void> {
  const brief = page.getByTestId('daily-brief-card');
  if (await brief.isVisible().catch(() => false)) {
    await dismissDailyBrief(page);
  }
}

async function openReport(page: Page): Promise<Locator> {
  const brief = page.getByTestId('daily-brief-card');
  const marker = page.getByTestId('mock-exam-review-card');
  await expect(brief.or(marker).first()).toBeVisible({ timeout: 30000 });
  await dismissBriefIfVisible(page);
  await expect(marker).toBeVisible({ timeout: 30000 });
  await marker.getByRole('button').first().click();
  const report = page.getByTestId('interview-report-card');
  await expect(report).toBeVisible({ timeout: 20000 });
  return report;
}

test.describe('feature: card action-row geometry (Phase 0A)', () => {
  test.describe('CRD-36 Daily Brief action row', () => {
    test.use({ persona: 'P03-struggling' });

    for (const size of VIEWPORTS) {
      test(`CRD-36 equal grid row, 44px, no text link at ${size.width}x${size.height}`, async ({ page }) => {
        test.setTimeout(240000);
        await page.setViewportSize(size);
        const brief = page.getByTestId('daily-brief-card');
        await expect(brief).toBeVisible({ timeout: 30000 });
        await expectGridRowsConformant(brief);
        await expectAllActionsInGrid(brief);
        const reportLink = brief.getByRole('button', { name: /yesterday's report/i });
        if (await reportLink.count() > 0) {
          await expect(reportLink).toBeVisible();
          const box = await boundingBoxOf(reportLink);
          expect(box.height, "Yesterday's report min height 44px").toBeGreaterThanOrEqual(44);
          expect(
            await reportLink.evaluate((element) => Boolean(element.closest('[data-testid="card-action-grid"]'))),
            "Yesterday's report lives in the action grid",
          ).toBe(true);
        }
      });
    }
  });

  test.describe('CRD-37 Daily Brief engine-off row', () => {
    test.use({ persona: 'P03-struggling' });

    test('CRD-37 Start an interview + Not now is one equal 44px row at 390x844', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.route('**/recommendations', async (route) => {
        const body = route.request().postDataJSON() as { action?: string } | null;
        if (body?.action === 'event') {
          await route.fulfill({ status: 200, json: { recorded: true } });
          return;
        }
        await route.fulfill({
          status: 200,
          json: {
            engineMode: 'off',
            snapshotId: null,
            plan: {
              engineVersion: 'ui-test',
              generatedAt: '2026-12-14T15:00:00-05:00',
              degraded: false,
              degradedReasons: [],
              primary: { id: 'start-standard', type: 'start_mode', params: { mode: 'standard' } },
              secondary: [],
            },
          },
        });
      });
      await page.reload();
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      await expectGridRowsConformant(brief);
      await expectAllActionsInGrid(brief);
    });
  });

  test.describe('CRD-38 Welcome Back action row', () => {
    test.use({ persona: 'P05-returning' });

    for (const size of VIEWPORTS) {
      test(`CRD-38 gap card equal 44px row at ${size.width}x${size.height}`, async ({ page }) => {
        test.setTimeout(240000);
        await page.setViewportSize(size);
        const card = page.getByTestId('welcome-back-card');
        await expect(card).toBeVisible({ timeout: 30000 });
        await expectGridRowsConformant(card);
        await expectAllActionsInGrid(card);
      });
    }

    test('CRD-38 Choose another opens a single-column 44px list', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const card = page.getByTestId('welcome-back-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      await card.getByRole('button', { name: /choose another/i }).click();
      const list = card.getByTestId('card-action-grid').first();
      const boxes = await boxesOf(list.getByRole('button'));
      expect(boxes.length).toBe(3);
      expect(boxes.every((box) => box.height >= 44)).toBe(true);
      expectEqual(boxes[1].x, boxes[0].x, 'single column shares the left edge');
    });
  });

  test.describe('CRD-39 Resume Interview action row', () => {
    test.use({ persona: 'P07-interview-paused' });

    for (const size of VIEWPORTS) {
      test(`CRD-39 default row equal 44px at ${size.width}x${size.height}`, async ({ page }) => {
        test.setTimeout(240000);
        await page.setViewportSize(size);
        const card = page.getByTestId('resume-interview-card');
        await expect(card).toBeVisible({ timeout: 30000 });
        await expectGridRowsConformant(card);
        await expectAllActionsInGrid(card);
      });
    }

    test('CRD-39 Start new confirm row lives in the footer and is equal 44px', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const card = page.getByTestId('resume-interview-card');
      await expect(card).toBeVisible({ timeout: 30000 });
      await card.getByRole('button', { name: /start new/i }).click();
      const confirm = card.getByRole('button', { name: /^start new$/i });
      await expect(confirm).toBeVisible();
      await expect(card.getByTestId('resume-interview-card-body').getByTestId('card-action-grid')).toHaveCount(0);
      await expectGridRowsConformant(card);
      await expectAllActionsInGrid(card);
    });
  });

  test.describe('CRD-40 Interview Not Started action row', () => {
    test.use({ persona: 'P02-day0' });

    test('CRD-40 action row lives in the footer and is equal 44px at 1280x800', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      await dismissDailyBrief(page);
      await startStandardInterview(page);
      await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
      await page.getByTestId('activity-exit-button').click();
      const dialog = page.getByTestId('activity-exit-dialog');
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await dialog.getByRole('button', { name: /^exit$/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });
      const card = page.getByTestId('interview-not-started-card');
      await expect(card).toBeVisible({ timeout: 20000 });
      await expect(card.getByTestId('interview-not-started-card-body').getByTestId('card-action-grid')).toHaveCount(0);
      await expectGridRowsConformant(card);
      await expectAllActionsInGrid(card);
    });
  });

  test.describe('CRD-41 Session Summary action row', () => {
    test.use({ persona: 'P03-struggling' });

    test('CRD-41 exit summary has no 36px text-link actions and a conformant grid at 1280x800', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      await dismissDailyBrief(page);
      await startPracticeMode(page);
      await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
      await sendTextAnswer(page, 'Geometry answer one.');
      await page.getByTestId('activity-exit-button').click();
      const dialog = page.getByTestId('activity-exit-dialog');
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await dialog.getByRole('button', { name: /end practice/i }).click();
      await expect(dialog).toBeHidden({ timeout: 10000 });
      const summary = page.getByTestId('session-summary-card');
      await expect(summary).toBeVisible({ timeout: 30000 });
      await expectGridRowsConformant(summary);
      await expectAllActionsInGrid(summary);
    });
  });

  test.describe('CRD-42 Activity Exit dialog action row', () => {
    test.use({ persona: 'P03-struggling' });

    test('CRD-42 confirm + cancel are one equal 44px row at 1280x800', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      await dismissDailyBrief(page);
      await startPracticeMode(page);
      await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
      await page.getByTestId('activity-exit-button').click();
      const dialog = page.getByTestId('activity-exit-dialog');
      await expect(dialog).toBeVisible({ timeout: 10000 });
      await expectGridRowsConformant(dialog);
      await expectAllActionsInGrid(dialog);
    });
  });

  test.describe('CRD-43 Interview Report decision geometry', () => {
    test.use({ persona: 'P08-interview-done' });

    test('CRD-43 outcome tiles have equal heights; Save and Back are an equal 2-column grid', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const report = await openReport(page);
      const next = report.getByRole('region', { name: /choose the next step/i });
      await expect(next).toBeVisible({ timeout: 20000 });

      // Outcome tiles: equal heights in every row (D8).
      const tile = next.getByRole('button', { name: /new interview/i }).first();
      const tileRow = tile.locator('xpath=parent::*');
      const tiles = tileRow.getByRole('button');
      await expect(tiles).toHaveCount(4);
      const tileBoxes = await boxesOf(tiles);
      for (const box of tileBoxes) {
        expectEqual(box.height, tileBoxes[0].height, 'outcome tiles equal height ±1px');
      }

      // Pending form: Save and Back are one equal grid row (D9).
      await tile.click();
      const save = next.getByRole('button', { name: /^save$/i });
      const back = next.getByRole('button', { name: /^back$/i });
      await expect(save).toBeVisible();
      await expect(back).toBeVisible();
      for (const button of [save, back]) {
        expect(
          await button.evaluate((element) => Boolean(element.closest('[data-testid="card-action-grid"]'))),
          'Save/Back live in CardActionGrid',
        ).toBe(true);
      }
      const saveBox = await boundingBoxOf(save);
      const backBox = await boundingBoxOf(back);
      expectEqual(saveBox.width, backBox.width, 'Save and Back equal width ±1px');
      expectEqual(saveBox.y, backBox.y, 'Save and Back share one row');
      expect(saveBox.height).toBeGreaterThanOrEqual(44);
      expect(backBox.height).toBeGreaterThanOrEqual(44);
    });
  });

  test.describe('CRD-44 Arabic Daily Brief action row', () => {
    test.use({ persona: 'P11-arabic', uiLocale: 'ar-SA' });

    test('CRD-44 mirrored equal 44px row at 390x844', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 390, height: 844 });
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      await expect(brief).toHaveAttribute('dir', 'rtl');
      await expectGridRowsConformant(brief);
      await expectAllActionsInGrid(brief);
    });
  });

  test.describe('CRD-45 CardFrame header targets', () => {
    test.use({ persona: 'P03-struggling' });

    test('CRD-45 dismiss X is a 44x44 target at 1280x800', async ({ page }) => {
      test.setTimeout(240000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const brief = page.getByTestId('daily-brief-card');
      await expect(brief).toBeVisible({ timeout: 30000 });
      const dismiss = brief.locator('header button[aria-label]').first();
      await expect(dismiss).toBeVisible();
      const box = await boundingBoxOf(dismiss);
      expect(box.width, 'dismiss X width 44px').toBeGreaterThanOrEqual(44);
      expect(box.height, 'dismiss X height 44px').toBeGreaterThanOrEqual(44);
    });
  });
});
