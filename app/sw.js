// ClientSniper app shell service worker: network first, so a deploy is picked up on the next load;
// the cached copy is used only when offline. The license server, AI providers and other sites are never touched.
const CACHE = 'csn-shell-v32';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (!url.pathname.startsWith('/app/') && !url.pathname.startsWith('/assets/')) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(e.request);
      if (res.ok) { const c = await caches.open(CACHE); c.put(e.request, res.clone()); }
      return res;
    } catch {
      // Offline: the cached copy, or the app page for a page load — never the page in place of a missing script.
      return (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await caches.match('/app/')) || Response.error();
    }
  })());
});
