// Bewaart alleen eigen bestanden. Eerst internet, dan de bewaarde versie. Zo zie je altijd de nieuwste.
const NAME = 'prullenbak-v2';
const FILES = ['./', 'index.html', 'privacy.html', 'style.css', 'tokens.css', 'manifest.webmanifest', 'js/thema.js', 'js/bakken.js', 'js/afval.js', 'js/app.js', 'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/maplibre-gl-csp.js', 'vendor/maplibre-gl-csp-worker.js', 'vendor/maplibre-gl.css', 'js/kaartstijl.js', 'js/kaart.js', 'icons/icon.svg', 'icons/hond.svg',
  ...['straat', 'container', 'glas', 'papier', 'plastic', 'onbekend'].flatMap(t => [`icons/${t}.svg`, `icons/tile-${t}.svg`])];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('prullenbak-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(NAME);
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 6000);
    try {
      const r = await fetch(e.request, { signal: stop.signal });
      if (r.ok) { const copy = r.clone(); e.waitUntil(cache.put(e.request, copy).catch(() => {})); }
      return r;
    } catch (err) {
      const old = await cache.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await cache.match('./'));
      if (old) return old;
      throw err;
    } finally { clearTimeout(timer); }
  })());
});
