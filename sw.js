/**
 * sw.js — Service worker for Mental Math
 *
 * Strategy: cache-first for all app shell assets, falling back to network.
 * On install the entire shell is pre-cached so the app works fully offline
 * after the first visit.
 *
 * To force clients to pick up new assets, bump CACHE_VERSION.
 */

const CACHE_VERSION = 'v1';
const CACHE_NAME    = `mental-math-${CACHE_VERSION}`;

/** All static assets that make up the app shell. */
const SHELL_ASSETS = [
  './index.html',
  './app.js',
  './style.css',
  './problems.js',
  './progress.js',
  './tts.js',
  './stt.js',
  './explanations.js',
];

// ── Install: pre-cache every shell asset ─────────────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())   // activate immediately, don't wait for old SW to die
  );
});

// ── Activate: delete outdated caches ─────────────────────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())  // take control of all open tabs immediately
  );
});

// ── Fetch: cache-first, network fallback ─────────────────────────────────────
self.addEventListener('fetch', event => {
  // Only intercept same-origin GET requests (skip cross-origin TTS/STT network calls)
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;

      // Not in cache yet — fetch from network and cache for next time
      return fetch(event.request).then(response => {
        // Only cache valid responses
        if (!response || response.status !== 200 || response.type === 'error') {
          return response;
        }
        const clone = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        return response;
      });
    })
  );
});
