const CACHE_NAME = 'wfh-shell-v27';
const SHELL = ['/', '/manifest.webmanifest', '/icons/wings-for-hope-192.png', '/icons/wings-for-hope-512.png', '/icons/wings-for-hope-maskable-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('wfh-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const url = new URL(request.url);
  const isShell = request.mode === 'navigate' || url.pathname === '/manifest.webmanifest' || url.pathname.startsWith('/icons/');
  if (!isShell) return;
  const key = request.mode === 'navigate' ? '/' : request;
  event.respondWith(fetch(request,{cache:'no-store'}).then(response => {
    if (response && response.ok) caches.open(CACHE_NAME).then(cache => cache.put(key, response.clone()));
    return response;
  }).catch(() => caches.match(key, {ignoreSearch: true}).then(cached => cached || caches.match('/'))));
});
