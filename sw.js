// Public page shell only. Never cache API, account, password recovery or admin responses.
const CACHE = 'kinko-public-v4';
const SHELL = ['/index.html','/shop.html','/services.html','/about.html','/contact.html','/style.css','/app.js','/logo.png','/icon-192.png','/manifest.webmanifest'];
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => {
  const request = event.request; const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin') || url.pathname === '/account.html' || url.pathname === '/reset-password.html' || url.pathname === '/auth-callback.html') return;
  if (!SHELL.includes(url.pathname) && url.pathname !== '/') return;
  event.respondWith(fetch(request).then(response => { if (response.ok) { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(request, copy)); } return response; }).catch(() => caches.match(request).then(hit => hit || caches.match('/index.html'))));
});
