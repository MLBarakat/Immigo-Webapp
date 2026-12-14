// SKELETON. Not compiled or run against iteration 42. Adapt imports to the repo.
import { test as base, expect, type Page } from '@playwright/test';
// import { seedPersona, resetPersona, type PersonaId } from '../seed/seedPersona';
// import { installApiMocks } from './apiMocks';   // routes /recommendations, /transcript, /complete-session via the REAL pure engine
// import { assertLayout } from './layoutAssertions';

export const FROZEN_NOW = new Date('2026-12-14T15:00:00-05:00');

type Opts = { persona: string; locale: string; theme: 'light' | 'dark' };
export const test = base.extend<Opts & { workspace: Page }>({
  persona: ['P03-struggling', { option: true }],
  locale: ['en-US', { option: true }],
  theme: ['light', { option: true }],
  workspace: async ({ page, persona, locale, theme }, use) => {
    // 1. await resetPersona(persona, { locale, theme, now: FROZEN_NOW });   // service role, LOCAL only
    // 2. await page.clock.install({ time: FROZEN_NOW });
    // 3. await installApiMocks(page, { persona, now: FROZEN_NOW });
    // 4. sign in through the UI as ui-<persona>@immigo.test (cache storageState per persona)
    await use(page);
  },
});
export { expect };
