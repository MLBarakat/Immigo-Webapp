// Phase 1 geometry helpers. Assertions read rendered measurements only.
import { expect, type Locator, type Page } from '@playwright/test';

export interface Box {
  width: number;
  height: number;
  x: number;
  y: number;
}

export async function documentOverflow(page: Page): Promise<{ clientWidth: number; scrollWidth: number }> {
  return page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
}

/** Invariant: no horizontal page overflow on any workspace tab or viewport. */
export async function expectNoHorizontalOverflow(page: Page, label = 'document'): Promise<void> {
  const { clientWidth, scrollWidth } = await documentOverflow(page);
  expect(scrollWidth, `${label} must not overflow horizontally`).toBeLessThanOrEqual(clientWidth);
}

/** Returns the scroll metrics for a card content element. */
export async function cardScrollMetrics(locator: Locator): Promise<{ scrollHeight: number; clientHeight: number }> {
  return locator.evaluate((element) => {
    const target = element as HTMLElement;
    return { scrollHeight: target.scrollHeight, clientHeight: target.clientHeight };
  });
}

/** Invariant: every card fits its stage without internal scroll, except the report. */
export async function expectCardFitsViewport(card: Locator, label = 'card'): Promise<void> {
  const metrics = await cardScrollMetrics(card);
  expect(metrics.scrollHeight, `${label} scrollHeight must not exceed clientHeight`).toBeLessThanOrEqual(
    metrics.clientHeight + 1,
  );
}

/** Invariant: the card stage blurs only the chat layer, never the card itself, and has a scrim. */
export async function expectStageBlurOnChatOnly(page: Page): Promise<void> {
  const chat = page.getByTestId('card-stage-chat');
  await expect(chat).toBeVisible();
  const chatFilter = await chat.evaluate((element) => getComputedStyle(element).filter);
  expect(chatFilter).toMatch(/blur\(/);

  const card = page.getByTestId('card-stage-card');
  await expect(card).toBeVisible();
  const cardFilter = await card.evaluate((element) => getComputedStyle(element).filter);
  expect(cardFilter === 'none' || cardFilter === '').toBe(true);

  const scrim = page.getByTestId('card-stage-scrim');
  await expect(scrim).toBeVisible();
}

export async function boundingBoxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`Element not visible for bounding box: ${String(locator)}`);
  return box;
}

/** Cards are centered in their stage: horizontal centres differ by at most 1px. */
export async function expectCenteredIn(locator: Locator, container: Locator): Promise<void> {
  const card = await boundingBoxOf(locator);
  const slot = await boundingBoxOf(container);
  expect(Math.abs((card.x + card.width / 2) - (slot.x + slot.width / 2))).toBeLessThanOrEqual(1);
}
