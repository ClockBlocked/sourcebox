/* Sourcebox service worker. The build replaces the two placeholders below. */
const VERSION = __PRECACHE_VERSION__;
const PRECACHE_PATHS = __PRECACHE_URLS__;
const CACHE_PREFIX = 'sourcebox-precache-';
const CACHE_NAME = `${CACHE_PREFIX}${VERSION}`;
const SCOPE_ROOT = new URL('./', self.registration.scope).href;

function toScopedUrl(pathname) {
  return new URL(pathname, SCOPE_ROOT).href;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.all(
        PRECACHE_PATHS.map(async (pathname) => {
          const url = toScopedUrl(pathname);
          try {
            const response = await fetch(new Request(url, { cache: 'reload' }));
            if (response && response.ok) {
              await cache.put(url, response);
            }
          } catch (error) {
            // A failed optional asset must not stop the service worker install.
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;

  // Hash routing means every page load asks for index.html.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const shell =
          (await cache.match(toScopedUrl('./index.html'), { ignoreVary: true })) ||
          (await cache.match(toScopedUrl('./'), { ignoreVary: true }));
        if (shell) return shell;
        try {
          return await fetch(request);
        } catch (error) {
          return new Response(
            '<!doctype html><title>Sourcebox</title><body style="background:#22272e;color:#adbac7;font-family:system-ui;padding:2rem">Sourcebox is offline. Reconnect once to finish installing the app.</body>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
          );
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // ignoreVary keeps cached scripts/styles matching even though the browser
      // adds different request headers for module and crossorigin requests.
      const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response && response.ok && response.type === 'basic') {
          cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const shell = await cache.match(toScopedUrl('./index.html'), { ignoreVary: true });
        if (shell && request.destination === 'document') return shell;
        throw error;
      }
    })(),
  );
});
