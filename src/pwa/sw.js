import { cacheNames } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, getCacheKeyForURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

// A finished install replaces even a worker from the manual-update releases.
// Never navigate windows from here. Other clients can be playing or editing.
self.skipWaiting();

// Register before the precache route, which would otherwise answer / with the
// old index. Let the network pick the current hashed JS and CSS on every launch.
registerRoute(new NavigationRoute(async (options) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const page = await fetch(options.request, { cache: 'no-store', signal: controller.signal });
    if (page.ok && page.headers.get('content-type')?.includes('text/html')) return page;
  } catch {
    // Offline or a stalled connection. The active precache has a complete game.
  } finally {
    clearTimeout(timer);
  }
  return offlineGame(options);
}, {
  allowlist: [/^\/(?:index\.html)?(?:\?|$)/],
  denylist: [/^\/(?:designer|privacy|terms)(?:\/|$)/],
}));

// The editors use their own online entry and local drafts.
registerRoute(new NavigationRoute(({ request }) => fetch(request).catch(() => new Response(
  '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Designer offline</title>' +
  '<main style="background:#142421;color:white;padding:10%;font:18px system-ui"><h1>Designer needs a connection</h1>' +
  '<p>Reconnect to open the editors. Drafts saved in this browser will still be here.</p><a style="color:#ffc04b" href="/">Back to the game</a></main>',
  { headers: { 'Content-Type': 'text/html; charset=UTF-8' }, status: 503 },
)), { allowlist: [/^\/designer(?:\/|$)/] }));

precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^v$/] });
const offlineGame = createHandlerBoundToURL('index.html');
cleanupOutdatedCaches();

// Workbox evicts superseded files on activation. An open game may still need
// its own lazy chunks (e.g. opening About from pause after a release). Keep
// just the last build's replaced modules and audio banks, never its HTML or metadata.
const previous = 'permit-denied-previous-modules';
const modulePath = /^\/assets\/.+-[\w-]{8}\.(?:js|css|mp3)$/;
self.addEventListener('install', (event) => {
  if (!self.registration.active) return;
  event.waitUntil(keepOpenGameModules());
});

async function keepOpenGameModules() {
  const source = await caches.open(cacheNames.precache);
  const replaced = (await source.keys()).filter(request =>
    modulePath.test(new URL(request.url).pathname) && !getCacheKeyForURL(request.url));
  await caches.delete(previous);
  if (!replaced.length) return;
  const backup = await caches.open(previous);
  await Promise.all(replaced.map(async request => {
    const response = await source.match(request);
    if (response) await backup.put(request, response);
  }));
}

// Registered after the precache so the current build always wins.
registerRoute(({ sameOrigin, url }) => sameOrigin && modulePath.test(url.pathname),
  async ({ request }) => await caches.match(request, { cacheName: previous }) || fetch(request));

registerRoute(({ sameOrigin, url }) => sameOrigin && /^\/atlas\/photos\/gn-\d+\.webp$/.test(url.pathname),
  new CacheFirst({
    cacheName: 'permit-denied-postcards-v1',
    plugins: [
      new ExpirationPlugin({ maxEntries: 40 }),
      new CacheableResponsePlugin({ statuses: [200] }),
    ],
  }));
