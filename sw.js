const CACHE_NAME = 'trasporti-v4';
const ASSETS = [
  './',
  './index.html',
  './route.html',
  './style.css',
  './manifest.json',
  './routes.json',
  './js/routes.js',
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
  event.respondWith(
    caches.match(event.request).then((response) => response || fetch(event.request))
  );
});
