// Maakt de lijst voor heel Nederland: data/index.json en één bestand per vakje in data/v/.
// OpenStreetMap komt uit het Nederland-bestand van Geofabrik (scripts/osm.sh), de rest van open overheidsbronnen.
// In de map werk/ bewaren we per bron de laatste goede lijst. Lukt een bron niet, dan gebruiken we die.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import '../js/bakken.js';
import { getHeemstede, getBgt, getBgtToilets, merge, toRows, shrunk } from './bronnen.mjs';
import * as plek from './plekken.mjs';
import { GEMEENTEN, haal } from './gemeenten.mjs';

const headers = { 'User-Agent': 'Binloo/4 (wekelijkse bouw van een statische website)', Accept: 'application/json' };
const DAG = 864e5, warn = t => console.log('::warning::' + t);

// GeoJSON-regel van osmium -> element zoals onze lezers het kennen. Een vlak krijgt het midden als plek.
export function element(line) {
  const f = JSON.parse(line.replace(/^\x1e/, '')), m = /^([nwa])(\d+)$/.exec(f.id); if (!m || !f.geometry) return null;
  const n = +m[2], [type, id] = m[1] === 'n' ? ['node', n] : m[1] === 'w' ? ['way', n] : n % 2 ? ['relation', (n - 1) / 2] : ['way', n / 2];
  let w = 1e9, s = 1e9, e = -1e9, t = -1e9; const walk = c => { if (typeof c[0] === 'number') { w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); t = Math.max(t, c[1]); } else c.forEach(walk); }; walk(f.geometry.coordinates);
  return { type, id, lat: (s + t) / 2, lon: (w + e) / 2, tags: f.properties || {} };
}
export async function readOsm(lines) {
  const bins = new Map(), places = new Map(), extra = new Map();
  for await (const line of lines) {
    if (line.length < 5) continue; const e = element(line); if (!e) continue;
    const b = PB.fromOsm(e); if (b) bins.set(b.key, PB.pack(b));
    if (!b && e.type === 'node' && e.tags.bin === 'yes' && !/^(private|no)$/.test(e.tags.access || '')) extra.set(e.id, [+e.lat.toFixed(6), +e.lon.toFixed(6), 'straat', 'node/' + e.id, 0, 0]);   // bankje of bushalte met een bak erbij
    const p = plek.fromOsm(e); if (p) places.set(p[3], p);
  }
  return { bins: PB.clean([...bins.values()], 1e7), places: [...places.values()], extra: PB.clean([...extra.values()], 1e7) };
}

// Haalt een bron op, of pakt de bewaarde lijst als die nog vers is of als ophalen mislukt.
async function source(name, minimum, get, { dir, now, fresh = 6 }) {
  const file = `${dir}/${name}.json`, size = d => d.rows.length; let old = null;
  try { old = JSON.parse(await readFile(file, 'utf8')); } catch { /* nog niets */ }
  if (old && now - new Date(old.at) < fresh * DAG) { console.log(`${name}: bewaarde lijst van ${old.at.slice(0, 10)}, ${size(old)}`); return old; }
  try {
    const d = { at: now.toISOString(), date: now.toISOString(), ...await get() };
    if (size(d) < minimum) throw new Error('te weinig: ' + size(d));
    if (shrunk(size(d), old && { count: size(old), date: old.at }, now)) throw new Error(`verdacht weinig: ${size(d)}, eerst ${size(old)}`);
    await writeFile(file, JSON.stringify(d)); console.log(`${name}: nieuw, ${size(d)}`); return d;
  } catch (e) { warn(`${name} ophalen mislukt: ${e.message}. ${old ? 'Oude lijst gehouden.' : 'Geen oude lijst.'}`); return old; }
}

export function split(bins, places) {
  const cells = {}, add = (r, k) => ((cells[PB.vakVan({ lat: r[0], lon: r[1] })] ||= { b: [], p: [] })[k].push(r));
  bins.forEach(r => add(r, 'b')); places.forEach(r => add(r, 'p'));
  const counts = {}, total = PB.TEL.map(() => 0);
  for (const [k, c] of Object.entries(cells)) {
    const n = Object.fromEntries(PB.TEL.map(t => [t, 0]));
    for (const r of c.b) { if (r[4]) continue; if (r[5]) { n.hond++; continue; } n.alles++; for (const t of r[2].split(',')) n[t]++; }
    for (const r of c.p) for (const t of r[2].split(',')) { n[t]++; if (t === 'wc' && r[4].a !== 'customers') n.wcvrij++; }
    counts[k] = PB.TEL.map(t => n[t]); counts[k].forEach((x, i) => { total[i] += x; });
  }
  return { cells, counts, total };
}

export async function build({ dir = 'werk', osm, now = new Date(), min = { osm: 20000, bgt: 20000, heemstede: 100, wc: 1 }, wait = 5000, gemeenten = GEMEENTEN } = {}) {
  const opt = { headers, wait, tries: 5 }, o = { dir, now }; await mkdir(dir, { recursive: true });
  const main = await source('osm3', min.osm, osm, o) || await source('osm2', min.osm, osm, o);   // de tweede is de lijst van voor een verandering in plekken.mjs
  if (!main) throw new Error('Geen OpenStreetMap-lijst. We stoppen, dan blijft de live site zoals hij is.');
  const heem = await source('heemstede', min.heemstede, async () => ({ rows: toRows(await getHeemstede(opt)) }), o);
  const bgt = await source('bgt', min.bgt, async () => ({ rows: toRows(await getBgt(opt, now)) }), o);
  const wc = await source('bgt-wc', min.wc, async () => ({ rows: (await getBgtToilets(opt, now)).map(b => [+b.lat.toFixed(6), +b.lon.toFixed(6), 'wc', b.id, { j: b.year || undefined, o: b.old ? 1 : undefined }]) }), o);
  const lokaal = []; for (const g of gemeenten) {
    const d = await source('g-' + g.id, g.n * .6, async () => { const { bins, places } = await haal(g, { ...opt, tries: 3 }, now); return { rows: toRows(bins).concat(places), bins: toRows(bins), places }; }, o);
    if (d) lokaal.push({ ...d, g });
  }
  const bins = merge(main.rows, heem?.rows || [], bgt?.rows || [], ...lokaal.map(d => d.bins), main.extra || []), places = plek.merge([...main.places, ...(wc?.rows || []), ...lokaal.flatMap(d => d.places)]);
  const wrong = bins.filter(r => !r[2].split(',').every(t => PB.TYPES[t])); if (wrong.length) throw new Error('Verkeerde soort: ' + JSON.stringify(wrong.slice(0, 3)));
  const by = {}; for (const r of bins) { const s = PB.unpack(r).source; by[s] = (by[s] || 0) + 1; }
  const wcs = places.filter(r => r[2].includes('wc')), dates = { osm: main.date, heemstede: heem?.date, bgt: bgt?.date, gemeente: lokaal[0]?.date }, wie = [...new Set(lokaal.map(d => d.g.wie))].join(', ');
  const sources = Object.keys(by).map(id => { const { name, credit, licence, url } = PB.SOURCES[id]; return { id, name, credit, licence, url, date: dates[id], count: by[id], ...(id === 'gemeente' && { wie }) }; });
  const { cells, counts, total } = split(bins, places);
  console.log('Totaal bakken:', bins.length, JSON.stringify(by), '| toiletten:', wcs.length, 'waarvan BGT', wcs.filter(r => r[3].startsWith('bgt/')).length, 'in een gebouw', wcs.filter(r => r[4].v).length, 'klanten', wcs.filter(r => r[4].a === 'customers').length, '| vakjes:', Object.keys(cells).length);
  console.log('Per soort:', PB.TEL.map((t, i) => t + ' ' + total[i]).join(', '));
  return { index: { date: main.date, v: now.toISOString().slice(0, 10), sources, total, cells: counts }, cells };
}
export async function save({ index, cells }, out = 'data') {
  await rm(out, { recursive: true, force: true }); await mkdir(out + '/v', { recursive: true }); let big = 0;
  for (const [k, c] of Object.entries(cells)) { const s = JSON.stringify(c); big = Math.max(big, s.length); await writeFile(`${out}/v/${k}.json`, s); }
  const s = JSON.stringify(index); await writeFile(out + '/index.json', s); console.log(`index ${Math.round(s.length / 1000)} kB, grootste vakje ${Math.round(big / 1000)} kB`);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const file = process.argv[2] || 'werk/osm.geojsonseq';
    await save(await build({ osm: async () => {
      if (!existsSync(file)) throw new Error(file + ' ontbreekt');
      const { bins, places, extra } = await readOsm(createInterface({ input: createReadStream(file), crlfDelay: Infinity }));
      let date; try { date = (await readFile('werk/osm-datum.txt', 'utf8')).trim(); } catch { /* onbekend */ }
      return { rows: bins, places, extra, ...(date && !isNaN(new Date(date)) && { date }) };
    } }));
  } catch (e) { console.log('::error::' + e.message); process.exit(1); }
}
