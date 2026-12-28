// Offline support. Every version has its own cache, filled completely before it takes over, so the app
// never mixes old and new files. VERSION is written by tools/release.mjs.
const VERSION = '409d78d7b8';
const CACHE = `daily-physio-${VERSION}`;
const FILES = ["./","index.html","app.css","diagrams.css","manifest.webmanifest","js/app.js","js/audio.js","js/data.js","js/dates.js","js/diagrams.js","js/plan.js","js/player.js","js/reminder.js","js/run.js","js/store.js","js/streak.js","js/ui.js","js/wake.js","audio/sounds.bin","audio/sounds.json","img/icon.svg","img/icon-180.png","img/icon-192.png","img/icon-512.png"];

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map(async f => {
    // the version in the address and "reload" make sure no older copy is picked up on the way
    const r = await fetch(`${f}?v=${VERSION}`, { cache: 'reload' });
    if (!r.ok) throw new Error(`${f}: ${r.status}`);
    await cache.put(f, new Response(await r.blob(), { headers: r.headers }));
  }));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('daily-physio-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url), scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const file = url.pathname.slice(scope.pathname.length) || './';
  if (!FILES.includes(file)) return; // calendar files and splash screens go straight to the network
  e.respondWith((async () => (await (await caches.open(CACHE)).match(new URL(file, scope))) ?? fetch(e.request))());
});
