import { test, expect } from '../../../fixtures/uiTest';
import { getAdminClient } from '../../../seed/seedPersona';

test.describe('feature: onboarding', () => {
  test.use({ persona: 'P01-new' });

  test('ONB-02 onboarding steps: goal, mode, profile questions, can go back', async ({ page }) => {
    const shell = page.locator('[data-onboarding-step]');
    await expect(shell).toBeVisible({ timeout: 20000 });
    await expect(shell).toHaveAttribute('data-onboarding-step', '1');

    await page.getByRole('button', { name: /let's get started/i }).click();
    await expect(shell).toHaveAttribute('data-onboarding-step', '2');

    // Profile questions form keyboard radio groups.
    const goalGroup = page.getByRole('radiogroup', { name: /what's your main goal/i });
    await expect(goalGroup).toBeVisible({ timeout: 10000 });
    const firstRadio = goalGroup.getByRole('radio').first();
    const secondRadio = goalGroup.getByRole('radio').nth(1);
    await firstRadio.focus();
    await page.keyboard.press('ArrowRight');
    await expect(secondRadio).toBeFocused();
    await page.keyboard.press('Enter');

    // Selecting an answer opens the next required question; the rest stay listed.
    await expect(page.getByRole('radiogroup', { name: /when is your interview/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: /civics answers/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /spoken english/i })).toBeVisible();

    // Continue to the mode step via the goal skip (it advances to step 3).
    await page.getByRole('button', { name: /skip for now/i }).click();
    await expect(shell).toHaveAttribute('data-onboarding-step', '3', { timeout: 15000 });
    const modeGroup = page.getByRole('radiogroup', { name: /choose your learning mode/i });
    await expect(modeGroup).toBeVisible({ timeout: 10000 });
    await expect(modeGroup.getByRole('radio')).toHaveCount(3);
    for (const label of [/Interview Simulation/i, /Practice Mode/i, /Study Mode/i]) {
      await expect(modeGroup.getByRole('radio', { name: label })).toBeVisible();
    }

    // Back returns to the goal step and keeps the chosen answer.
    await page.getByRole('button', { name: /^back$/i }).click();
    await expect(shell).toHaveAttribute('data-onboarding-step', '2');
    const chosen = page.getByRole('button', { name: /change main goal/i });
    await expect(chosen).toContainText(/learn the civics questions/i);
  });

  test('ONB-03 onboarding completion persists to user_settings', async ({ page, uiSession }) => {
    const shell = page.locator('[data-onboarding-step]');
    await expect(shell).toBeVisible({ timeout: 20000 });
    await page.getByRole('button', { name: /let's get started/i }).click();
    await expect(shell).toHaveAttribute('data-onboarding-step', '2');

    const choices: Array<{ group: RegExp; option: RegExp }> = [
      { group: /what's your main goal/i, option: /pass my upcoming interview/i },
      { group: /when is your interview/i, option: /in 1–3 months/i },
      { group: /how many civics answers/i, option: /some of them/i },
      { group: /how comfortable is your spoken english/i, option: /i can hold a conversation/i },
    ];
    for (const choice of choices) {
      const group = page.getByRole('radiogroup', { name: choice.group });
      await expect(group).toBeVisible({ timeout: 10000 });
      await group.getByRole('radio', { name: choice.option }).click();
    }

    await page.getByRole('button', { name: /^continue$/i }).click();
    await expect(shell).toHaveAttribute('data-onboarding-step', '3', { timeout: 15000 });

    const modeGroup = page.getByRole('radiogroup', { name: /choose your learning mode/i });
    await expect(modeGroup).toBeVisible({ timeout: 10000 });
    await modeGroup.getByRole('radio', { name: /practice mode/i }).click();
    await page.getByRole('button', { name: /^continue$/i }).click();

    await expect(shell).toHaveCount(0, { timeout: 20000 });

    const db = getAdminClient();
    await expect.poll(async () => {
      const { data } = await db
        .from('user_settings')
        .select('onboarding_status, preferred_mode')
        .eq('user_id', uiSession.seeded.userId)
        .maybeSingle();
      return data?.onboarding_status ?? null;
    }, { timeout: 15000 }).toBe('completed');

    await page.reload();
    await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
    await expect(page.locator('[data-onboarding-step]')).toHaveCount(0);
  });
});
