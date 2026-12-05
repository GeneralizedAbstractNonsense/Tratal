const CACHE_NAME = 'trasporti-v6';
const ASSETS = [
  './',
  './index.html',
  './route.html',
  './route-builder.html',
  './style.css',
  './route-builder.css',
  './manifest.json',
  './routes.json',
  './data/train-departures/S08023.json',
  './data/train-departures/S08409.json',
  './js/routes.js',
  './js/route-builder.js',
  './js/components.js',
  './js/atac.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith('trasporti-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    ))
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin === self.location.origin && url.pathname.includes('/data/train-departures/')) {
    const cacheKey = new Request(`${url.origin}${url.pathname}`);
    event.respondWith((async () => {
      try {
        const response = await fetch(event.request, { cache: 'no-store' });
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(cacheKey, response.clone());
        }
        return response;
      } catch (error) {
        const cached = await caches.match(cacheKey);
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }

  event.respondWith(
    caches.match(event.request).then((response) => response || fetch(event.request))
  );
});
