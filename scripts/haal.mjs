// Maakt de lijst voor Nederland, België, Duitsland, het VK en Madeira: data/gebied.json (overzicht), data/t/ (aantallen), data/v/ (de plekken per vakje) en data/p/ (plaatsnamen).
// data/index.json is het oude overzicht van alleen Nederland, voor telefoons die nog de vorige versie hebben.
// OpenStreetMap komt uit de landbestanden van Geofabrik (scripts/osm.sh), de rest van open overheidsbronnen.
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
import { plaatsen, uitRegel } from './plaatsen.mjs';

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
const LANDEN = [['pt', 40], ['be', 2500], ['gb', 12000], ['de', 40000]];   // en hoeveel er minstens in moeten zitten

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
    for (const r of c.p) for (const t of r[2].split(',')) { n[t]++;
      if (t === 'wc' && !PB.open(r).restricted) n.wcvrij++; }
    counts[k] = PB.TEL.map(t => n[t]); counts[k].forEach((x, i) => { total[i] += x; });
  }
  // Per hok van 5 bij 5: de aantallen, en twee getallen van 25 bits die zeggen in welke vakjes een toilet of water staat.
  const hok = {}, tel = {}; for (const [k, n] of Object.entries(counts)) {
    const h = hok[PB.hokVan(k)] ||= [0, 0, 0, 0, 0]; n.forEach((x, i) => { h[i] += x; }); if (n[0]) h[3] |= 1 << PB.bitVan(k); if (n[2]) h[4] |= 1 << PB.bitVan(k);
    (tel[PB.blokVan(k)] ||= { cells: {} }).cells[k] = n;
  }
  return { cells, counts, total, hok, tel };
}

export async function build({ dir = 'werk', osm, now = new Date(), min = { osm: 5000, wc: 1 }, wait = 5000, gemeenten = GEMEENTEN, adressen = true, landen = [] } = {}) {
  const opt = { headers, wait, tries: 5 }, o = { dir, now }; await mkdir(dir, { recursive: true });
  const main = await source('osm8', min.osm, osm, o) || await source('osm7', min.osm, osm, o);   // de tweede is de lijst van voor een verandering in plekken.mjs
  if (!main) throw new Error('Geen OpenStreetMap-lijst. We stoppen, dan blijft de live site zoals hij is.');
  const over = []; for (const l of landen) {
    const d = await source('osm-' + l.z, l.min, l.get, o); if (!d) throw new Error(`Geen lijst voor ${l.z}. We stoppen, dan blijft de live site zoals hij is.`);   // anders zou een heel land ineens weg zijn
    for (const r of d.rows) r[4].z = l.z; over.push({ ...l, ...d });
  }
  const wc = await source('bgt-wc', min.wc, async () => ({ rows: await getBgtToilets(opt, now) }), o), lokaal = [];
  for (const g of gemeenten) { const d = await source('w-' + g.id, g.n * .6, async () => ({ rows: await haal(g, { ...opt, tries: 3 }) }), o); if (d) lokaal.push({ ...d, g }); }
  const eens = new Map(); for (const r of [...main.rows, ...over.flatMap(d => d.rows)]) if (!eens.has(r[3])) eens.set(r[3], r);   // plekken op de grens staan in twee landen
  const rows = plek.merge([...eens.values(), ...(wc?.rows || []), ...lokaal.flatMap(d => d.rows)]);
  if (adressen) await straten(rows.filter(r => !r[4].z), { dir, headers });
  const wrong = rows.filter(r => PB.clean([r]).length !== 1); if (wrong.length) throw new Error('Verkeerde rij: ' + JSON.stringify(wrong.slice(0, 3)));
  const by = {}; for (const r of rows) { const s = PB.open(r).source; by[s] = (by[s] || 0) + 1; }
  const dates = { osm: main.date, bgt: wc?.date, gemeente: lokaal[0]?.date }, wie = [...new Set(lokaal.map(d => d.g.wie))].join(', ');
  const sources = Object.keys(by).map(id => { const { name, credit, licence, url } = PB.SOURCES[id]; return { id, name, credit, licence, url, date: dates[id], count: by[id], ...(id === 'gemeente' && { wie }) }; });
  const { cells, total, hok, tel: telling } = split(rows), nl = split(rows.filter(r => !r[4].z)), per = {}; for (const r of rows) if (r[2].includes('wc')) per[r[4].z || 'nl'] = (per[r[4].z || 'nl'] || 0) + 1;
  console.log('Toiletten per land:', JSON.stringify(per)); const wcs = rows.filter(r => r[2].includes('wc')), tel = f => wcs.filter(f).length;
  console.log('Totaal:', rows.length, JSON.stringify(by), '|', PB.TEL.map((t, i) => t + ' ' + total[i]).join(', '), '| vakjes:', Object.keys(cells).length);
  console.log('Toiletten:', Object.entries({ 'in een gebouw': r => r[4].v, klanten: r => r[4].a === 'customers', 'met tijden': r => r[4].h, 'met prijs': r => r[4].f || r[4].c, 'voor wie': r => r[4].x, 'alleen heren': r => r[4].x === 'm', 'alleen dames': r => r[4].x === 'v', rolstoel: r => r[4].w, verschoontafel: r => r[4].l }).map(([k, f]) => `${k} ${tel(f)}`).join(', '));
  const kop = { date: main.date, v: now.toISOString().slice(0, 10), tel: PB.TEL, sources };
  return { gebied: { ...kop, total, landen: per, hok }, index: { ...kop, total: nl.total, cells: nl.counts }, cells, tel: telling, plaatsen: plaatsen(over) };
}
export async function save({ gebied, index, cells, tel, plaatsen: namen }, out = 'data') {
  await rm(out, { recursive: true, force: true }); for (const d of 'vtp') await mkdir(`${out}/${d}`, { recursive: true }); let big = 0, bigP = 0;
  for (const [k, c] of Object.entries(cells)) { const s = JSON.stringify(c); big = Math.max(big, s.length); await writeFile(`${out}/v/${k}.json`, s); }
  for (const [k, c] of Object.entries(tel)) await writeFile(`${out}/t/${k}.json`, JSON.stringify(c));
  for (const [k, p] of Object.entries(namen)) { const s = JSON.stringify({ p }); bigP = Math.max(bigP, s.length); await writeFile(`${out}/p/${k}.json`, s); }
  await writeFile(out + '/index.json', JSON.stringify(index)); const s = JSON.stringify(gebied); await writeFile(out + '/gebied.json', s); console.log(`plaatsen: ${Object.values(namen).reduce((n, p) => n + p.length, 0)}, grootste bestand ${Math.round(bigP / 1000)} kB | overzicht ${Math.round(s.length / 1000)} kB, grootste vakje ${Math.round(big / 1000)} kB`);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const regels = f => createInterface({ input: createReadStream(f), crlfDelay: Infinity });
    const lees = (z, namen) => async () => {
      const file = `werk/${z}.geojsonseq`; if (!existsSync(file)) throw new Error(file + ' ontbreekt');
      const rows = await readOsm(regels(file)); let date; try { date = (await readFile(`werk/${z}-datum.txt`, 'utf8')).trim(); } catch { /* onbekend */ }
      const plaats = []; if (namen) for await (const l of regels(`werk/${z}-plaatsen.geojsonseq`)) { const p = l.length > 4 && uitRegel(l); if (p) plaats.push(p); }
      return { rows, ...(namen && { plaats }), ...(date && !isNaN(new Date(date)) && { date }) };
    };
    await save(await build({ osm: lees('nl'), landen: LANDEN.map(([z, min]) => ({ z, min, get: lees(z, true) })) }));
  } catch (e) { console.log('::error::' + e.message); process.exit(1); }
}
