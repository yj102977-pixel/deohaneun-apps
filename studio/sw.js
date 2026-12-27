const CACHE_NAME = 'luminacut-studio-v7';
const APP_ASSETS = [
  './',
  './index.html',
  '../church-gate.js?v=1',
  './styles.css',
  './timeline-editor.css',
  './timeline-editor.js',
  './face-engine.js',
  './renderer.js',
  './pro-mp4-encoder.js',
  './app.js',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  if (event.request.method !== 'GET') return;

  // Cache face-api model weights & mediabunny/aac-encoder aggressively so subsequent launches are instant
  if (url.includes('@vladmandic/face-api') || url.includes('mediabunny')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const fresh = await fetch(event.request);
        if (fresh && fresh.ok) cache.put(event.request, fresh.clone()).catch(() => {});
        return fresh;
      })
    );
    return;
  }

  // Network-first with no-cache for app shell so updates roll out cleanly
  if (url.startsWith(self.location.origin)) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(event.request))
    );
  }
});
