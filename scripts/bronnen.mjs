// Extra open bronnen naast OpenStreetMap, en het samenvoegen. Los van het ophalen, zodat het te testen is (scripts/test-bakken.mjs).
import { createHash } from 'node:crypto';
import '../js/bakken.js';
const { AREA, TYPE_IDS, distance, pack, unpack } = PB;

const HEEMSTEDE = 'https://services-eu1.arcgis.com/h86hdOT6YJ5idCjT/arcgis/rest/services/Afvalbakken/FeatureServer/4/query';
const OLD_AFTER = 5;   // jaar

// Rijksdriehoek (EPSG:28992) naar WGS84. Benadering van Schreutelkamp en Strang van Hees, goed tot ongeveer een halve meter.
const LAT = [[0, 1, 3235.65389], [2, 0, -32.58297], [0, 2, -0.2475], [2, 1, -0.84978], [0, 3, -0.0655], [2, 2, -0.01709], [1, 0, -0.00738], [4, 0, 0.0053], [2, 3, -0.00039], [4, 1, 0.00033], [1, 1, -0.00012]];
const LON = [[1, 0, 5260.52916], [1, 1, 105.94684], [1, 2, 2.45656], [3, 0, -0.81885], [1, 3, 0.05594], [3, 1, -0.05607], [0, 1, 0.01199], [3, 2, -0.00256], [1, 4, 0.00128], [0, 2, 0.00022], [2, 0, -0.00022], [5, 0, 0.00026]];
export function rdToWgs(x, y) {
  const p = (x - 155000) * 1e-5, q = (y - 463000) * 1e-5, sum = t => t.reduce((s, [i, j, k]) => s + k * p ** i * q ** j, 0) / 3600;
  return { lat: 52.1551744 + sum(LAT), lon: 5.38720621 + sum(LON) };
}
const inArea = b => b.lat > AREA.south && b.lat < AREA.north && b.lon > AREA.west && b.lon < AREA.east;
// De app herkent een gedeelde bak aan "woord/cijfers". Het nummer hangt alleen af van de vaste code in de bron.
const number = s => parseInt(createHash('sha256').update(String(s)).digest('hex').slice(0, 12), 16);

const WASTE = { 'restafval': 'container', 'papier': 'papier', 'plastic': 'plastic', 'glasafval': 'glas', 'wit glas': 'glas', 'bruin glas': 'glas', 'bont glas': 'glas', 'groen glas': 'glas' };
export function fromHeemstede(f) {
  const a = f.attributes || {}, g = f.geometry || {};
  if (!Number.isFinite(g.x) || !Number.isFinite(g.y) || !a.GEOVISIA_ID) return null;
  let types;
  if (a.OBJECTTYPE === 'Afvalbak') types = ['straat'];
  else if (a.OBJECTTYPE === 'Container') types = [...new Set(String(a.TYPEAFVAL || '').split(';').map(t => WASTE[t.trim().toLowerCase()]).filter(Boolean))];
  else return null;
  if (!types.length) return null;   // gft, textiel of onbekend
  const status = a.STATUS || '';
  if (status && !['In gebruik', 'Ongewenst', 'Verbouw gepland'].includes(status)) return null;
  return {
    key: 'heemstede:heemstede/' + number(a.GEOVISIA_ID), source: 'heemstede', types, ...rdToWgs(g.x, g.y), note: '',
    restricted: types.includes('container'),   // restafvalcontainers kunnen op slot zitten; de pas hoort bij een adres
    old: status === 'Ongewenst' || status === 'Verbouw gepland', year: 0
  };
}
export function fromBgt(f, now = new Date()) {
  const p = f.properties || {}, [lon, lat] = f.geometry?.type === 'Point' ? f.geometry.coordinates : [];
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !p.lokaal_id) return null;
  if (p.plus_type !== 'afvalbak' || p.status !== 'bestaand' || p.relatieve_hoogteligging < 0) return null;
  if (p.eind_registratie && new Date(p.eind_registratie) <= now) return null;
  const since = new Date(p.tijdstip_registratie), known = !isNaN(since);
  return { key: 'bgt:bgt/' + number(p.lokaal_id), source: 'bgt', types: ['straat'], lat, lon, note: '', restricted: false, old: !known || now - since > OLD_AFTER * 365.25 * 864e5, year: known ? since.getUTCFullYear() : 0 };
}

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
const unique = list => [...new Map(list.map(b => [b.key, b])).values()];
export async function getHeemstede(opt) {
  const out = [];
  for (let page = 0; page < 20; page++) {
    const d = await getJson(HEEMSTEDE + '?' + new URLSearchParams({ where: '1=1', outFields: 'OBJECTTYPE,TYPEAFVAL,STATUS,GEOVISIA_ID', orderByFields: 'OBJECTID', resultOffset: out.length, resultRecordCount: 2000, f: 'json' }), opt);
    if (!Array.isArray(d.features)) throw new Error('onbekend antwoord');
    if (d.spatialReference?.wkid !== 28992) throw new Error('ander coördinatenstelsel: ' + d.spatialReference?.wkid);
    out.push(...d.features);
    if (!d.exceededTransferLimit) return unique(out.map(fromHeemstede).filter(b => b && inArea(b)));
    if (!d.features.length) break;
  }
  throw new Error('lijst niet compleet');
}
async function getPdok(collection, filter, make, opt, now) {
  let url = `https://api.pdok.nl/lv/bgt/ogc/v1/collections/${collection}/items?` + new URLSearchParams({ f: 'json', limit: 1000, ...filter, datetime: now.toISOString().slice(0, 19) + 'Z' });
  const out = new Map(); let seen = 0;
  for (let page = 1; page <= 3000; page++) {
    const d = await getJson(url, opt);
    if (!Array.isArray(d.features)) throw new Error('onbekend antwoord');
    seen += d.features.length; for (const f of d.features) { const b = make(f, now); if (b && inArea(b)) out.set(b.key, b); }
    if (page % 50 === 0) console.log(collection, page, seen, out.size);
    const next = d.links?.find(l => l.rel === 'next')?.href;
    if (!next) { console.log(collection, 'klaar:', seen, 'gezien,', out.size, 'goed'); return [...out.values()]; }
    const u = new URL(next, url);
    if (u.origin !== 'https://api.pdok.nl') throw new Error('vreemde vervolglink');
    url = u.href;
  }
  throw new Error('lijst niet compleet');
}
export const getBgt = (opt, now = new Date()) => getPdok('bak', { plus_type: 'afvalbak' }, fromBgt, opt, now);
// De BGT kent ook openbare toiletten, als straatmeubilair.
export function fromBgtToilet(f, now = new Date()) {
  const b = fromBgt({ ...f, properties: { ...f.properties, plus_type: f.properties?.plus_type === 'openbaar toilet' ? 'afvalbak' : '' } }, now);
  return b && { ...b, id: b.key.slice(4) };
}
export const getBgtToilets = (opt, now = new Date()) => getPdok('straatmeubilair', { plus_type: 'openbaar toilet' }, fromBgtToilet, opt, now);

// ---------- samenvoegen ----------
const same = (a, b, m) => Math.abs(a.lat - b.lat) < m / 111000 && distance(a, b) <= m;
// Containers op dezelfde plek worden één bak met meer soorten, zoals ook in OpenStreetMap.
// Vindt snel wat vlakbij ligt: alles in vakjes van ongeveer 30 meter.
export function raster() {
  const m = new Map(), y = p => Math.floor(p.lat * 3600), x = p => Math.floor(p.lon * 2200);
  return {
    add(o) { const k = y(o) + '_' + x(o); if (m.has(k)) m.get(k).push(o); else m.set(k, [o]); return o; },
    near(p) { const out = [], a = y(p), b = x(p); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const l = m.get(i + '_' + j); if (l) out.push(...l); } return out; }
  };
}
export function group(list) {
  const out = [], grid = raster();
  for (const b of list) {
    const straat = b.types.includes('straat');
    const g = grid.near(b).find(o => o.types.includes('straat') === straat && o.restricted === b.restricted && same(o, b, straat ? 1 : 12));
    if (!g) { out.push(grid.add({ ...b, types: [...b.types] })); continue; }
    g.types = TYPE_IDS.filter(t => g.types.includes(t) || b.types.includes(t)); g.old = g.old && b.old;
  }
  return out;
}
// Voegt rijen toe aan de basis. Staat er al een bak van dezelfde soort vlakbij, dan telt de eerste bron.
export function merge(base, ...extras) {
  const grid = raster(), rows = [...base], ids = new Set(base.map(r => r[3]));
  for (const r of base) grid.add(unpack(r));
  for (const extra of extras) {
    const fresh = [];   // bakken uit dezelfde bron zijn geen dubbele van elkaar
    for (const row of extra) {
      const b = unpack(row), near = grid.near(b).filter(o => o.dog === b.dog && same(o, b, b.types.includes('straat') ? 15 : 25));
      const types = b.types.filter(t => !near.some(o => o.types.includes(t)));
      if (!types.length || ids.has(b.id)) continue;
      ids.add(b.id); fresh.push({ ...b, types }); rows.push([row[0], row[1], types.join(','), ...row.slice(3)]);
    }
    fresh.forEach(grid.add);
  }
  return rows;
}
export const toRows = list => group(list).map(pack);

// Een nieuwe lijst die ineens veel kleiner is, vertrouwen we pas als de oude lijst meer dan 60 dagen oud is.
export function shrunk(count, old, now = new Date()) {
  return !!old?.count && count < old.count * .7 && now - new Date(old.date) < 60 * 864e5;
}
