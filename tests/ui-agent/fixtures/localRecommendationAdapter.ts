import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import type { Page, Route } from '@playwright/test';

/**
 * Client side of the local Node adapter for the recommendation Lambda (plan
 * Phase 6, full-stack tier). `startRecommendationAdapter` launches
 * `tests/ui-agent/seed/recommendationAdapterServer.ts`, which serves the REAL
 * production handler over HTTP against the local Supabase.
 * `useRealRecommendationHandler` then forwards the browser's
 * `POST /recommendations` to it instead of the engine-driven mock.
 *
 * Only this Lambda is run locally: it imports Supabase only. The transcript
 * and aggregateSession Lambdas use AWS clients (Bedrock, Polly) and stay mocked.
 */

export interface AdapterCall {
  action: string;
  status: number;
  body: string;
}

export interface RecommendationAdapter {
  url: string;
  calls: AdapterCall[];
  stop: () => Promise<void>;
}

export async function startRecommendationAdapter(): Promise<RecommendationAdapter> {
  const cli = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
  const script = path.resolve(process.cwd(), 'tests/ui-agent/seed/recommendationAdapterServer.ts');
  const child: ChildProcess = spawn(process.execPath, [cli, script], { stdio: ['ignore', 'pipe', 'pipe'] });

  const port = await new Promise<number>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Recommendation adapter did not start in 60 s')), 60000);
    let output = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      output += chunk.toString();
      const line = output.split(/\r?\n/).find((entry) => entry.startsWith('__RECO_ADAPTER__'));
      if (line) {
        clearTimeout(timer);
        resolve((JSON.parse(line.slice('__RECO_ADAPTER__'.length)) as { port: number }).port);
      }
    });
    child.stderr?.on('data', (chunk: Buffer) => { output += chunk.toString(); });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Recommendation adapter exited with code ${code}: ${output.slice(0, 500)}`));
    });
  });

  return {
    url: `http://127.0.0.1:${port}/recommendations`,
    calls: [],
    stop: async () => {
      child.removeAllListeners('exit');
      child.kill();
    },
  };
}

/**
 * Routes recommendation calls from `page` to the adapter. Register it after the
 * fixture has installed its mocks: the latest route wins.
 */
export async function useRealRecommendationHandler(page: Page, adapter: RecommendationAdapter): Promise<void> {
  await page.route('**/recommendations', async (route: Route) => {
    const request = route.request();
    const body = request.postData() ?? '';
    let action = '';
    try {
      action = String((JSON.parse(body) as { action?: unknown }).action ?? '');
    } catch {
      action = '';
    }
    const response = await route.fetch({ url: adapter.url, method: request.method(), postData: body });
    const payload = await response.body();
    adapter.calls.push({ action, status: response.status(), body: payload.toString('utf8') });
    await route.fulfill({
      status: response.status(),
      headers: { ...response.headers(), 'access-control-allow-origin': '*' },
      body: payload,
    });
  });
}
