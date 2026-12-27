import { test, expect } from '../../../fixtures/uiTest';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { catalogText } from '../../../fixtures/i18nAssertions';
import { dismissDailyBrief, startPracticeMode } from '../../../fixtures/uiActions';
import { expectNoHorizontalOverflow } from '../../../fixtures/layoutAssertions';

const en = (key: string) => catalogText('en-US', 'common', key);

interface FocusStop {
  label: string;
  hasIndicator: boolean;
  obscuredBy: string | null;
}

/**
 * Describes the focused element, whether the browser draws a visible focus
 * indicator on it, and whether its center lies under a visible sticky header
 * or the show-state status island (WCAG 2.2 Focus Not Obscured).
 */
async function focusStop(page: Page): Promise<FocusStop> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return { label: '<body>', hasIndicator: true, obscuredBy: null };
    const style = getComputedStyle(el);
    const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
    const shadow = style.boxShadow !== 'none' && style.boxShadow !== '';
    const ring = el.matches(':focus-visible') && (outline || shadow);
    const name = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 50);
    const testId = el.getAttribute('data-testid');
    const label = `${el.tagName.toLowerCase()}:${name}${testId ? `[${testId}]` : ''}`;

    const rect = el.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    let obscuredBy: string | null = null;
    if (rect.width > 0 && rect.height > 0) {
      const overlays: Array<{ element: HTMLElement; name: string }> = [];
      for (const sticky of Array.from(document.querySelectorAll<HTMLElement>('.sticky'))) {
        if (getComputedStyle(sticky).position === 'sticky') {
          overlays.push({ element: sticky, name: sticky.getAttribute('data-testid') || 'sticky-header' });
        }
      }
      const islandWrapper = document.querySelector<HTMLElement>('[data-testid="app-status-island-wrapper"][data-visible="true"]');
      if (islandWrapper) {
        for (const part of Array.from(islandWrapper.querySelectorAll<HTMLElement>('[data-testid="app-status-island"], [data-testid="standard-interview-timer"]'))) {
          overlays.push({ element: part, name: 'status-island' });
        }
      }
      for (const { element: overlay, name } of overlays) {
        if (overlay.contains(el)) continue;
        const overlayStyle = getComputedStyle(overlay);
        if (overlayStyle.display === 'none' || overlayStyle.visibility === 'hidden' || parseFloat(overlayStyle.opacity) === 0) continue;
        const box = overlay.getBoundingClientRect();
        if (box.width === 0 || box.height === 0) continue;
        if (centerX >= box.left && centerX <= box.right && centerY >= box.top && centerY <= box.bottom) {
          obscuredBy = name;
          break;
        }
      }
    }
    return { label, hasIndicator: ring, obscuredBy };
  });
}

test.describe('feature: accessibility', () => {
  test.use({ persona: 'P03-struggling' });

  test('A11Y-01 keyboard only: header controls and the composer are reachable in order, every stop shows focus, focus never gets stuck', async ({ page }) => {
    await dismissDailyBrief(page);
    await startPracticeMode(page);
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

    const stops: FocusStop[] = [];
    for (let i = 0; i < 70; i += 1) {
      await page.keyboard.press('Tab');
      stops.push(await focusStop(page));
    }
    const labels = stops.map((stop) => stop.label);
    const joined = labels.join(' | ');

    for (const expected of [en('header.openNotifications'), en('header.openSettings'), en('header.openAccount'), en('header.signOut')]) {
      expect(joined, `Tab must reach "${expected}"`).toContain(expected);
    }
    expect(joined, 'Tab must reach the answer composer').toContain('centerpanel-input');

    const noIndicator = stops.filter((stop) => !stop.hasIndicator).map((stop) => stop.label);
    expect(noIndicator, 'every focus stop must draw a visible indicator').toEqual([]);

    const obscured = stops
      .filter((stop) => stop.obscuredBy)
      .map((stop) => `${stop.label} under ${stop.obscuredBy}`);
    expect(obscured, 'no focused control may be hidden under sticky headers or the status island').toEqual([]);

    // No trap: the same control never keeps focus across consecutive Tab presses.
    for (let i = 3; i < labels.length; i += 1) {
      const window = labels.slice(i - 3, i + 1);
      expect(new Set(window).size, `focus stuck on ${window[0]}`).toBeGreaterThan(1);
    }
    // And Shift+Tab walks back.
    const before = (await focusStop(page)).label;
    await page.keyboard.press('Shift+Tab');
    expect((await focusStop(page)).label).not.toBe(before);
  });

  test('A11Y-02 header and navigation expose meaningful accessible names', async ({ page }) => {
    await expect(page.getByRole('button', { name: en('header.openAccount') })).toBeVisible({ timeout: 30000 });
    await expect(page.locator('header').first()).toMatchAriaSnapshot(`
      - banner:
        - img "ImmiGo Logo"
        - navigation:
          - button "Select Language"
          - button "Decrease font size"
          - button "Increase font size"
          - button /Open notifications/
          - button "Help & Support"
          - button "Invite a Friend"
          - button "Open application settings"
          - button "Open account settings"
          - button "Sign out"
    `);
    // Every button anywhere on the workspace has a name.
    const unnamed = await page.evaluate(() => Array.from(document.querySelectorAll('button, [role="button"]'))
      .filter((el) => {
        const rect = (el as HTMLElement).getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return false;
        const name = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || (el.textContent ?? '').trim() || el.getAttribute('title');
        return !name;
      })
      .map((el) => el.outerHTML.slice(0, 120)));
    expect(unnamed, 'buttons without an accessible name').toEqual([]);
  });

  test('A11Y-03 axe finds no serious or critical violations on the main screens', async ({ page }) => {
    const blocking: string[] = [];
    const scan = async (label: string) => {
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      for (const violation of results.violations) {
        if (violation.impact !== 'serious' && violation.impact !== 'critical') continue;
        blocking.push(`${label}: ${violation.id} (${violation.impact}) x${violation.nodes.length}: ${violation.nodes[0]?.target.join(' ')}`);
      }
    };

    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
    await scan('workspace with the daily brief');

    await dismissDailyBrief(page);
    await scan('workspace, mode picker');

    await page.getByRole('button', { name: en('header.openNotifications') }).first().click();
    await expect(page.locator('[role="dialog"][aria-modal="true"]')).toBeVisible();
    await scan('notifications');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: en('header.openSettings') }).click();
    await expect(page.locator('[role="dialog"][aria-modal="true"]')).toBeVisible();
    await scan('application settings');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: en('header.openAccount') }).click();
    await expect(page.getByRole('button', { name: en('header.signOut') })).toBeVisible();
    await scan('account settings');

    expect(blocking, 'serious or critical axe violations').toEqual([]);
  });

  test('A11Y-04 reduced motion stops CSS animations during practice', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await dismissDailyBrief(page);
    await startPracticeMode(page);
    const running = await page.evaluate(() => document.getAnimations()
      .filter((animation) => animation.playState === 'running' && animation instanceof CSSAnimation)
      .map((animation) => (animation as CSSAnimation).animationName));
    expect(running, 'CSS animations still running with prefers-reduced-motion: reduce').toEqual([]);
  });

  test('A11Y-04 at 200 percent zoom (640 px wide) the workspace does not overflow and the header stays reachable', async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
    await expectNoHorizontalOverflow(page, 'workspace at 200% zoom');
    const card = await page.getByTestId('daily-brief-card').boundingBox();
    expect(card && card.x >= 0 && card.x + card.width <= 640, 'daily brief card inside the viewport width').toBe(true);
    await dismissDailyBrief(page);
    await expectNoHorizontalOverflow(page, 'mode picker at 200% zoom');
    await expect(page.getByRole('button', { name: en('header.openMenu') }).or(page.getByRole('button', { name: en('header.openAccount') })).first()).toBeVisible();
  });
});
