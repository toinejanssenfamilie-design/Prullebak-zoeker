// Start direct vanaf je toestel, ook zonder internet. Een nieuwe versie wordt stil klaargezet.
// scripts/bouw.mjs vult LIJST en VERSIE in de kopie in _site. Zonder die stap doet dit bestand niets.
// Kaartbeelden van andere websites slaan we nooit zelf op.
// Dit bestand nooit weghalen: gebruik bij problemen de noodrem (zie OFFLINE.md).
'use strict';
const LIJST = {};
const VERSIE = '';
const VOOR = 'prullenbak-', NAAM = VOOR + 'app-' + VERSIE, DATA = VOOR + 'data', KAART = VOOR + 'kaart';
const WEEK = 8 * 864e5;
const adres = pad => new URL(pad, registration.scope).href;
const klopt = async (buf, hash) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('') === hash;

// ---------- klaarzetten ----------
async function haalBestand(pad, nieuw, oude) {
  const url = adres(pad), hash = LIJST[pad];
  const bewaar = (buf, type) => nieuw.put(url, new Response(buf, { headers: { 'Content-Type': type || 'application/octet-stream' } }));
  for (const c of [nieuw, ...oude]) {   // niet veranderd? Dan niet opnieuw ophalen.
    const r = await c.match(url); if (!r) continue;
    const buf = await r.arrayBuffer();
    if (await klopt(buf, hash)) { if (c !== nieuw) await bewaar(buf, r.headers.get('Content-Type')); return; }
  }
  let fout;
  for (const cache of ['no-cache', 'reload']) {
    try {
      const r = await fetch(url, { cache, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = await r.arrayBuffer();
      if (!await klopt(buf, hash)) throw new Error('niet compleet');
      return await bewaar(buf, r.headers.get('Content-Type'));
    } catch (e) { fout = e; }
  }
  throw new Error(pad + ': ' + fout.message);
}
async function zetKlaar() {
  const nieuw = await caches.open(NAAM), namen = (await caches.keys()).filter(n => n.startsWith(VOOR) && n !== NAAM && n !== DATA && n !== KAART);
  const oude = await Promise.all(namen.map(n => caches.open(n))), rij = Object.keys(LIJST);
  // Eén fout bestand en de hele versie gaat niet door. De oude blijft dan gewoon werken.
  await Promise.all(Array.from({ length: 6 }, async () => { while (rij.length) await haalBestand(rij.shift(), nieuw, oude); }));
  // De lijst met bakken is fijn om te hebben, maar houdt een nieuwe versie niet tegen.
  try {
    const url = adres('data/index.json'), data = await caches.open(DATA);
    for (const oud of ['data/bakken.json', 'data/plekken.json']) await data.delete(adres(oud));
    if (!await data.match(url)) {
      try { await haalGegevens(url); } catch { for (const c of oude) { const r = await c.match(url); if (r) await data.put(url, r); } }
    }
  } catch { /* later nog eens */ }
}
self.addEventListener('install', e => { if (VERSIE) e.waitUntil(zetKlaar()); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  if (VERSIE) for (const n of await caches.keys()) if (n.startsWith(VOOR) && n !== NAAM && n !== DATA && n !== KAART) await caches.delete(n);
  await self.clients.claim();
})()));
self.addEventListener('message', e => {
  if (e.data === 'neem-over') e.waitUntil(self.skipWaiting());
  if (e.data === 'versie') e.ports[0]?.postMessage(VERSIE);
});

// ---------- antwoorden ----------
async function bewaard(pad) {
  const r = await (await caches.open(NAAM)).match(adres(pad));
  return r || fetch(adres(pad), { cache: 'no-cache' });   // opslag gewist door de telefoon
}
async function haalGegevens(url) {
  const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(30000) });
  if (!r.ok) return r;
  const tekst = await r.text(), d = JSON.parse(tekst);   // half bestand: fout, dus de oude blijft
  if (url.endsWith('/index.json') && !(d.cells && d.total)) throw new Error('lege lijst');
  const nieuw = new Response(tekst, { headers: { 'Content-Type': 'application/json', 'X-Bewaard': String(Date.now()) } });
  await (await caches.open(DATA)).put(url, nieuw.clone()).catch(() => {});
  return nieuw;
}
async function gegevens(e, url) {
  const oud = await (await caches.open(DATA)).match(url), nieuw = haalGegevens(url);
  e.waitUntil(nieuw.catch(() => {}));
  if (!oud) return nieuw;
  if (Date.now() - Number(oud.headers.get('X-Bewaard')) < WEEK) return oud;
  // Oude lijst: even wachten op een nieuwe, maar niet lang.
  const r = await Promise.race([nieuw.catch(() => null), new Promise(ok => setTimeout(ok, 4000))]);
  return r?.ok ? r : oud;
}
let geprobeerd = false;
async function navigatie(e, pad) {
  // Staat er een nieuwe versie klaar en open je de app? Dan start je meteen met de nieuwe.
  // Dit zit hier en niet in de pagina, zodat het ook werkt als de oude pagina stuk is.
  if (registration.waiting && !geprobeerd) {
    const open = (await self.clients.matchAll({ type: 'window' })).filter(c => c.visibilityState === 'visible');
    if (open.length < 2) {
      geprobeerd = true;   // één keer, dus nooit een eindeloze lus
      registration.waiting.postMessage('neem-over');
      return new Response('<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><title>Binloo</title><noscript><meta http-equiv="refresh" content="0"></noscript><script>setTimeout(() => location.reload(), 30)</script>', { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
    }
  }
  const doel = [pad || 'index.html', pad + '.html'].find(p => Object.hasOwn(LIJST, p));
  if (doel) return bewaard(doel);
  try { return await fetch(e.request); } catch { return Response.redirect(registration.scope); }
}
// De vloeiende kaart (OpenFreeMap): stukken die je al zag bewaren we, zodat de kaart ook zonder internet werkt. Hooguit MAX stukken.
// Een stuk dat je weer bekijkt gaat achteraan in de rij, zodat je eigen buurt het langst blijft.
const MAX = 500;
const ruimOp = async c => { const l = await c.keys(); for (const k of l.slice(0, Math.max(0, l.length - MAX))) await c.delete(k); };
async function kaartstuk(req) {
  const c = await caches.open(KAART).catch(() => null), vast = /\.pbf$|\/sprites\//.test(new URL(req.url).pathname);
  const oud = await c?.match(req.url); if (oud && vast) { if (Math.random() < .2) c.put(req.url, oud.clone()).catch(() => {}); return oud; }
  try {
    const r = await fetch(req);
    if (r.ok && c) c.put(req.url, r.clone()).then(() => Math.random() > .025 ? null : ruimOp(c)).catch(() => {});
    return r.ok || !oud ? r : oud;
  } catch (e) { if (oud) return oud; throw e; }
}
self.addEventListener('fetch', e => {
  if (!VERSIE || e.request.method !== 'GET') return;
  const u = new URL(e.request.url), kaal = u.origin + u.pathname;
  if (u.hostname === 'tiles.openfreemap.org') return e.respondWith(kaartstuk(e.request));
  if (!kaal.startsWith(registration.scope)) return;   // andere websites, dus ook de gewone kaartbeelden: niet aankomen
  const pad = kaal.slice(registration.scope.length);
  if (e.request.mode === 'navigate') e.respondWith(navigatie(e, pad));
  else if (Object.hasOwn(LIJST, pad)) e.respondWith(bewaard(pad));
  else if (/^data\/.+\.json$/.test(pad)) e.respondWith(gegevens(e, kaal));
});
