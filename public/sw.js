/* ImmiGO app-shell service worker. No build step; served from the site root. */
'use strict';

const CACHE_NAME = 'immigo-shell-v1';
const SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/apple-touch-icon.png',
];

// Never intercept these. They are either user data, model weights, or large
// runtime files that must stay fresh and must not consume the app-shell quota.
const EXCLUDED_EXTENSIONS = ['.wasm', '.onnx', '.mjs', '.mp3', '.wav', '.ogg', '.webm', '.mp4'];
const EXCLUDED_PATHS = ['/api/', '/auth/', '/realtime/', '/audio/'];

function isCacheableAsset(url) {
  if (url.origin !== self.location.origin) return false;
  const path = url.pathname.toLowerCase();
  if (EXCLUDED_EXTENSIONS.some((extension) => path.endsWith(extension))) return false;
  if (EXCLUDED_PATHS.some((fragment) => path.includes(fragment))) return false;
  return (
    path.startsWith('/assets/') ||
    path.startsWith('/icons/') ||
    path.startsWith('/fonts/') ||
    path === '/manifest.webmanifest'
  );
}

async function networkFirstNavigation(request) {
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cache = await caches.open(CACHE_NAME);
    const cached =
      (await cache.match(request)) ||
      (await cache.match('/index.html')) ||
      (await cache.match('/'));
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirstAsset(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.ok) {
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith('immigo-shell-') && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (isCacheableAsset(url)) {
    event.respondWith(cacheFirstAsset(request));
  }
});
