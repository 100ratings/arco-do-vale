const VERSION = '1.0.0';
const PREFIX = 'arco-do-vale-';
const CACHE = PREFIX + VERSION;
const root = self.registration.scope;
const assets = ['index.html', 'style.css?v=' + VERSION, 'game.js?v=' + VERSION, 'site.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    await (await caches.open(CACHE)).addAll(assets.map(path => new Request(new URL(path, root), {cache: 'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data === 'clear-release') {
    event.waitUntil(caches.delete(CACHE).then(() => event.ports[0]?.postMessage('cleared')));
  }
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(root) || url.pathname.endsWith('/version.json')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      try { return await fetch(event.request, {cache: 'no-cache'}); }
      catch { return (await caches.match(new URL('index.html', root))) || Response.error(); }
    })());
    return;
  }
  if (assets.some(path => new URL(path, root).href === url.href)) {
    event.respondWith(caches.match(event.request).then(response => response || fetch(event.request)));
  }
});
