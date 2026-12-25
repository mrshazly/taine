const CACHE_NAME = 'carebridge-demo-shell-v10';
const SHELL = ['/', '/demo-layer.js', '/manifest.webmanifest', '/images/carebridge-mark.svg', '/images/carebridge-mark.svg'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('carebridge-demo-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const url = new URL(request.url);
  const isShell = request.mode === 'navigate' || url.pathname === '/manifest.webmanifest' || url.pathname === '/demo-layer.js'  || url.pathname.startsWith('/images/');
  if (!isShell) return;
  const key = request.mode === 'navigate' ? '/' : request;
  event.respondWith(fetch(request,{cache:'no-store'}).then(response => {
    if (response && response.ok) caches.open(CACHE_NAME).then(cache => cache.put(key, response.clone()));
    return response;
  }).catch(() => caches.match(key, {ignoreSearch: true}).then(cached => cached || caches.match('/'))));
});
