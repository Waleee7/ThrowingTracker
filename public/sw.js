/* ThrowingTracker service worker: the app opens with no signal.
 *
 * - Pages: network first (a deploy is visible immediately), cache when offline.
 * - /_next/static and icons: cache first (hashed or rarely changing).
 * - /api, other origins, non-GET and router data requests: never touched.
 *
 * The page registers /sw.js?v=<build>, so each release gets its own caches. A
 * new worker waits until every tab is closed before taking over (no
 * skipWaiting): a running page never has its files pulled from under it.
 */
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const PAGES = `tt-pages-${VERSION}`;
const ASSETS = `tt-assets-${VERSION}`;
const ROUTES = ['/', '/log', '/coach', '/technique', '/progress', '/history', '/profile', '/privacy', '/terms'];
const EXTRAS = ['/manifest.json', '/favicon.svg', '/icon-192.png', '/apple-touch-icon.png'];
const NETWORK_TIMEOUT_MS = 4000;
const MAX_ASSETS = 250;

/** Static files referenced by a page or stylesheet. */
function assetUrls(text) {
  return [...new Set(text.match(/\/_next\/static\/[^"'\\\s)?]+\.(?:js|css|woff2)/g) || [])];
}

async function precache() {
  const pages = await caches.open(PAGES);
  const assets = new Set(EXTRAS);
  await Promise.all(
    ROUTES.map(async (route) => {
      const res = await fetch(route, { cache: 'reload' });
      if (!res.ok) throw new Error(`precache ${route}: ${res.status}`);
      assetUrls(await res.clone().text()).forEach((u) => assets.add(u));
      await pages.put(route, res);
    }),
  );

  const cache = await caches.open(ASSETS);
  const add = async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`precache ${url}: ${res.status}`);
    // Stylesheets pull in the fonts by relative path.
    if (url.endsWith('.css')) {
      const css = await res.clone().text();
      const fonts = [...css.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)]
        .map((m) => new URL(m[1], new URL(url, self.location.origin)).pathname);
      await Promise.all([...new Set(fonts)].map((f) => cache.add(f)));
    }
    await cache.put(url, res);
  };
  await Promise.all([...assets].map(add));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('tt-') && k !== PAGES && k !== ASSETS).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

async function page(request, url) {
  const cache = await caches.open(PAGES);
  const cached = await cache.match(url.pathname);
  const network = fetch(request).then(async (res) => {
    if (res.ok && ROUTES.includes(url.pathname)) await cache.put(url.pathname, res.clone());
    return res;
  });

  if (!cached) {
    try {
      return await network;
    } catch {
      // Unknown page while offline: send them to the app instead.
      return url.pathname !== '/' && (await cache.match('/')) ? Response.redirect('/', 302) : Response.error();
    }
  }
  // A weak signal can hang for a long time: stop waiting and use the copy.
  const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), NETWORK_TIMEOUT_MS));
  return Promise.race([network.catch(() => cached), timeout]);
}

async function asset(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok) {
    const cache = await caches.open(ASSETS);
    await cache.put(request, res.clone());
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map((k) => cache.delete(k)));
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || request.headers.has('range')) return;

  if (request.mode === 'navigate') {
    event.respondWith(page(request, url));
  } else if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname === '/_next/image' ||
    EXTRAS.includes(url.pathname)
  ) {
    event.respondWith(asset(request));
  }
});
