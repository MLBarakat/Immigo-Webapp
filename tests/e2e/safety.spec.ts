import { test, expect, type FullConfig } from '@playwright/test';
import { execFile } from 'node:child_process';
import http from 'node:http';
import { promisify } from 'node:util';
import globalSetup from './global-setup';

const execFileAsync = promisify(execFile);

test.describe('Safety guards', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('SAFE-01 run refuses a non-local Supabase URL before any hosted request', async () => {
    test.setTimeout(240000);
    // 1. Config-level guard: playwright.config.ts must abort immediately when
    //    VITE_SUPABASE_URL points to a non-local host.
    let configErr: { code?: number; stdout?: string; stderr?: string } | null = null;
    try {
      await execFileAsync(
        process.execPath,
        ['node_modules/@playwright/test/cli.js', 'test', '--list', 'tests/e2e/auth.spec.ts'],
        {
          cwd: process.cwd(),
          env: {
            ...process.env,
            VITE_SUPABASE_URL: 'https://hosted-guard-test.supabase.co',
            SUPABASE_URL: 'https://hosted-guard-test.supabase.co',
            E2E_ALLOW_REMOTE: 'false',
          },
          timeout: 30000,
        },
      );
    } catch (err) {
      configErr = err as { code?: number; stdout?: string; stderr?: string };
    }
    expect(configErr).not.toBeNull();
    const output = `${configErr?.stdout ?? ''}\n${configErr?.stderr ?? ''}`;
    expect(output).toContain('Refusing to run E2E against non-local Supabase');

    // 2. Runtime global-setup guard: if a dev server booted with a non-local
    //    VITE_SUPABASE_URL, globalSetup must abort before any auth submission.
    const authRequests: string[] = [];
    const server = http.createServer((req, res) => {
      if (req.url && req.url !== '/') {
        authRequests.push(req.url);
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html>
<html>
  <body>
    <input data-testid="auth-email" />
    <input data-testid="auth-password" />
    <button data-testid="auth-submit">Login</button>
    <script>
      console.log('VITE_SUPABASE_URL: https://hosted-guard-test.supabase.co');
    </script>
  </body>
</html>`);
    });

    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    if (!address || typeof address === 'string') {
      server.close();
      throw new Error('Failed to bind local test server');
    }
    const baseURL = `http://127.0.0.1:${address.port}`;

    try {
      const fakeConfig = {
        projects: [{ use: { baseURL } }],
      } as unknown as FullConfig;

      await expect(globalSetup(fakeConfig)).rejects.toThrow(
        /E2E refused: the app is using a non-local Supabase project \(https:\/\/hosted-guard-test\.supabase\.co\)/,
      );
      expect(authRequests).toEqual([]);
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
