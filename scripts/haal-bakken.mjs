// Haalt alle bakken op en schrijft data/bakken.json. Lukt een bron niet, dan blijven de bakken uit die bron staan zoals ze op de live site staan.
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import '../js/bakken.js';
import { getJson, getHeemstede, getBgt, merge, toRows, shrunk } from './bronnen.mjs';

const MINIMUM = 500, headers = { 'User-Agent': 'PrullenbakZoeker/3 (wekelijkse bouw van een statische website)', Accept: 'application/json' };
const warn = t => console.log('::warning::' + t);
const EXTRA = [{ id: 'heemstede', get: getHeemstede, minimum: 100 }, { id: 'bgt', get: getBgt, minimum: 1 }];

export async function build({ siteUrl, rounds = 4, wait = 30000, small = 5000, now = new Date() } = {}) {
  // 1. De lijst die nu live staat: om mee te vergelijken en als reserve.
  let old = null, oldLost = '';
  if (siteUrl) {
    try {
      const d = await getJson(siteUrl.replace(/\/?$/, '/') + 'data/bakken.json?t=' + now.getTime(), { wait: small });
      if (Array.isArray(d.bins) && d.bins.length >= MINIMUM) old = d; else warn('De oude lijst is onbruikbaar.');
    } catch (e) { if (e.status !== 404) oldLost = e.message; warn('Geen oude lijst: ' + e.message); }
  }
  const oldRows = id => (old?.bins || []).filter(r => PB.unpack(r).source === id);
  const oldInfo = id => old?.sources?.find(s => s.id === id) || (id === 'osm' && old ? { count: oldRows('osm').length, date: old.date } : null);
  const sources = [], credit = id => { const { name, credit, licence, url } = PB.SOURCES[id]; return { id, name, credit, licence, url }; };

  // 2. OpenStreetMap.
  let osm, date;
  const was = oldInfo('osm');
  try {
    const d = await PB.download(MINIMUM, {
      servers: [...PB.SERVERS, 'https://overpass-api.de/api/interpreter'], headers, rounds, wait, log: warn,
      check(n) {
        if (shrunk(n.bins.length, was, now)) throw new Error(`verdacht weinig bakken: ${n.bins.length}, eerst ${was.count}`);
        if (was && new Date(was.date) - new Date(n.date) > 2 * 864e5) throw new Error('ouder dan onze eigen lijst: ' + n.date);
        if (now - new Date(n.date) > 30 * 864e5) throw new Error('server loopt achter: ' + n.date);
      }
    });
    osm = d.bins; date = d.date; console.log('OpenStreetMap nieuw opgehaald:', osm.length);
  } catch (e) {
    warn('OpenStreetMap ophalen mislukt: ' + e.message);
    osm = oldRows('osm'); date = was?.date;
    if (osm.length < MINIMUM) {
      if (oldLost) throw new Error('OpenStreetMap en de oude lijst zijn allebei onbereikbaar. We stoppen, dan blijft de live site zoals hij is.');
      warn('Geen lijst. De website haalt de bakken dan zelf op.'); return null;
    }
    console.log('Oude OpenStreetMap-bakken gehouden:', osm.length);
  }
  sources.push({ ...credit('osm'), date, count: osm.length });

  // 3. Extra bronnen. Een fout hier houdt de rest nooit tegen.
  const lists = [];
  for (const { id, get, minimum } of EXTRA) {
    const before = oldInfo(id);
    let rows, info;
    try {
      rows = toRows(await get({ headers, wait: small }));
      if (rows.length < minimum) throw new Error('te weinig bakken: ' + rows.length);
      if (shrunk(rows.length, before && { ...before, count: before.found }, now)) throw new Error(`verdacht weinig bakken: ${rows.length}, eerst ${before.found}`);
      info = { date: now.toISOString(), found: rows.length };
      console.log(`${id} nieuw opgehaald:`, rows.length);
    } catch (e) {
      rows = oldRows(id); info = { date: before?.date, found: before?.found };
      warn(`${id} ophalen mislukt: ${e.message}. Oude bakken gehouden: ${rows.length}`);
    }
    lists.push(rows); if (rows.length) sources.push({ ...credit(id), ...info });
  }

  // 4. Samenvoegen en nog één keer controleren.
  const bins = merge(osm, ...lists);
  const wrong = bins.filter(r => !(r[0] > PB.AREA.south - .01 && r[0] < PB.AREA.north + .01 && r[1] > PB.AREA.west - .01 && r[1] < PB.AREA.east + .01) || !r[2].split(',').every(t => PB.TYPES[t]));
  if (wrong.length) throw new Error('Verkeerde plek of soort: ' + JSON.stringify(wrong.slice(0, 3)));
  for (const s of sources) s.count = bins.filter(r => PB.unpack(r).source === s.id).length;
  console.log('Totaal:', bins.length, sources.map(s => `${s.id} ${s.count}`).join(', '));
  return { date, bins, sources: sources.filter(s => s.count) };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const data = await build({ siteUrl: process.env.SITE_URL });
    if (data) { await mkdir('data', { recursive: true }); await writeFile('data/bakken.json', JSON.stringify(data)); }
  } catch (e) { console.log('::error::' + e.message); process.exit(1); }
}
