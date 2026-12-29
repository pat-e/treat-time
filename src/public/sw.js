/* Treat Time service worker: keeps the app shell available offline. API calls always go to the
 * network; the app itself buffers savegames while the server is unreachable. */
const CACHE = 'treat-time-__BUILD_ID__';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })));
      // Asset names are fingerprinted, so they are read from the page that uses them.
      const page = await (await cache.match('/')).text();
      await cache.addAll([...new Set(page.match(/\/assets\/[^"']+/g) ?? [])]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('treat-time-') && key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  // The admin panel is not part of the app: it needs the network and maybe a password.
  if (/^\/(api|admin|admin\.html|healthz)(\/|$)/.test(url.pathname)) return;

  if (request.mode === 'navigate') event.respondWith(page(request));
  else event.respondWith(asset(request, url.pathname.startsWith('/assets/')));
});

/** Pages come from the network so that updates show up at once, with the cached shell as backup. */
async function page(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put('/', response.clone());
      return response;
    }
    // A proxy error page (502 while the container restarts) is worse than the cached app.
    return (await cache.match('/')) ?? response;
  } catch (error) {
    const cached = await cache.match('/');
    if (cached) return cached;
    throw error;
  }
}

/** Fingerprinted assets never change; everything else is refreshed whenever possible. */
async function asset(request, immutable) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached && immutable) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    if (cached) return cached;
    throw error;
  }
}
