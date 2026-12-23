import { test, expect } from '../../../fixtures/uiTest';
import type { Page } from '@playwright/test';
import { getAdminClient } from '../../../seed/seedPersona';
import { dismissDailyBrief, startPracticeMode } from '../../../fixtures/uiActions';

/**
 * Notification centre depth (HDR-03 only covers open/close and the welcome
 * item). The mailbox is device-local (`immigo_notifications_<userId>`), so the
 * specs seed it through localStorage and then drive the real panel.
 */

interface SeedNotification {
  id: string;
  type: 'reminder' | 'session' | 'system';
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}

async function seedMailbox(page: Page, userId: string, items: SeedNotification[]): Promise<void> {
  // The app seeds its own welcome item asynchronously after sign-in and then
  // persists its state; overwriting storage earlier would be clobbered by it.
  await expect(page.getByRole('button', { name: /open notifications/i }).locator('span')).toHaveText('1', { timeout: 30000 });
  await page.evaluate(({ userId: id, list }) => {
    window.localStorage.setItem(`immigo_notifications_${id}`, JSON.stringify(list));
    // The welcome item is seeded once per account; mark it done so only the
    // items above exist.
    window.localStorage.setItem(`immigo_notifications_seeded_${id}`, 'true');
  }, { userId, list: items });
  await page.reload();
  await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
}

function item(id: string, title: string, read: boolean): SeedNotification {
  return {
    id,
    type: 'system',
    title,
    body: `${title} body`,
    createdAt: '2026-12-14T12:00:00.000Z',
    read,
  };
}

const bell = (page: Page) => page.getByRole('button', { name: /open notifications/i });
const panel = (page: Page) => page.getByRole('dialog', { name: /notifications & reminders/i });
const badge = (page: Page) => bell(page).locator('span');

test.describe('feature: notification centre', () => {
  test.use({ persona: 'P03-struggling' });

  test('HDR-06 read state: tapping an item and Mark all as read keep the bell badge in step; Clear all empties it for good', async ({ page, uiSession }) => {
    const userId = uiSession.seeded.userId;
    await seedMailbox(page, userId, [
      item('n1', 'Alpha', false),
      item('n2', 'Bravo', false),
      item('n3', 'Charlie', true),
    ]);
    await expect(badge(page)).toHaveText('2');

    await bell(page).click();
    const dialog = panel(page);
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(dialog.locator('#notifications-title + span')).toHaveText('2');
    await expect(dialog.getByLabel('Unread notification')).toHaveCount(2);

    // Tapping one unread item marks only that one read.
    await dialog.getByRole('button', { name: /Alpha/ }).click();
    await expect(dialog.getByLabel('Unread notification')).toHaveCount(1);
    await expect(dialog.locator('#notifications-title + span')).toHaveText('1');

    // Tapping an already-read item changes nothing.
    await dialog.getByRole('button', { name: /Charlie/ }).click();
    await expect(dialog.getByLabel('Unread notification')).toHaveCount(1);

    await dialog.getByRole('button', { name: /mark all as read/i }).click();
    await expect(dialog.getByLabel('Unread notification')).toHaveCount(0);
    // With nothing unread the control stays but is disabled.
    await expect(dialog.getByRole('button', { name: /mark all as read/i })).toBeDisabled();

    // Closing with Escape returns focus to the bell, which now has no badge.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden({ timeout: 10000 });
    await expect(bell(page)).toBeFocused();
    await expect(badge(page)).toHaveCount(0);

    // Read state survives a reload.
    await page.reload();
    await expect(bell(page)).toBeVisible({ timeout: 30000 });
    await expect(badge(page)).toHaveCount(0);

    // Clear all: empty state now, and still empty (no re-seeded welcome) later.
    await bell(page).click();
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await dialog.getByRole('button', { name: /clear all/i }).click();
    await expect(dialog.getByText(/you're all caught up/i)).toBeVisible();
    await expect(dialog.getByText('Alpha')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(bell(page)).toBeVisible({ timeout: 30000 });
    await bell(page).click();
    await expect(dialog.getByText(/you're all caught up/i)).toBeVisible({ timeout: 10000 });
    await expect(dialog.getByText('Welcome to ImmiGO')).toHaveCount(0);
  });

  test('HDR-07 reminders: the switch and time persist, a past-due reminder arrives once per day, and the time field locks when off', async ({ page, uiSession }) => {
    const userId = uiSession.seeded.userId;
    const db = getAdminClient();
    await seedMailbox(page, userId, [item('w1', 'Seeded welcome', true)]);

    await bell(page).click();
    const dialog = panel(page);
    await expect(dialog).toBeVisible({ timeout: 10000 });
    const toggle = dialog.getByRole('switch', { name: /practice reminders/i });
    const time = dialog.getByLabel(/reminder time/i);
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(time).toBeDisabled();

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(time).toBeEnabled();
    // 00:01 is already past at the frozen clock, so the reminder is due now.
    await time.fill('00:01');
    await expect.poll(async () => {
      const { data } = await db
        .from('user_settings')
        .select('notifications_enabled, reminder_time')
        .eq('user_id', userId)
        .maybeSingle();
      return data ? { on: data.notifications_enabled, time: String(data.reminder_time ?? '').slice(0, 5) } : null;
    }, { timeout: 15000 }).toEqual({ on: true, time: '00:01' });

    await expect(dialog.getByText('Time to practice')).toHaveCount(1, { timeout: 15000 });
    await expect(dialog.getByLabel('Unread notification')).toHaveCount(1);

    // One reminder per local day: a reload must not add a second.
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(bell(page)).toBeVisible({ timeout: 30000 });
    await bell(page).click();
    await expect(dialog.getByText('Time to practice')).toHaveCount(1, { timeout: 10000 });

    // Switching reminders off persists and locks the time field again.
    await dialog.getByRole('switch', { name: /practice reminders/i }).click();
    await expect(dialog.getByRole('switch', { name: /practice reminders/i })).toHaveAttribute('aria-checked', 'false');
    await expect(dialog.getByLabel(/reminder time/i)).toBeDisabled();
    await expect.poll(async () => {
      const { data } = await db.from('user_settings').select('notifications_enabled').eq('user_id', userId).maybeSingle();
      return data?.notifications_enabled ?? null;
    }, { timeout: 15000 }).toBe(false);
  });

  test('HDR-08 browser notification permission states are explained in the panel', async ({ page, uiSession }) => {
    // The Notification API is stubbed per state so each branch is deterministic.
    for (const state of ['denied', 'granted'] as const) {
      await page.addInitScript((permission) => {
        const Stub = function () { /* no-op */ } as unknown as typeof Notification;
        Object.defineProperty(Stub, 'permission', { get: () => permission });
        (Stub as unknown as { requestPermission: () => Promise<string> }).requestPermission = async () => permission;
        (window as unknown as { Notification: typeof Notification }).Notification = Stub;
      }, state);
      await page.reload();
      await expect(bell(page)).toBeVisible({ timeout: 30000 });
      await bell(page).click();
      const dialog = panel(page);
      await expect(dialog).toBeVisible({ timeout: 10000 });
      if (state === 'denied') {
        await expect(dialog.getByText(/notifications are blocked/i)).toBeVisible();
        await expect(dialog.getByRole('button', { name: /enable browser notifications/i })).toHaveCount(0);
      } else {
        await expect(dialog.getByText(/browser notifications are on/i)).toBeVisible();
        await expect(dialog.getByRole('button', { name: /enable browser notifications/i })).toHaveCount(0);
      }
      await page.keyboard.press('Escape');
    }
    expect(uiSession.seeded.userId).toBeTruthy();
  });

  test('HDR-10 every ended learning activity adds exactly one Session complete notification', async ({ page }) => {
    test.setTimeout(240000);
    await dismissDailyBrief(page);
    const open = async () => {
      await bell(page).click();
      const dialog = panel(page);
      await expect(dialog).toBeVisible({ timeout: 10000 });
      return dialog;
    };
    const entries = (dialog: ReturnType<typeof panel>) => dialog.getByRole('button', { name: /session complete/i });

    // Practice
    await startPracticeMode(page);
    await page.getByTestId('activity-exit-button').click();
    await page.getByTestId('activity-exit-dialog').getByRole('button', { name: /^end practice$/i }).click();
    await expect(page.getByTestId('ended-composer')).toHaveAttribute('data-situation', 'practiceEnded', { timeout: 20000 });
    let dialog = await open();
    await expect(entries(dialog)).toHaveCount(1, { timeout: 15000 });
    await page.keyboard.press('Escape');

    // Study
    await page.locator('label').filter({ hasText: /Study Mode/i }).first().click();
    await expect(page.getByTestId('centerpanel-input')).toBeEnabled({ timeout: 30000 });
    await page.getByTestId('activity-exit-button').click();
    await page.getByTestId('activity-exit-dialog').getByRole('button', { name: /^end study$/i }).click();
    await expect(page.getByTestId('ended-composer')).toHaveAttribute('data-situation', 'studyEnded', { timeout: 20000 });
    dialog = await open();
    await expect(entries(dialog)).toHaveCount(2, { timeout: 15000 });
    await page.keyboard.press('Escape');

    // Reload must not duplicate or lose them.
    await page.reload();
    await expect(bell(page)).toBeVisible({ timeout: 30000 });
    dialog = await open();
    await expect(entries(dialog)).toHaveCount(2);
  });
});
