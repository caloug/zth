// ZTH Stats service worker.
// - BUILD must equal BUILD in assets/js/app.js (a test checks it). Changing it replaces the app shell on the next visit.
// - Shell cache (zth-shell-<BUILD>) is replaced at every build. Data cache (zth-data) is KEPT across builds so the last good
//   statistics stay available offline. JSON is keyed WITHOUT the ?t= timestamp the page adds, so there is one entry per file.
const BUILD = 'v67';
const SHELL_CACHE = 'zth-shell-' + BUILD, DATA_CACHE = 'zth-data';
const SHELL = ['./', './index.html', './assets/css/styles.css', './assets/css/chrome.css', './assets/css/bars.css', './assets/css/clean.css', './assets/css/kiln.css', './assets/css/noir.css', './assets/css/app.css', './assets/css/v2.css', './assets/css/structure.css', './assets/css/bilan.css', './assets/css/skins.css', './assets/css/jouer.css', './assets/css/vitrine.css',
  './assets/js/fx.js', './assets/js/stats.js', './assets/js/skins.js', './assets/js/v2.js', './assets/js/bilan.js', './assets/js/jouer.js', './assets/js/vitrine.js', './assets/js/app.js',
  './manifest.webmanifest', './fonts/inter-300.woff2', './fonts/inter-400.woff2', './fonts/inter-600.woff2', './fonts/jbmono-300.woff2', './fonts/manrope-600.woff2', './fonts/manrope-700.woff2', './fonts/manrope-800.woff2', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png', './photos/ca.jpg', './photos/matt.jpg', './photos/xuli.jpg'];

const keyOf = (url) => { const u = new URL(url); return u.origin + u.pathname; };   // no query string, no hash
const offlineJson = (why) => new Response(JSON.stringify({ error: 'offline', message: why }), { status: 503, headers: { 'content-type': 'application/json', 'x-zth-offline': '1' } });

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL_CACHE);
    await Promise.all(SHELL.map(async (u) => { const r = await fetch(new Request(u, { cache: 'reload' })); if (!r.ok) throw new Error('shell file missing: ' + u); await c.put(u, r); }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keep = new Set([SHELL_CACHE, DATA_CACHE]);
    for (const k of await caches.keys()) if (k.startsWith('zth-') && !keep.has(k)) await caches.delete(k);   // old shells (and the legacy single cache)
    await self.clients.claim();
  })());
});

// A JSON answer is worth caching only if the request succeeded AND the body parses.
async function validJson(res) { try { if (!res.ok) return false; const j = await res.clone().json(); return j !== null && typeof j === 'object'; } catch (_) { return false; } }

async function jsonRequest(e, req) {
  const key = keyOf(req.url), cache = await caches.open(DATA_CACHE);
  try {
    const res = await fetch(req.url, { cache: 'no-store' });
    if (await validJson(res)) { e.waitUntil(cache.put(key, res.clone())); return res; }
    throw new Error('bad answer ' + res.status);          // error status or malformed body: fall back to the last good copy
  } catch (err) {
    const hit = await cache.match(key);
    if (hit) { const h = new Headers(hit.headers); h.set('x-zth-cache', '1'); return new Response(await hit.blob(), { status: 200, headers: h }); }
    return offlineJson('No network and no saved copy of ' + new URL(req.url).pathname);   // never index.html for a JSON request
  }
}

async function networkFirst(e, req, cacheName, fallbackKey) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });   // revalidate: a new deployment is seen at once
    if (res.ok) { e.waitUntil(cache.put(fallbackKey || keyOf(req.url), res.clone())); return res; }
    throw new Error('status ' + res.status);
  } catch (err) {
    return (await cache.match(fallbackKey || keyOf(req.url))) || (await caches.match(fallbackKey || keyOf(req.url))) || Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;                        // CDN images: straight to the network
  if (url.pathname.endsWith('.json')) { e.respondWith(jsonRequest(e, req)); return; }
  if (req.mode === 'navigate') {
    const home = url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');   // other pages keep their own copy
    e.respondWith(networkFirst(e, req, SHELL_CACHE, home ? new URL('./index.html', self.registration.scope).href : undefined)); return;
  }
  if (/\.(css|js)$/.test(url.pathname)) { e.respondWith(networkFirst(e, req, SHELL_CACHE)); return; }
  e.respondWith((async () => {                                       // fonts, icons, manifest: cache-first
    const hit = await caches.match(req.url); if (hit) return hit;
    const res = await fetch(req); if (res.ok) e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.put(req.url, res.clone()))); return res;
  })());
});
