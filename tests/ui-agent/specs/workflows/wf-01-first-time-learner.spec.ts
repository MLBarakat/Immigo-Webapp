import { test, expect } from '../../fixtures/uiTest';
import { completeCurrentSet } from '../../fixtures/uiActions';
import { getAdminClient } from '../../seed/seedPersona';

test.describe('workflow: WF-01 first-time learner', () => {
  test.use({ persona: 'P01-new' });

  test('WF-01 sign up, onboarding, first practice set and summary', async ({ page, uiSession }) => {
    const setPlan = uiSession.mocks?.expectedSetPlan;
    expect(setPlan).toBeTruthy();
    const size = setPlan!.size;
    expect(size).toBeGreaterThan(0);

    // ONB-01: welcome modal appears for a new user once.
    const shell = page.locator('[data-onboarding-step]');
    await expect(shell).toBeVisible({ timeout: 20000 });
    await expect(shell).toHaveAttribute('data-onboarding-step', '1');

    // Step 1 -> step 2.
    await page.getByRole('button', { name: /let's get started/i }).click();
    await expect(shell).toHaveAttribute('data-onboarding-step', '2');

    // Step 2: profile questions (goal, timing, civics, english).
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

    // Step 2 -> step 3.
    await page.getByRole('button', { name: /^continue$/i }).click();
    await expect(shell).toHaveAttribute('data-onboarding-step', '3', { timeout: 15000 });

    // Step 3: Practice Mode + Continue.
    const modeGroup = page.getByRole('radiogroup', { name: /choose your learning mode/i });
    await expect(modeGroup).toBeVisible({ timeout: 10000 });
    await modeGroup.getByRole('radio', { name: /practice mode/i }).click();
    await page.getByRole('button', { name: /^continue$/i }).click();

    // ONB-03: shell gone, onboarding persisted to user_settings.
    await expect(shell).toHaveCount(0, { timeout: 20000 });
    const db = getAdminClient();
    await expect.poll(async () => {
      const { data } = await db
        .from('user_settings')
        .select('onboarding_status, preferred_mode')
        .eq('user_id', uiSession.seeded.userId)
        .maybeSingle();
      return data ? { status: data.onboarding_status, mode: data.preferred_mode } : null;
    }, { timeout: 15000 }).toEqual({ status: 'completed', mode: 'practice' });

    // RGT-01 / RGT-02: first recommendation and primary CTA are present.
    const panel = page.getByTestId('recommended-next-step');
    await expect(panel).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('recommendation-primary-cta')).toBeEnabled();
    await page.getByTestId('recommendation-primary-cta').click();
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });

    // PRC-01: complete the engine-sized practice set.
    await completeCurrentSet(page, size, 'First-time answer');
    await expect(page.getByTestId('conversation-history-log')).toContainText('That is the end of this set.');

    // CRD-10: session summary shows set plan, today progress, tomorrow, recommended; no come-back for P01.
    const summary = page.getByTestId('session-summary-card');
    await expect(summary).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('summary-set-plan')).toContainText(String(size));
    await expect(page.getByTestId('summary-today-progress')).toBeVisible();
    await expect(page.getByTestId('summary-tomorrow')).toBeVisible();
    await expect(page.getByTestId('summary-recommended')).toBeVisible();
    await expect(page.getByTestId('summary-come-back')).toHaveCount(0);

    // Reload: onboarding absent.
    await page.reload();
    await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 30000 });
    await expect(page.locator('[data-onboarding-step]')).toHaveCount(0);
  });
});
