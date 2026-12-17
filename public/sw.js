const CACHE_NAME = 'hakawati-1920-v3';
const ASSETS = [
  '/', '/index.html', '/styles.css', '/app.js', '/cafe3d.js', '/avatar.js', '/ambience.js', '/manifest.json',
  '/assets/stickers/stickers-index.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  if (event.request.method !== 'GET' || url.includes('/api/') || url.includes('/socket.io/')) {
    return;
  }
  const isSticker = url.includes('/assets/stickers/');
  event.respondWith(
    isSticker
      ? caches.match(event.request).then((hit) => hit || fetch(event.request).then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy)).catch(() => {});
          return res;
        }))
      : fetch(event.request).catch(() => caches.match(event.request))
  );
});
