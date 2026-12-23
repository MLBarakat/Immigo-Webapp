// Phase 1 uiTest fixture.
// Seeds one persona into local Supabase, installs the frozen clock, signs the
// persona in through the real auth UI, and serves /recommendations and
// /transcript from the real engine over that persona's rows.
import { test as base, expect, type Page } from '@playwright/test';
import {
  FROZEN_NOW,
  PERSONA_PASSWORD,
  personaDefinition,
  seedPersona,
  type SeedContext,
  type SeededPersona,
} from '../seed/seedPersona';
import { installEngineMocks, type EngineMockController } from './apiMocks';

export { FROZEN_NOW };

export interface UiTestFixtures {
  persona: string;
  uiLocale: string;
  uiTheme: string;
}

export interface UiSession {
  seeded: SeededPersona;
  mocks: EngineMockController | null;
}

/** Keeps the single-active-device check local to this browser context. */
export async function mockActiveUserSessions(page: Page): Promise<void> {
  let deviceId: string | null = null;
  await page.route('**/rest/v1/active_user_sessions*', async (route) => {
    const method = route.request().method();
    if (method !== 'GET' && method !== 'HEAD') {
      try {
        const body = route.request().postDataJSON() as { device_id?: unknown } | null;
        if (body && typeof body.device_id === 'string') deviceId = body.device_id;
      } catch {
        // A malformed body is not this mock's concern.
      }
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(deviceId ? [{ device_id: deviceId }] : []),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(deviceId ? [{ device_id: deviceId }] : []),
    });
  });
}

function randomEmail(): string {
  return `ui-extra-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}@immigo.test`;
}

/** Fill the real auth form and wait for the workspace shell. */
export async function signInThroughUi(page: Page, email: string, password: string): Promise<void> {
  await page.getByTestId('auth-email').waitFor({ state: 'visible', timeout: 30000 });
  await page.getByTestId('auth-email').fill(email);
  await page.getByTestId('auth-password').fill(password);
  await page.getByTestId('auth-submit').click();
  await page.getByTestId('auth-email').waitFor({ state: 'hidden', timeout: 45000 });
  await expect(
    page.getByRole('button', { name: /open account settings/i })
      .or(page.getByRole('navigation', { name: /workspace navigation/i }))
      // Locale-neutral: non-English personas have no English control names.
      .or(page.locator('header'))
      .or(page.locator('[data-onboarding-step]'))
      .first(),
  ).toBeVisible({ timeout: 30000 });
}

/**
 * Extra page for a workflow that creates a brand-new account in-test
 * (for example AUTH-05 account switch). Returns the created credentials.
 */
export async function createAndSignInFreshAccount(page: Page): Promise<{ email: string; password: string }> {
  const email = randomEmail();
  const password = PERSONA_PASSWORD;
  await page.goto('/');
  await page.getByRole('button', { name: /create account|sign up/i }).first().click().catch(() => {});
  // The auth page toggles to sign-up and shows the full name field.
  const fullName = page.getByTestId('auth-fullname');
  if (await fullName.isVisible().catch(() => false)) {
    await fullName.fill('Second Learner');
  }
  await page.getByTestId('auth-email').fill(email);
  await page.getByTestId('auth-password').fill(password);
  await page.getByTestId('auth-submit').click();
  return { email, password };
}

export const test = base.extend<UiTestFixtures & { uiSession: UiSession }>({
  persona: ['P03-struggling', { option: true }],
  uiLocale: ['', { option: true }],
  uiTheme: ['', { option: true }],

  uiSession: [async ({ page, persona, uiLocale, uiTheme }, use) => {
    await page.clock.setFixedTime(FROZEN_NOW);
    await mockActiveUserSessions(page);

    const definition = personaDefinition(persona);
    const seeded = await seedPersona(persona, {
      ...(uiLocale ? { locale: uiLocale } : {}),
      ...(uiTheme ? { theme: uiTheme } : {}),
    } satisfies SeedContext);

    if (persona === 'P00-anon') {
      await page.goto('/');
      await page.getByTestId('auth-email').waitFor({ state: 'visible', timeout: 30000 });
      await use({ seeded, mocks: null });
      return;
    }

    const mocks = await installEngineMocks(page, { userId: seeded.userId });
    await page.goto('/');
    await signInThroughUi(page, definition.email, PERSONA_PASSWORD);
    await use({ seeded, mocks });
  }, { auto: true }],
});

export { expect };
