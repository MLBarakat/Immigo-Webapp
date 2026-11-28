import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const ORIGIN = 'https://app.example.test';
const swPath = resolve(process.cwd(), 'public/sw.js');

interface MockRequest {
  readonly url: string;
  readonly method: string;
  readonly mode?: string;
}

interface MockResponse {
  readonly ok: boolean;
  readonly status: number;
  readonly clone: () => MockResponse;
}

interface FetchEventLike {
  readonly request: MockRequest;
  readonly respondWith: (promise: Promise<MockResponse>) => void;
  readonly waitUntil: (promise: Promise<unknown>) => void;
}

interface LifecycleEventLike {
  readonly waitUntil: (promise: Promise<unknown>) => void;
}

type Listener = (event: FetchEventLike | LifecycleEventLike) => void;

const okResponse = (): MockResponse => ({
  ok: true,
  status: 200,
  clone: () => okResponse(),
});

function loadServiceWorker(options: {
  readonly cacheNames?: readonly string[];
  readonly cachedKeys?: readonly string[];
} = {}) {
  const listeners = new Map<string, Listener>();
  const store = new Map<string, MockResponse>();
  for (const key of options.cachedKeys ?? []) {
    store.set(key, okResponse());
  }

  const keyOf = (key: string | MockRequest): string =>
    typeof key === 'string' ? key : key.url;

  const cache = {
    match: vi.fn(async (key: string | MockRequest) => store.get(keyOf(key))),
    put: vi.fn(async (key: string | MockRequest, response: MockResponse) => {
      store.set(keyOf(key), response);
    }),
    addAll: vi.fn(async (urls: readonly string[]) => {
      for (const url of urls) store.set(url, okResponse());
    }),
  };
  const caches = {
    open: vi.fn(async () => cache),
    keys: vi.fn(async () => [...(options.cacheNames ?? ['immigo-shell-v1'])]),
    delete: vi.fn(async () => true),
  };
  const fetchMock = vi.fn(async (_request: MockRequest) => okResponse());
  const skipWaiting = vi.fn(async () => undefined);
  const claim = vi.fn(async () => undefined);

  const sandbox = {
    self: {
      location: { origin: ORIGIN },
      addEventListener: (type: string, listener: Listener) => {
        listeners.set(type, listener);
      },
      skipWaiting,
      clients: { claim },
    },
    caches,
    fetch: fetchMock,
    URL,
    Promise,
    console,
  };

  runInNewContext(readFileSync(swPath, 'utf8'), sandbox, { filename: 'public/sw.js' });

  const dispatchFetch = (request: MockRequest): Promise<MockResponse> | undefined => {
    let result: Promise<MockResponse> | undefined;
    const event: FetchEventLike = {
      request,
      respondWith: (promise) => {
        result = promise;
      },
      waitUntil: () => undefined,
    };
    listeners.get('fetch')?.(event);
    return result;
  };

  const dispatchLifecycle = (type: 'install' | 'activate'): Promise<unknown> | undefined => {
    let result: Promise<unknown> | undefined;
    const event: LifecycleEventLike = {
      waitUntil: (promise) => {
        result = promise;
      },
    };
    listeners.get(type)?.(event);
    return result;
  };

  return { listeners, cache, caches, fetchMock, skipWaiting, claim, dispatchFetch, dispatchLifecycle };
}

describe('app-shell service worker', () => {
  it('precaches the shell and activates immediately', async () => {
    const sw = loadServiceWorker();

    const installing = sw.dispatchLifecycle('install');
    expect(installing).toBeDefined();
    await installing;
    expect(sw.cache.addAll).toHaveBeenCalledWith([
      '/',
      '/index.html',
      '/manifest.webmanifest',
      '/icons/apple-touch-icon.png',
    ]);
    expect(sw.skipWaiting).toHaveBeenCalled();

    await sw.dispatchLifecycle('activate');
    expect(sw.claim).toHaveBeenCalled();
  });

  it('removes only stale shell caches on activate', async () => {
    const sw = loadServiceWorker({
      cacheNames: ['immigo-shell-v0', 'unrelated-cache', 'immigo-shell-v1'],
    });

    await sw.dispatchLifecycle('activate');

    expect(sw.caches.delete).toHaveBeenCalledWith('immigo-shell-v0');
    expect(sw.caches.delete).not.toHaveBeenCalledWith('unrelated-cache');
    expect(sw.caches.delete).not.toHaveBeenCalledWith('immigo-shell-v1');
  });

  it('serves navigations network-first and caches the response', async () => {
    const sw = loadServiceWorker();
    const request: MockRequest = { url: `${ORIGIN}/interview`, method: 'GET', mode: 'navigate' };

    const response = await sw.dispatchFetch(request);

    expect(response?.ok).toBe(true);
    expect(sw.fetchMock).toHaveBeenCalledTimes(1);
    expect(sw.cache.put).toHaveBeenCalledWith(request, expect.anything());
  });

  it('falls back to the cached navigation or shell when offline', async () => {
    const exact = loadServiceWorker({ cachedKeys: [`${ORIGIN}/interview`] });
    exact.fetchMock.mockImplementationOnce(async () => {
      throw new Error('offline');
    });
    const exactResponse = await exact.dispatchFetch({
      url: `${ORIGIN}/interview`,
      method: 'GET',
      mode: 'navigate',
    });
    expect(exactResponse?.ok).toBe(true);

    const shell = loadServiceWorker({ cachedKeys: ['/index.html'] });
    shell.fetchMock.mockImplementationOnce(async () => {
      throw new Error('offline');
    });
    const shellResponse = await shell.dispatchFetch({
      url: `${ORIGIN}/deep/link`,
      method: 'GET',
      mode: 'navigate',
    });
    expect(shellResponse?.ok).toBe(true);
  });

  it('uses cache-first for hashed static assets', async () => {
    const sw = loadServiceWorker();
    const request: MockRequest = { url: `${ORIGIN}/assets/js/app-abc123.js`, method: 'GET' };

    const first = await sw.dispatchFetch(request);
    const second = await sw.dispatchFetch(request);

    expect(first?.ok).toBe(true);
    expect(second?.ok).toBe(true);
    expect(sw.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('leaves cross-origin and non-GET traffic to the browser', () => {
    const crossOrigin = loadServiceWorker();
    expect(crossOrigin.dispatchFetch({
      url: 'https://project.supabase.co/auth/v1/token',
      method: 'GET',
      mode: 'cors',
    })).toBeUndefined();
    expect(crossOrigin.fetchMock).not.toHaveBeenCalled();

    const post = loadServiceWorker();
    expect(post.dispatchFetch({ url: `${ORIGIN}/api/transcript`, method: 'POST' })).toBeUndefined();
    expect(post.fetchMock).not.toHaveBeenCalled();
  });

  it('never caches auth, API, audio, model, or WASM assets', () => {
    const paths = [
      '/api/transcript',
      '/auth/v1/token',
      '/audio/clip.mp3',
      '/silero_vad_v5.onnx',
      '/ort.wasm.min.mjs',
      '/assets/wasm/ort-abc.wasm',
    ];

    for (const path of paths) {
      const sw = loadServiceWorker();
      expect(sw.dispatchFetch({ url: `${ORIGIN}${path}`, method: 'GET' })).toBeUndefined();
      expect(sw.fetchMock).not.toHaveBeenCalled();
      expect(sw.cache.put).not.toHaveBeenCalled();
    }
  });
});
