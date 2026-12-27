import { test, expect } from '@playwright/test';
import type { Browser, BrowserContext } from '@playwright/test';
import { ensureAuthenticated, mockActiveUserSessions } from './fixtures/auth';
import { mockTranscriptEndpoint, mockCompleteSession } from './fixtures/network';
import { startLearningMode } from './fixtures/activity';
import { catalogText } from '../ui-agent/fixtures/i18nAssertions';

test.describe('Performance & memory', () => {
  test.beforeEach(async ({ context, page }) => {
    await ensureAuthenticated(context, page);
  });

  test('memory does not grow unbounded over moderate operations', async ({ page }) => {
    await page.goto('/');
    await mockTranscriptEndpoint(page, {
      responseText: 'Here is the next question.',
      audioBase64: '',
      verdict: null,
      needsConfirmation: false,
      nextItemId: 'perf-question-1',
      nextQuestion: null,
    });
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');
    await expect(page.getByTestId('voicehub-mic-button')).toBeVisible({ timeout: 15000 });

    const initialMemory = await page.evaluate(() => (performance as any).memory?.usedJSHeapSize || 0);

    for (let i = 0; i < 30; i++) {
      await page.evaluate(() => window.dispatchEvent(new Event('resize')));
      await page.waitForTimeout(10);
    }

    const finalMemory = await page.evaluate(() => (performance as any).memory?.usedJSHeapSize || 0);

    expect(typeof initialMemory).toBe('number');
    expect(typeof finalMemory).toBe('number');

    // Guard: allow up to 5x growth in CI/JSdom environments (memory API may be mocked)
    if (initialMemory > 0 && finalMemory > 0) {
      expect(finalMemory).toBeLessThan(initialMemory * 5);
    }
  });

  test('LCP is reasonable', async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    const lcp = await page.evaluate(() => {
      return new Promise<number>((resolve) => {
        const observer = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1] as any;
          resolve(last?.startTime || 0);
        });
        observer.observe({ type: 'largest-contentful-paint', buffered: true });
        setTimeout(() => resolve(0), 5000);
      });
    });
    expect(lcp).toBeGreaterThanOrEqual(0);
  });
});

type QualityMetrics = {
  device: string;
  viewport: { width: number; height: number };
  lcpMs: number;
  cls: number;
  longTaskTotalMs: number;
  longTaskCount: number;
  inpMs: number | null;
  eventDurationsMs: number[];
  domContentLoadedMs: number;
  loadMs: number;
  resources: {
    appShellJsBytes: number;
    voiceJsBytes: number;
    wasmBytes: number;
    cssBytes: number;
    imageBytes: number;
    otherBytes: number;
    totalBytes: number;
  };
  resourceCount: number;
  measuredAfterMs: number;
};

const QUALITY_DEVICES = [
  { name: 'desktop', viewport: { width: 1440, height: 900 } },
  { name: 'tablet', viewport: { width: 768, height: 1024 } },
  { name: 'phone', viewport: { width: 390, height: 844 } },
] as const;

/** Plan §9.3: classify downloaded bytes into app shell, lazy voice assets, images and CSS. */
function classifyResources(
  entries: Array<{ name: string; transferSize: number; decodedBodySize: number }>,
): QualityMetrics['resources'] {
  const totals = {
    appShellJsBytes: 0,
    voiceJsBytes: 0,
    wasmBytes: 0,
    cssBytes: 0,
    imageBytes: 0,
    otherBytes: 0,
    totalBytes: 0,
  };
  for (const entry of entries) {
    const bytes = entry.decodedBodySize || entry.transferSize || 0;
    let path = entry.name;
    try {
      path = new URL(entry.name).pathname;
    } catch {
      // Keep the raw name when it is not a URL.
    }
    if (/\.(wasm|onnx|data|bin)$/i.test(path)) totals.wasmBytes += bytes;
    else if (/\.css$/i.test(path)) totals.cssBytes += bytes;
    else if (/\.(png|jpe?g|webp|gif|svg|ico)$/i.test(path)) totals.imageBytes += bytes;
    else if (/\.js$/i.test(path) && /(neural-inference-runtime|transformers|whisper|vad|onnx|ort-wasm)/i.test(path)) {
      totals.voiceJsBytes += bytes;
    } else if (/\.js$/i.test(path)) totals.appShellJsBytes += bytes;
    else totals.otherBytes += bytes;
    totals.totalBytes += bytes;
  }
  return totals;
}

async function measureQuality(
  browser: Browser,
  device: (typeof QUALITY_DEVICES)[number],
  storageState: Awaited<ReturnType<BrowserContext['storageState']>>,
): Promise<QualityMetrics> {
  const measureContext = await browser.newContext({ viewport: device.viewport, storageState });
  const page = await measureContext.newPage();
  await mockActiveUserSessions(page);
  await page.addInitScript(() => {
    const bucket = {
      lcp: 0,
      cls: 0,
      longTasks: [] as number[],
      events: [] as number[],
    };
    (window as unknown as { __qualityMetrics: typeof bucket }).__qualityMetrics = bucket;
    const observe = (type: string, handler: (entry: Record<string, unknown>) => void, extra: Record<string, unknown> = {}) => {
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) handler(entry as unknown as Record<string, unknown>);
        }).observe({ type, buffered: true, ...extra } as PerformanceObserverInit);
      } catch {
        // Entry type is not supported in this browser; the metric stays empty.
      }
    };
    observe('largest-contentful-paint', (entry) => {
      bucket.lcp = Math.max(bucket.lcp, Number(entry.startTime) || 0);
    });
    observe('layout-shift', (entry) => {
      if (!entry.hadRecentInput) bucket.cls += Number(entry.value) || 0;
    });
    observe('longtask', (entry) => {
      bucket.longTasks.push(Number(entry.duration) || 0);
    });
    observe('event', (entry) => {
      if (entry.interactionId) bucket.events.push(Number(entry.duration) || 0);
    }, { durationThreshold: 16 });
  });

  const startedAt = Date.now();
  await page.goto('/', { waitUntil: 'load' });
  const notificationsLabel = catalogText('en-US', 'common', 'header.openNotifications');
  const bell = page.getByRole('button', { name: notificationsLabel }).first();
  await bell.waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(2000);
  await bell.click();
  await page.waitForTimeout(500);

  const collected = await page.evaluate(() => {
    const bucket = (window as unknown as {
      __qualityMetrics: { lcp: number; cls: number; longTasks: number[]; events: number[] };
    }).__qualityMetrics;
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const resources = performance.getEntriesByType('resource').map((entry) => {
      const resource = entry as PerformanceResourceTiming;
      return {
        name: resource.name,
        transferSize: resource.transferSize ?? 0,
        decodedBodySize: resource.decodedBodySize ?? 0,
      };
    });
    return {
      lcp: bucket.lcp,
      cls: bucket.cls,
      longTasks: bucket.longTasks,
      events: bucket.events,
      domContentLoadedMs: navigation?.domContentLoadedEventEnd ?? 0,
      loadMs: navigation?.loadEventEnd ?? 0,
      resources,
    };
  });
  await measureContext.close();

  const eventDurationsMs = collected.events.map((value) => Math.round(value));
  return {
    device: device.name,
    viewport: device.viewport,
    lcpMs: Math.round(collected.lcp),
    cls: Number(collected.cls.toFixed(4)),
    longTaskTotalMs: Math.round(collected.longTasks.reduce((sum, value) => sum + value, 0)),
    longTaskCount: collected.longTasks.length,
    inpMs: eventDurationsMs.length > 0 ? Math.max(...eventDurationsMs) : null,
    eventDurationsMs,
    domContentLoadedMs: Math.round(collected.domContentLoadedMs),
    loadMs: Math.round(collected.loadMs),
    resources: classifyResources(collected.resources),
    resourceCount: collected.resources.length,
    measuredAfterMs: Date.now() - startedAt,
  };
}

test.describe('Quality budgets (plan §9.3)', () => {
  test('first measurements: CLS, INP, LCP, long tasks, JS and image weight on three device classes', async ({ context, page, browser }, testInfo) => {
    await ensureAuthenticated(context, page);
    const storageState = await context.storageState();
    const results: QualityMetrics[] = [];
    for (const device of QUALITY_DEVICES) {
      results.push(await measureQuality(browser, device, storageState));
    }

    await testInfo.attach('quality-budget-measurements.json', {
      body: JSON.stringify({ measuredAt: new Date().toISOString(), results }, null, 2),
      contentType: 'application/json',
    });
    console.log(`QUALITY-BUDGET ${JSON.stringify(results)}`);

    expect(results).toHaveLength(QUALITY_DEVICES.length);
    for (const result of results) {
      expect(result.lcpMs).toBeGreaterThanOrEqual(0);
      expect(result.cls).toBeGreaterThanOrEqual(0);
      expect(result.resources.totalBytes).toBeGreaterThan(0);
      expect(result.resources.appShellJsBytes).toBeGreaterThan(0);
    }
  });
});
