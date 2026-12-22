// Small UI actions shared by smoke specs. They use only real controls.
import fs from 'node:fs';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';

const enConversation = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'src/i18n/locales/en-US/conversation.json'), 'utf8'),
) as Record<string, unknown>;

type Catalog = Record<string, unknown>;

function lookupKey(catalog: Catalog, key: string): string | null {
  let current: unknown = catalog;
  for (const part of key.split('.')) {
    if (typeof current !== 'object' || current === null || Array.isArray(current)) return null;
    current = (current as Catalog)[part];
  }
  return typeof current === 'string' ? current : null;
}

export function translate(key: string, params: Record<string, unknown> = {}): string {
  const template = lookupKey(enConversation as Catalog, key);
  if (template === null) return key;
  return template.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => {
    const value = params[name];
    if (Array.isArray(value)) return value.join(', ');
    if (value === null || value === undefined) return '';
    return String(value);
  });
}

export async function openSubsection(page: Page, layoutKey: string): Promise<void> {
  const toggle = page.getByTestId(`panel-subsection-${layoutKey}`).getByRole('button').first();
  await expect(toggle).toBeVisible({ timeout: 20000 });
  if (await toggle.getAttribute('aria-expanded') === 'false') {
    await toggle.click();
  }
}

export async function startPracticeMode(page: Page): Promise<void> {
  const input = page.getByTestId('centerpanel-input');
  if (await input.isEnabled().catch(() => false)) return;
  const radio = page.getByRole('radio', { name: /Practice Mode/i });
  await expect(radio).toBeEnabled({ timeout: 30000 });
  if (await radio.isChecked()) {
    // Selecting an already-selected mode is a no-op; Begin starts it.
    await page.getByTestId('begin-mode-practice').click();
  } else {
    const option = page.locator('label').filter({ hasText: /Practice Mode/i }).first();
    await option.waitFor({ state: 'visible', timeout: 20000 });
    await option.click();
  }
  await expect(input).toBeEnabled({ timeout: 30000 });
}

export async function sendTextAnswer(page: Page, text: string): Promise<void> {
  const input = page.getByTestId('centerpanel-input');
  await expect(input).toBeEnabled({ timeout: 30000 });
  await input.fill(text);
  // Wait for this turn's response before the caller can send the next answer,
  // so rapid sends cannot interleave with a completing set.
  const response = page.waitForResponse((res) => (
    res.url().includes('/transcript') && res.request().method() === 'POST'
  ), { timeout: 30000 });
  await page.getByTestId('centerpanel-send').click();
  await response;
  await expect.poll(async () => {
    if ((await input.count()) === 0) return '';
    return input.first().inputValue();
  }, { timeout: 15000 }).toBe('');
  await expect(page.getByTestId('conversation-history-log')).toContainText(text);
}

export async function dismissDailyBrief(page: Page): Promise<void> {
  const brief = page.getByTestId('daily-brief-card');
  await expect(brief).toBeVisible({ timeout: 30000 });
  await brief.getByRole('button', { name: /not now/i }).first().click();
  await expect(brief).toHaveCount(0);
}

export async function dismissWelcomeBack(page: Page): Promise<void> {
  const card = page.getByTestId('welcome-back-card');
  await expect(card).toBeVisible({ timeout: 30000 });
  await card.getByTestId('card-action-grid').getByRole('button', { name: /not now/i }).first().click();
  await expect(card).toHaveCount(0);
}

/** Answers a full set through the real composer and waits for each turn. */
export async function completeCurrentSet(page: Page, size: number, prefix = 'answer'): Promise<void> {
  for (let index = 0; index < size; index += 1) {
    await sendTextAnswer(page, `${prefix} ${index + 1}`);
  }
}

export async function startStandardInterview(page: Page): Promise<void> {
  const input = page.getByTestId('centerpanel-input');
  if (await input.isEnabled().catch(() => false)) return;
  const radio = page.getByRole('radio', { name: /Interview Simulation/i });
  await expect(radio).toBeEnabled({ timeout: 30000 });
  if (await radio.isChecked()) {
    // Selecting an already-selected mode is a no-op; Begin starts it.
    await page.getByTestId('begin-mode-standard').click();
  } else {
    const option = page.locator('label').filter({ hasText: /Interview Simulation/i }).first();
    await option.waitFor({ state: 'visible', timeout: 20000 });
    await option.click();
  }
  await expect(input).toBeEnabled({ timeout: 30000 });
}
