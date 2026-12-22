// Offline support for Corefall. scripts/build-app.py bumps VERSION on every build,
// so phones fetch the new game the next time they open it online.
const VERSION = '9e98cd7201';
const CACHE = 'corefall-' + VERSION;
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
// The fonts come from Google. Save the stylesheet and the Latin files up front, so the first offline game already has them.
const FONTS = 'https://fonts.googleapis.com/css2?family=Oxanium:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@500;600&display=swap';
async function saveFonts(cache) {
  const r = await fetch(FONTS); if (!r.ok) return;
  await cache.put(FONTS, r.clone());
  const css = await r.text(), files = new Set();
  for (const m of css.matchAll(/@font-face\s*{[^}]*}/g)) { const u = /url\((https:[^)]+)\)/.exec(m[0]); if (u && (/U\+0000-00FF/i.test(m[0]) || !/unicode-range/.test(m[0]))) files.add(u[1]); }
  await Promise.all([...files].map(async u => { const f = await fetch(u); if (f.ok) await cache.put(u, f); }));
}
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE).then(() => saveFonts(c).catch(() => {}))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('corefall-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isPage = req.mode === 'navigate';
  if (isPage || url.origin === location.origin) {
    // the game itself: try the network first so updates arrive, fall back to the saved copy offline
    e.respondWith(fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(isPage ? 'index.html' : req, c)); } return r; })
      .catch(() => caches.match(isPage ? 'index.html' : req, { ignoreSearch: true })));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    // fonts: save on first use, then serve from the phone
    e.respondWith(caches.match(req, { ignoreVary: true }).then(hit => hit || fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); return r; })));
  }
});
