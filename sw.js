// Keeps a copy of the app so it opens without internet.
// The network comes first, so an updated app is never hidden by an old copy.
const CACHE = 'next-stop-2';
const FILES = ['./', 'index.html', 'css/style.css', ...['app', 'companies', 'dashboard', 'db', 'logic', 'morph', 'sample', 'store', 'views'].map(f => `js/${f}.js`)];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(fetch(request).then(response => {
    if (response.ok) { const copy = response.clone(); event.waitUntil(caches.open(CACHE).then(c => c.put(request, copy))); }
    return response;
  }).catch(() => caches.match(request, { ignoreSearch: true })));
});
