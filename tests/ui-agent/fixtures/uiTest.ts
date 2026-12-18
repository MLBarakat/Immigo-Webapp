// SKELETON. Not compiled or run against iteration 42. Adapt imports to the repo.
// Phase 1 replaces this fixture with the persona seeder, clock and engine mocks.
// The locale/theme options are named uiLocale/uiTheme: `locale` is a Playwright
// built-in option and cannot be re-declared as a custom fixture option.
import { test as base, expect, type Page } from '@playwright/test';

export const FROZEN_NOW = new Date('2026-12-14T15:00:00-05:00');

type Opts = { persona: string; uiLocale: string; uiTheme: 'light' | 'dark' };
export const test = base.extend<Opts & { workspace: Page }>({
  persona: ['P03-struggling', { option: true }],
  uiLocale: ['en-US', { option: true }],
  uiTheme: ['light', { option: true }],
  workspace: async ({ page }, use) => {
    // 1. await resetPersona(persona, { locale, theme, now: FROZEN_NOW });   // service role, LOCAL only
    // 2. await page.clock.install({ time: FROZEN_NOW });
    // 3. await installApiMocks(page, { persona, now: FROZEN_NOW });
    // 4. sign in through the UI as ui-<persona>@immigo.test (cache storageState per persona)
    await use(page);
  },
});
export { expect };
