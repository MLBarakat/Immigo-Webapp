import { test, expect, type Page } from '@playwright/test';
import { ensureAuthenticated } from './fixtures/auth';

/**
 * Stateful user_settings mock for the shared seeded user so a settings write
 * persists across a reload within this test without touching real rows.
 * Supabase queries include `?select=*`/`?on_conflict=` query strings and the
 * app upserts with POST, so the route must accept queries and both write verbs.
 */
async function mockUserSettings(page: Page): Promise<{ row: Record<string, unknown> }> {
  const state = {
    row: {
      user_id: 'e2e-settings-user',
      language: 'en-US',
      theme: 'light',
      ai_voice_id: 'Ruth',
      live_feedback_enabled: true,
      mic_mode: 'voice_activity',
      barge_in: 'balanced',
      progress_report_frequency: 'after_session',
      font_size: 'default',
      has_seen_welcome: true,
      onboarding_status: 'completed',
      onboarding_completed_at: null,
      onboarding_skipped_at: null,
      preferred_mode: 'standard',
      mic_consent_version: '1',
      notifications_enabled: false,
      reminder_time: '19:00',
      input_device_id: null,
      output_device_id: null,
      location_state: null,
      account_timezone: 'UTC',
      learning_goal: null,
      weekly_graded_answer_target: null,
      question_bank_test_version: '2020',
      include_english_simulation: false,
      learning_motivation: null,
      interview_timeframe: null,
      self_rated_civics: null,
      spoken_english_level: null,
      n400_filing_window: null,
      age_residency_exception: null,
      learning_profile_updated_at: null,
      learning_profile_version: null,
      workspace_layout: null,
      workspace_layout_rev: 0,
    } as Record<string, unknown>,
  };

  await page.route('**/rest/v1/user_settings*', async (route) => {
    const method = route.request().method();
    if (method === 'POST' || method === 'PATCH') {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      state.row = { ...state.row, ...body };
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(state.row),
    });
  });

  return state;
}

test.describe('Settings persistence', () => {
  test('persists font size across reload', async ({ context, page }) => {
    const settings = await mockUserSettings(page);
    await ensureAuthenticated(context, page);

    const root = page.locator('html');
    const increase = page.getByRole('button', { name: /increase font size/i });
    const decrease = page.getByRole('button', { name: /decrease font size/i });
    await expect(increase).toBeVisible({ timeout: 20000 });
    await expect(root).toHaveAttribute('data-font-size', 'default');

    // Reset to the smallest size so the final applied size is deterministic.
    // Writes are serialized in a queue; wait for each upsert to be stored and
    // for React to re-render the selector before clicking again.
    for (const expected of ['small', 'extra-small']) {
      await expect(decrease).toBeEnabled();
      await decrease.click();
      await expect(root).toHaveAttribute('data-font-size', expected);
      await expect.poll(() => settings.row.font_size, { timeout: 20000 }).toBe(expected);
    }
    await expect(decrease).toBeDisabled();

    // Move up to a non-default size: extra-small -> small -> default -> large.
    for (const expected of ['small', 'default', 'large']) {
      await expect(increase).toBeEnabled();
      await increase.click();
      await expect(root).toHaveAttribute('data-font-size', expected);
      await expect.poll(() => settings.row.font_size, { timeout: 20000 }).toBe(expected);
    }

    const applied = await page.evaluate(() => ({
      attribute: document.documentElement.getAttribute('data-font-size'),
      size: document.documentElement.style.fontSize,
    }));
    expect(applied.attribute).not.toBeNull();
    expect(applied.size).not.toBe('');
    expect(applied).toEqual({ attribute: 'large', size: '112.5%' });

    await page.reload();
    await page.waitForLoadState('domcontentloaded');

    // The app must still load and re-apply the saved size.
    await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 20000 });
    await expect(root).toHaveAttribute('data-font-size', 'large', { timeout: 20000 });
    const restored = await page.evaluate(() => ({
      attribute: document.documentElement.getAttribute('data-font-size'),
      size: document.documentElement.style.fontSize,
    }));
    expect(restored).toEqual(applied);
  });
});
