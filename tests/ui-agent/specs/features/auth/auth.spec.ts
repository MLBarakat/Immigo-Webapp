import { test, expect, signInThroughUi } from '../../../fixtures/uiTest';
import { installEngineMocks } from '../../../fixtures/apiMocks';
import { dismissDailyBrief, openSubsection, sendTextAnswer, startPracticeMode } from '../../../fixtures/uiActions';
import { PERSONA_PASSWORD, getAdminClient, personaDefinition, seedPersona } from '../../../seed/seedPersona';

test.describe('feature: auth', () => {
  test.use({ persona: 'P00-anon' });

  test('AUTH-02 wrong password shows error, stays on form', async ({ page }) => {
    const seeded = await seedPersona('P03-struggling');
    const definition = personaDefinition('P03-struggling');
    const wrongPassword = 'NotTheRightPassword-99!';

    await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 30000 });
    await page.getByTestId('auth-email').fill(seeded.email || definition.email);
    await page.getByTestId('auth-password').fill(wrongPassword);
    await page.getByTestId('auth-submit').click();

    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible({ timeout: 30000 });
    await expect(alert).not.toHaveText(/^\s*$/);

    // Stays on the auth form; the workspace is not reachable.
    await expect(page.getByTestId('auth-email')).toBeVisible();
    await expect(page.getByTestId('auth-password')).toBeVisible();
    await expect(page.getByRole('button', { name: /open account settings/i })).toHaveCount(0);

    // The password is never echoed as readable text or in the error.
    await expect(page.getByTestId('auth-password')).toHaveAttribute('type', 'password');
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain(wrongPassword);
  });

  test('AUTH-03 sign-up shows full name and state fields with working required validation', async ({ page }) => {
    await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 30000 });
    await page.getByRole('button', { name: /^sign up$/i }).click();

    const fullName = page.getByTestId('auth-fullname');
    const state = page.getByTestId('auth-location-state');
    await expect(fullName).toBeVisible({ timeout: 10000 });
    await expect(state).toBeVisible();
    await expect(fullName).toHaveAttribute('required', '');
    await expect(state).toHaveAttribute('required', '');
    await expect.poll(async () => state.locator('option').count()).toBeGreaterThan(10);
    await expect(state.locator('option').filter({ hasText: /california/i })).toHaveCount(1);

    // Empty fields are blocked by native required validation.
    const fullNameValid = await fullName.evaluate((el: HTMLInputElement) => el.checkValidity());
    const stateValid = await state.evaluate((el: HTMLSelectElement) => el.checkValidity());
    expect(fullNameValid).toBe(false);
    expect(stateValid).toBe(false);
    await page.getByTestId('auth-submit').click();
    await expect(page.getByTestId('auth-email')).toBeVisible();
    await expect(page.getByTestId('auth-fullname')).toBeVisible();

    // With the other sign-up fields filled, a missing state still blocks submit.
    await fullName.fill('Sign Up Probe');
    await page.getByTestId('auth-email').fill('ui-signup-probe@immigo.test');
    await page.getByTestId('auth-password').fill('StrongPass123!');
    const beforeUrl = page.url();
    await page.getByTestId('auth-submit').click();
    await expect(page.getByTestId('auth-location-state')).toBeVisible();
    expect(page.url()).toBe(beforeUrl);
    expect(await state.evaluate((el: HTMLSelectElement) => el.checkValidity())).toBe(false);
    const db = getAdminClient();
    const { data: users } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
    expect(users.users.some((user) => user.email === 'ui-signup-probe@immigo.test')).toBe(false);
  });
});

test.describe('feature: auth account switch', () => {
  test.use({ persona: 'P03-struggling' });

  test('AUTH-05 switching accounts clears the previous account cards, counts and chat', async ({ page }) => {
    test.setTimeout(180000);
    await dismissDailyBrief(page);
    await startPracticeMode(page);
    const marker = 'P03 only private chat marker';
    await sendTextAnswer(page, marker);
    await expect(page.getByTestId('conversation-history-log')).toContainText(marker);

    await page.getByRole('button', { name: /^sign out$/i }).click();
    await expect(page.getByTestId('auth-email')).toBeVisible({ timeout: 30000 });

    const p04 = await seedPersona('P04-final-week');
    const p04Mocks = await installEngineMocks(page, { userId: p04.userId });
    expect(p04Mocks.expectedSetPlan).toBeTruthy();
    const definition = personaDefinition('P04-final-week');
    await signInThroughUi(page, definition.email, PERSONA_PASSWORD);

    // The previous account's chat marker is gone from the workspace.
    await expect(page.locator('body')).not.toContainText(marker);
    await expect(page.getByTestId('conversation-history-log')).toHaveCount(0);
    await expect(page.getByTestId('resume-interview-card')).toHaveCount(0);
    await expect(page.getByTestId('session-summary-card')).toHaveCount(0);
    const brief = page.getByTestId('daily-brief-card');
    if (await brief.isVisible().catch(() => false)) {
      await expect(brief).not.toContainText(marker);
      await brief.getByRole('button', { name: /not now/i }).first().click();
      await expect(brief).toHaveCount(0);
    }

    // The new account's archive has its own 5 reports, not the previous account's 1.
    const db = getAdminClient();
    const { data: reports } = await db
      .from('daily_progress_reports')
      .select('id')
      .eq('user_id', p04.userId);
    expect(reports?.length).toBe(5);
    await openSubsection(page, 'left.dailyReports');
    const archive = page.getByTestId('panel-subsection-left.dailyReports');
    await expect(archive.locator('ul > li')).toHaveCount(5, { timeout: 30000 });

    // The account menu shows the new profile, not the previous one.
    await page.getByRole('button', { name: /open account settings/i }).click();
    const settings = page.getByRole('dialog').filter({ hasText: /account settings/i }).first();
    await expect(settings).toBeVisible({ timeout: 10000 });
    await expect(settings.locator('#name')).toHaveValue('UI P04-final-week');
    await expect(settings.locator('#email')).toHaveValue(definition.email);
  });
});
