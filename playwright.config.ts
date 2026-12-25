import path from 'path';
import { defineConfig, devices } from '@playwright/test';
import { config as dotenvConfig } from 'dotenv';

// Load the E2E environment before Vite starts, so the dev server receives the
// local Supabase URL and key. .env.e2e wins over .env, matching the test config.
dotenvConfig({ path: path.resolve(process.cwd(), '.env.e2e') });
dotenvConfig({ path: path.resolve(process.cwd(), '.env') });

const baseURL = process.env.E2E_BASE_URL || 'http://localhost:3000';
const useExternalServer = Boolean(process.env.E2E_BASE_URL);
const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
const allowRemote = process.env.E2E_ALLOW_REMOTE === 'true';

function jwtProjectRef(token: string | undefined): string | undefined {
  const parts = token?.split('.') ?? [];
  if (parts.length !== 3) return undefined;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return typeof claims.ref === 'string' ? claims.ref : undefined;
  } catch {
    return undefined;
  }
}

let supabaseIsLocal = false;
try {
  supabaseIsLocal = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(
    new URL(supabaseUrl).hostname,
  );
} catch {
  supabaseIsLocal = false;
}

if (supabaseUrl && !supabaseIsLocal && !allowRemote) {
  throw new Error(
    `Refusing to run E2E against non-local Supabase: ${supabaseUrl}. ` +
      'Set VITE_SUPABASE_URL in .env.e2e to http://127.0.0.1:55321, or set ' +
      'E2E_ALLOW_REMOTE=true only for a deliberate remote run.',
  );
}

const projectRef = jwtProjectRef(
  process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY,
);
if (supabaseIsLocal && projectRef) {
  throw new Error(
    'E2E has a local Supabase URL but a hosted anon key ' +
      `(project ref: ${projectRef}). Copy the local ANON_KEY from ` +
      '`npx supabase status -o env` into .env.e2e.',
  );
}

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['html'], ['line'], ['junit', { outputFile: 'test-results/junit.xml' }]],
  timeout: 120000,
  expect: { timeout: 20000 },
  globalSetup: './tests/e2e/global-setup.ts',
  globalTeardown: './tests/e2e/global-teardown.ts',
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'on-first-retry',
    storageState: 'test-results/e2e-auth-state.json',
    permissions: ['microphone'],
    actionTimeout: 15000,
    navigationTimeout: 30000,
    launchOptions: {
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
        '--use-fake-device-for-media-stream=default',
      ],
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // UI-agent specs sign in their own seeded persona. They must not inherit
      // the legacy E2E auth-state file; project `use` merging ignores
      // `undefined`, so an explicit empty storage state is required.
      name: 'ui-desktop',
      testDir: './tests/ui-agent/specs',
      testIgnore: [
        '**/smoke/mobile.spec.ts',
        '**/features/mobile/**',
        '**/workflows/wf-11-mobile-learner.spec.ts',
        '**/visual/**',
      ],
      use: {
        ...devices['Desktop Chrome'],
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      name: 'ui-mobile',
      testDir: './tests/ui-agent/specs',
      testMatch: [
        '**/smoke/mobile.spec.ts',
        '**/features/mobile/**',
        '**/workflows/wf-11-mobile-learner.spec.ts',
      ],
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      // Nightly cross-browser pass (plan Phase 6): the whole desktop UI suite on
      // WebKit. Not part of the per-PR gate. Visual baselines stay Chromium-only.
      name: 'ui-webkit',
      testDir: './tests/ui-agent/specs',
      // Scenarios that rely on Chromium-only test setup (fake media devices and
      // flags, the clipboard-write permission, a Chrome user-agent string). They
      // keep running on ui-desktop and ui-mobile; see UIF-0015.
      grepInvert: /CTR-03|CTR-04|CTR-08|CTR-17|MOD-04|MOD-06/,
      testIgnore: [
        '**/smoke/mobile.spec.ts',
        '**/features/mobile/**',
        '**/workflows/wf-11-mobile-learner.spec.ts',
        '**/visual/**',
      ],
      use: {
        ...devices['Desktop Safari'],
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      // Screenshot baselines (VIS-01). Pixels depend on the browser build and
      // its fonts, so baselines are rendered by the pinned Playwright Docker
      // image and compared in it: set PW_VISUAL_WS to the container's
      // `playwright run-server` endpoint (see tests/ui-agent/README.md). The
      // snapshot path has no platform suffix because only that one renderer
      // is allowed to write baselines.
      name: 'ui-visual',
      testDir: './tests/ui-agent/specs/visual',
      snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}-{projectName}{ext}',
      expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, timeout: 20000 } },
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        storageState: { cookies: [], origins: [] },
        ...(process.env.PW_VISUAL_WS
          ? { connectOptions: { wsEndpoint: process.env.PW_VISUAL_WS, exposeNetwork: '<loopback>' } }
          : {}),
      },
    },
  ],
  webServer: useExternalServer ? undefined : {
    // `--mode e2e` makes Vite load `.env.e2e`, which holds the local Supabase
    // URL. A plain `npm run dev` loads `.env` (a hosted project), and the local
    // guard above cannot see that because it reads `process.env`.
    command: 'npm run dev -- --mode e2e',
    url: baseURL,
    // Never reuse a server: an older one may point at a hosted project.
    reuseExistingServer: false,
    timeout: 180000,
    env: {
      ...process.env,
      VITE_E2E: process.env.VITE_E2E ?? 'true',
    },
  },
});
