// Maakt de lijst voor heel Nederland: data/index.json en één bestand per vakje in data/v/.
// OpenStreetMap komt uit het Nederland-bestand van Geofabrik (scripts/osm.sh), de rest van open overheidsbronnen.
// In de map werk/ bewaren we per bron de laatste goede lijst. Lukt een bron niet, dan gebruiken we die.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import '../js/basis.js';
import { getBgtToilets, shrunk } from './bronnen.mjs';
import * as plek from './plekken.mjs';
import { GEMEENTEN, haal } from './gemeenten.mjs';
import { straten } from './straten.mjs';

const headers = { 'User-Agent': 'Pinloo/5 (wekelijkse bouw van een statische website)', Accept: 'application/json' };
const DAG = 864e5, warn = t => console.log('::warning::' + t);

// GeoJSON-regel van osmium -> element zoals onze lezers het kennen. Een vlak krijgt het midden als plek.
export function element(line) {
  const f = JSON.parse(line.replace(/^\x1e/, '')), m = /^([nwa])(\d+)$/.exec(f.id); if (!m || !f.geometry) return null;
  const n = +m[2], [type, id] = m[1] === 'n' ? ['node', n] : m[1] === 'w' ? ['way', n] : n % 2 ? ['relation', (n - 1) / 2] : ['way', n / 2];
  let w = 1e9, s = 1e9, e = -1e9, t = -1e9; const walk = c => { if (typeof c[0] === 'number') { w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); t = Math.max(t, c[1]); } else c.forEach(walk); }; walk(f.geometry.coordinates);
  return { type, id, lat: (s + t) / 2, lon: (w + e) / 2, tags: f.properties || {} };
}
export async function readOsm(lines) {
  const out = new Map();
  for await (const line of lines) { if (line.length < 5) continue; const e = element(line), p = e && plek.fromOsm(e); if (p) out.set(p[3], p); }
  return PB.clean([...out.values()], 1e7);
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

export function split(rows) {
  const cells = {}; for (const r of rows) (cells[PB.vakVan({ lat: r[0], lon: r[1] })] ||= { p: [] }).p.push(r);
  const counts = {}, total = PB.TEL.map(() => 0);
  for (const [k, c] of Object.entries(cells)) {
    const n = Object.fromEntries(PB.TEL.map(t => [t, 0]));
    for (const r of c.p) if (r[4].k !== 2) for (const t of r[2].split(',')) { n[t]++;   // cafés en restaurants tellen niet mee
      if (t === 'wc' && !PB.open(r).restricted) n.wcvrij++; }
    counts[k] = PB.TEL.map(t => n[t]); counts[k].forEach((x, i) => { total[i] += x; });
  }
  return { cells, counts, total };
}

export async function build({ dir = 'werk', osm, now = new Date(), min = { osm: 5000, wc: 1 }, wait = 5000, gemeenten = GEMEENTEN, adressen = true } = {}) {
  const opt = { headers, wait, tries: 5 }, o = { dir, now }; await mkdir(dir, { recursive: true });
  const main = await source('osm7', min.osm, osm, o) || await source('osm6', min.osm, osm, o);   // de tweede is de lijst van voor een verandering in plekken.mjs
  if (!main) throw new Error('Geen OpenStreetMap-lijst. We stoppen, dan blijft de live site zoals hij is.');
  const wc = await source('bgt-wc', min.wc, async () => ({ rows: await getBgtToilets(opt, now) }), o), lokaal = [];
  for (const g of gemeenten) { const d = await source('w-' + g.id, g.n * .6, async () => ({ rows: await haal(g, { ...opt, tries: 3 }) }), o); if (d) lokaal.push({ ...d, g }); }
  const rows = plek.merge([...main.rows, ...(wc?.rows || []), ...lokaal.flatMap(d => d.rows)]);
  if (adressen) await straten(rows, { dir, headers });
  const wrong = rows.filter(r => PB.clean([r]).length !== 1); if (wrong.length) throw new Error('Verkeerde rij: ' + JSON.stringify(wrong.slice(0, 3)));
  const by = {}; for (const r of rows) { const s = PB.open(r).source; by[s] = (by[s] || 0) + 1; }
  const dates = { osm: main.date, bgt: wc?.date, gemeente: lokaal[0]?.date }, wie = [...new Set(lokaal.map(d => d.g.wie))].join(', ');
  const sources = Object.keys(by).map(id => { const { name, credit, licence, url } = PB.SOURCES[id]; return { id, name, credit, licence, url, date: dates[id], count: by[id], ...(id === 'gemeente' && { wie }) }; });
  const { cells, counts, total } = split(rows), wcs = rows.filter(r => r[2].includes('wc')), tel = f => wcs.filter(f).length;
  console.log('Totaal:', rows.length, JSON.stringify(by), '|', PB.TEL.map((t, i) => t + ' ' + total[i]).join(', '), '| vakjes:', Object.keys(cells).length);
  console.log('Toiletten:', Object.entries({ 'in een gebouw': r => r[4].v, klanten: r => r[4].a === 'customers', 'niet nagekeken': r => r[4].k === 1, 'cafés en restaurants': r => r[4].k === 2, 'met tijden': r => r[4].h, 'met prijs': r => r[4].f || r[4].c, 'voor wie': r => r[4].x, 'alleen heren': r => r[4].x === 'm', 'alleen dames': r => r[4].x === 'v', rolstoel: r => r[4].w, verschoontafel: r => r[4].l }).map(([k, f]) => `${k} ${tel(f)}`).join(', '));
  return { index: { date: main.date, v: now.toISOString().slice(0, 10), tel: PB.TEL, sources, total, cells: counts }, cells };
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
      const rows = await readOsm(createInterface({ input: createReadStream(file), crlfDelay: Infinity }));
      let date; try { date = (await readFile('werk/osm-datum.txt', 'utf8')).trim(); } catch { /* onbekend */ }
      return { rows, ...(date && !isNaN(new Date(date)) && { date }) };
    } }));
  } catch (e) { console.log('::error::' + e.message); process.exit(1); }
}
