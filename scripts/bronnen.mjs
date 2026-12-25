// Ophalen van open bronnen naast OpenStreetMap. Los van haal.mjs, zodat het te testen is (scripts/test-data.mjs).
import { createHash } from 'node:crypto';
import '../js/basis.js';
const { AREA } = PB, OLD_AFTER = 5;   // jaar

const inArea = b => b.lat > AREA.south && b.lat < AREA.north && b.lon > AREA.west && b.lon < AREA.east;
// De app herkent een gedeelde plek aan "woord/cijfers". Het nummer hangt alleen af van de vaste code in de bron.
export const number = s => parseInt(createHash('sha256').update(String(s)).digest('hex').slice(0, 12), 16);

// ---------- ophalen ----------
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
export async function getJson(url, { tries = 4, wait = 5000, headers = {} } = {}) {
  for (let i = 1; ; i++) {
    let pause = wait * 2 ** (i - 1), stop = false;
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(40000) });
      if (!r.ok) {
        stop = r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 408;
        const after = Number(r.headers.get('retry-after')); if (after > 0) pause = Math.max(pause, Math.min(after, 120) * 1000);
        throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
      }
      const d = await r.json();
      if (d?.error) throw new Error('fout van de server: ' + (d.error.message || d.error.code));   // ArcGIS meldt fouten met status 200
      return d;
    } catch (e) { if (stop || i >= tries) throw e; await sleep(pause); }
  }
}
// De BGT, de grote kaart van de overheid, kent openbare toiletten als straatmeubilair.
export function fromBgtToilet(f, now = new Date()) {
  const p = f.properties || {}, [lon, lat] = f.geometry?.type === 'Point' ? f.geometry.coordinates : [];
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !p.lokaal_id) return null;
  if (p.plus_type !== 'openbaar toilet' || p.status !== 'bestaand' || p.relatieve_hoogteligging < 0) return null;
  if (p.eind_registratie && new Date(p.eind_registratie) <= now) return null;
  const since = new Date(p.tijdstip_registratie), known = !isNaN(since), old = !known || now - since > OLD_AFTER * 365.25 * 864e5;
  return [+lat.toFixed(6), +lon.toFixed(6), 'wc', 'bgt/' + number(p.lokaal_id), { ...(known && { j: since.getUTCFullYear() }), ...(old && { o: 1 }) }];
}
export async function getBgtToilets(opt, now = new Date()) {
  let url = 'https://api.pdok.nl/lv/bgt/ogc/v1/collections/straatmeubilair/items?' + new URLSearchParams({ f: 'json', limit: 1000, plus_type: 'openbaar toilet', datetime: now.toISOString().slice(0, 19) + 'Z' });
  const out = new Map();
  for (let page = 1; page <= 3000; page++) {
    const d = await getJson(url, opt);
    if (!Array.isArray(d.features)) throw new Error('onbekend antwoord');
    for (const f of d.features) { const r = fromBgtToilet(f, now); if (r && inArea({ lat: r[0], lon: r[1] })) out.set(r[3], r); }
    const next = d.links?.find(l => l.rel === 'next')?.href;
    if (!next) return [...out.values()];
    const u = new URL(next, url);
    if (u.origin !== 'https://api.pdok.nl') throw new Error('vreemde vervolglink');
    url = u.href;
  }
  throw new Error('lijst niet compleet');
}

// ---------- samenvoegen ----------
// Vindt snel wat vlakbij ligt: alles in vakjes van ruim 40 meter.
export function raster() {
  const m = new Map(), y = p => Math.floor(p.lat * 2700), x = p => Math.floor(p.lon * 1600);
  return {
    add(o) { const k = y(o) + '_' + x(o); if (m.has(k)) m.get(k).push(o); else m.set(k, [o]); return o; },
    near(p) { const out = [], a = y(p), b = x(p); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const l = m.get(i + '_' + j); if (l) out.push(...l); } return out; }
  };
}

// Een nieuwe lijst die ineens veel kleiner is, vertrouwen we pas als de oude lijst meer dan 60 dagen oud is.
export function shrunk(count, old, now = new Date()) {
  return !!old?.count && count < old.count * .7 && now - new Date(old.date) < 60 * 864e5;
}
