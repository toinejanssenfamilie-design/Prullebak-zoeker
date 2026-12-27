// Test zonder internet: node scripts/test-data.mjs     Alle voorbeelden zijn verzonnen testgevallen.
import assert from 'node:assert/strict';
import { fromBgtToilet, shrunk } from './bronnen.mjs';
import { build, element, readOsm, split } from './haal.mjs';
import { fromOsm, merge } from './plekken.mjs';
import { lees as adres } from './straten.mjs';
import { GEMEENTEN, dagtijden, lees, weektijden, brits, berlijn, munchen } from './gemeenten.mjs';
import { plaatsen, uitRegel } from './plaatsen.mjs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const now = new Date('2026-12-23T12:00:00Z');
const ok = (name, f) => Promise.resolve().then(f).then(() => console.log('OK  ', name), e => { console.log('FOUT', name, e.message); process.exitCode = 1; });
const g = (id, lon, lat, tijdstip_registratie, eind_registratie = null, plus_type = 'openbaar toilet') => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: { lokaal_id: id, plus_type, status: 'bestaand', relatieve_hoogteligging: 0, tijdstip_registratie, eind_registratie } });
const toilet = (tags, id = 1, lat = 52.1, lon = 5.1) => fromOsm({ type: 'node', id, lat, lon, tags }), weet = t => toilet(t)?.[4];

await ok('BGT: alleen toiletten die nog gelden, met jaar', () => {
  assert.deepEqual(fromBgtToilet(g('a', 4.6, 52.4, '2015-08-19T12:40:10Z'), now)[4], { j: 2015, o: 1 }); assert.equal(fromBgtToilet(g('a', 4.6, 52.4, '2025-01-01T00:00:00Z'), now)[4].o, undefined);
  assert.equal(fromBgtToilet(g('a', 4.6, 52.4, '2015-01-01T00:00:00Z', '2022-01-01T00:00:00Z'), now), null); assert.equal(fromBgtToilet(g('a', 4.6, 52.4, '2015-01-01T00:00:00Z', null, 'bank'), now), null);
  assert.match(fromBgtToilet(g('a', 4.6, 52.4, '2025-01-01T00:00:00Z'), now)[3], /^bgt\/\d+$/);
});
await ok('krimp', () => { const old = { count: 1000, date: '2026-12-20' }; assert.equal(shrunk(600, old, now), true); assert.equal(shrunk(800, old, now), false); assert.equal(shrunk(600, { count: 1000, date: '2026-09-01' }, now), false); assert.equal(shrunk(1, null, now), false); });
await ok('toiletten: los, in een gebouw, voor klanten, privé', () => {
  assert.deepEqual(weet({ amenity: 'toilets', fee: 'no' }), { f: 'no' }); assert.equal(toilet({ amenity: 'toilets', access: 'private' }), null); assert.equal(weet({ amenity: 'toilets', access: 'customers' }).a, 'customers');
  assert.deepEqual(weet({ amenity: 'library', toilets: 'yes', name: 'Bieb', wheelchair: 'yes' }), { n: 'Bieb', v: 1 }); assert.equal(weet({ amenity: 'restaurant', toilets: 'yes', name: 'Eten' }).a, 'customers');
  assert.equal(weet({ amenity: 'cafe', toilets: 'yes', 'toilets:access': 'yes', name: 'Koffie' }).a, undefined); assert.equal(weet({ shop: 'books', toilets: 'customers', name: 'Boek' }).a, 'customers'); assert.equal(toilet({ amenity: 'school', toilets: 'yes', name: 'School' }), null);
  assert.equal(weet({ amenity: 'cafe', 'toilets:wheelchair': 'yes' }).a, 'customers'); assert.equal(toilet({ amenity: 'cafe', 'toilets:wheelchair': 'no' }), null); assert.equal(toilet({ shop: 'shoes', name: 'X', 'toilets:wheelchair': 'yes' }), null); assert.equal(toilet({ amenity: 'toilets', disused: 'yes' }), null);
});
await ok('toiletten: voor wie, prijs, tijden en verschoontafel', () => {
  assert.equal(weet({ amenity: 'toilets', male: 'yes' }).x, 'm'); assert.equal(weet({ amenity: 'toilets', female: 'yes' }).x, 'v'); assert.equal(weet({ amenity: 'toilets', male: 'yes', female: 'yes' }).x, 'b'); assert.equal(weet({ amenity: 'toilets', unisex: 'yes' }).x, 'b');
  assert.deepEqual(weet({ amenity: 'toilets', 'toilets:position': 'urinal' }), { x: 'm', u: 1 }); assert.equal(weet({ amenity: 'toilets', 'toilets:position': 'urinal;seated' }).x, undefined); assert.equal(weet({ amenity: 'toilets' }).x, undefined);
  assert.deepEqual(weet({ amenity: 'toilets', charge: '0.70 EUR' }), { f: 'yes', c: '0.70 EUR' }); assert.equal(weet({ amenity: 'toilets', fee: 'no', charge: '0.70' }).c, undefined); assert.equal(weet({ amenity: 'library', toilets: 'yes', name: 'B', fee: 'yes' }).f, undefined);
  assert.equal(weet({ amenity: 'cafe', toilets: 'yes', name: 'C', opening_hours: 'Mo-Su 08:00-22:00', 'toilets:opening_hours': '24/7' }).h, '24/7'); assert.equal(weet({ amenity: 'toilets', changing_table: 'yes' }).l, 1); assert.equal(weet({ amenity: 'toilets', changing_table: 'no' }).l, undefined);
});
await ok('geen gok: alleen een toilet als een bron zegt dat het er is', () => {
  for (const t of [{ amenity: 'fast_food', brand: "McDonald's", name: "McDonald's" }, { shop: 'department_store', name: 'HEMA' }, { amenity: 'library', name: 'Bieb' }, { amenity: 'fuel', name: 'Shell', shop: 'convenience' }, { shop: 'mall', name: 'Spaarneboog' }, { amenity: 'cafe', name: 'Koffie' }, { amenity: 'hospital', name: 'Gasthuis' }]) assert.equal(toilet(t), null, JSON.stringify(t));
  assert.equal(toilet({ amenity: 'cafe', name: 'Koffie', toilets: 'yes' })[2], 'wc'); assert.equal(toilet({ shop: 'mall', name: 'Hal', 'toilets:access': 'customers' })?.[4].a ?? 'customers', 'customers');
  assert.equal(PB.clean([[52.1, 5.1, 'wc', 'node/1', { k: 1 }], [52.1, 5.1, 'wc', 'node/2', { g: 1 }], [52.1, 5.1, 'wc', 'bgt/3', { o: 1 }], [52.1, 5.1, 'wc', 'node/4', {}]]).length, 1); assert.equal(merge([[52.1, 5.1, 'wc', 'node/2', { g: 1 }]]).length, 0);
});
await ok('water', () => { assert.equal(toilet({ amenity: 'drinking_water' })[2], 'water'); assert.equal(toilet({ man_made: 'water_tap' }), null); assert.equal(toilet({ amenity: 'fountain', drinking_water: 'yes' })[2], 'water'); });
await ok('samenvoegen: dubbele weg, en wat de gemeente weet gaat mee', () => {
  const a = toilet({ amenity: 'toilets' }), b = toilet({ amenity: 'library', toilets: 'yes', name: 'Bieb' }, 2, 52.1001), c = [52.1002, 5.1, 'wc', 'bgt/9', { o: 1 }], d = [52.1001, 5.1, 'wc', 'gemeente/5', { f: 'yes', c: '0.50', h: '24/7', x: 'm', u: 1 }];
  const uit = merge([c, d, b, a]); assert.deepEqual(uit.map(r => r[3]), ['node/1']); assert.deepEqual(uit[0][4], { f: 'yes', c: '0.50', h: '24/7', x: 'm', u: 1 }); assert.equal(merge([c]).length, 0); assert.equal(merge([a, toilet({ amenity: 'toilets' }, 9, 52.1001)]).length, 2);
});
await ok('osmium-regels: punt, vlak en relatie', () => {
  const vlak = id => JSON.stringify({ id, geometry: { type: 'Polygon', coordinates: [[[5, 52], [5.2, 52], [5.2, 52.2], [5, 52]]] }, properties: { a: 'b' } });
  assert.deepEqual(element('\x1e' + vlak('a10')), { type: 'way', id: 5, lat: 52.1, lon: 5.1, tags: { a: 'b' } }); assert.equal(element(vlak('a11')).type, 'relation'); assert.equal(element(vlak('w7')).id, 7);
});
await ok('osmium-lijst lezen', async () => { const r = await readOsm([JSON.stringify({ id: 'n5', geometry: { type: 'Point', coordinates: [5, 52] }, properties: { amenity: 'toilets' } }), JSON.stringify({ id: 'n6', geometry: { type: 'Point', coordinates: [5, 52] }, properties: { amenity: 'waste_basket' } }), '']); assert.deepEqual(r, [[52, 5, 'wc', 'node/5', {}]]); });
await ok('vakjes: alles komt precies één keer terug en de telling klopt', () => {
  const rows = Array.from({ length: 500 }, (_, i) => [50.8 + (i * 37 % 270) / 100, 3.5 + (i * 53 % 360) / 100, i % 5 ? 'wc' : 'water', 'node/' + i, i % 5 === 1 ? { a: 'customers' } : {}]), { cells, counts, total } = split(rows);
  assert.equal(Object.values(cells).reduce((s, c) => s + c.p.length, 0), 500);
  for (const [k, c] of Object.entries(cells)) for (const r of c.p) { const v = PB.vakRand(k); assert.ok(r[0] >= v.south - 1e-6 && r[0] < v.north + 1e-6 && r[1] >= v.west - 1e-6 && r[1] < v.east + 1e-6, k + ' ' + r); }
  assert.deepEqual(total, [400, 300, 100]); assert.equal(Object.keys(counts).length, Object.keys(cells).length);
});
await ok('slechte rijen vallen weg', () => { assert.equal(PB.clean([[52, 5, 'wc', 'node/1', {}], [52, 5, 'straat', 'node/2', {}], ['x', 5, 'wc', 'node/3'], [52, 5, 'wc', '<b>/1'], null, [10, 5, 'wc', 'node/4']]).length, 1); });

await ok('openingstijden: nu open of niet', async () => {
  await import('../js/open.js'); const at = (s) => new Date(s), wo = '2026-12-23T', za = '2026-12-19T', zo = '2026-12-20T', kerst = '2026-12-25T';
  for (const [h, t, want] of [['24/7', wo + '03:00', true], ['Mo-Fr 08:00-18:00; Sa 10:00-17:00', wo + '08:00', true], ['Mo-Fr 08:00-18:00; Sa 10:00-17:00', wo + '18:00', false], ['Mo-Fr 08:00-18:00; Sa 10:00-17:00', za + '16:59', true], ['Mo-Fr 08:00-18:00, Sa 10:00-17:00', za + '09:00', false], ['Mo-Fr 08:00-18:00', zo + '12:00', false],
    ['Fr-Mo 10:00-12:00,13:00-15:00', zo + '12:30', false], ['Fr-Mo 10:00-12:00, 13:00-15:00', zo + '14:00', true], ['Mo-Sa 20:00-02:00', zo + '01:00', true], ['Mo-Sa 20:00-02:00', zo + '21:00', false], ['08:00-22:00; We off', wo + '12:00', false], ['Mo-Su 07:00-23:00; PH off', wo + '12:00', true], ['Mo-Su', wo + '12:00', true], ['Mo-Su 07:00-23:00; PH off', kerst + '12:00', false], ['Mo-Fr 08:00-18:00', kerst + '12:00', null], ['24/7', kerst + '12:00', true],
    ['Apr-Oct: 08:00-20:00', wo + '12:00', null], ['sunrise-sunset', wo + '12:00', null], ['Mo-Fr 08:00+', wo + '12:00', null], ['', wo + '12:00', null], ['dagelijks', wo + '12:00', null], [undefined, wo + '12:00', null]]) assert.equal(PBOpen(h, at(t)), want, h + ' ' + t);
});

await ok('gemeenten: elke lijst heeft een eigen naam en https-adres', () => { assert.equal(new Set(GEMEENTEN.map(g => g.id)).size, GEMEENTEN.length); for (const g of GEMEENTEN) { assert.match(g.arcgis || g.geojson || g.lijst, /^https:/); assert.ok(g.wie && g.n); } });
await ok('Den Haag en RIVM: tijden, prijs en kranen', () => {
  const dag = (a, b) => Object.fromEntries(['ma', 'di', 'wo', 'do', 'vr'].flatMap(d => [[d, 'Ja'], [d + '_van', a], [d + '_tot', b]]));
  const p = { name: 'Bieb', ...dag('9:00', '17.30'), za: 'Ja', za_van: '10:00', za_tot: '00:00', zo: 'Nee', kosten: '€ 0,50', miva_toilet: 'Ja', baby_verschoontafel: 'Ja' };
  assert.equal(dagtijden(p), 'Mo-Fr 09:00-17:30; Sa 10:00-24:00; Su off'); assert.equal(dagtijden({ ...p, zo: null }), undefined); assert.equal(dagtijden({ ...p, di_van: 'vroeg' }), undefined);
  const dh = GEMEENTEN.find(g => g.id === 'denhaag-binnen-wc'), k = dh.kies(p); assert.deepEqual([k.f, k.c, k.w, k.l, k.v], ['yes', '0.50 EUR', 'yes', 1, 1]);
  assert.equal(dh.kies({ ...p, kosten: '€ 0,00 voor klanten; € 0,50 voor anderen' }).f, undefined); assert.equal(dh.kies({ ...p, kosten: '€ 0,00' }).f, 'no'); assert.equal(dh.kies({ ...p, opmerking: 'Wordt gebouwd' }), null);
  const w = lees(GEMEENTEN.find(g => g.id === 'rivm-water'), [{ p: { beschrijvi: 'Watertap nabij Markt 11, Maastricht.', type: 'Regulier, 24-7 open' }, lat: 50.85, lon: 5.69 }, { p: { type: 'Storing' }, lat: 50.86, lon: 5.69 }, { p: { beschrijvi: 'Watertappunt', type: '' }, lat: 50.87, lon: 5.69 }]);
  assert.equal(w.length, 2); assert.equal(w[0][2], 'water'); assert.equal(w[0][4].n, 'Nabij Markt 11, Maastricht'); assert.equal(w[1][4].n, undefined); assert.equal(PB.clean(w).length, 2);
  assert.equal(merge([[50.8502, 5.69, 'water', 'node/1', {}], ...w]).length, 2);   // 22 meter verder: dezelfde kraan
});
await ok('extra info: adres, website, verdieping en datum', () => {
  const i = toilet({ amenity: 'toilets', 'addr:street': 'Grote Markt', 'addr:housenumber': '2', 'addr:city': 'Haarlem', level: '-1', website: 'www.haarlem.nl/wc', operator: 'Gemeente', check_date: '2025-06-01', description: 'Achter de kerk' })[4];
  assert.deepEqual([i.p, i.e, i.t, i.b, i.m, i.d], ['Grote Markt 2, Haarlem', -1, 'https://www.haarlem.nl/wc', 'Gemeente', '2025-06-01', 'Achter de kerk']);
  const slecht = toilet({ amenity: 'toilets', website: 'javascript:alert(1)', level: '0;1', check_date: 'gisteren', description: '<b>x</b>' })[4]; assert.deepEqual([slecht.t, slecht.e, slecht.m, slecht.d], [undefined, undefined, undefined, undefined]);
  assert.equal(adres({ response: { docs: [{ straatnaam: 'Grote Markt', huis_nlt: '20', woonplaatsnaam: 'Haarlem', afstand: 5 }] } }), 'Grote Markt 20, Haarlem'); assert.equal(adres({ response: { docs: [] } }), null); assert.throws(() => adres({}));
  const w = PBOpen.week('Mo-Fr 08:00-18:00; Sa 22:00-02:00'); assert.equal(w[0].uren, '08:00 tot 18:00'); assert.equal(w[5].uren, '22:00 tot 02:00'); assert.equal(w[6].uren, '');
  assert.deepEqual(PBOpen.straks('Mo-Fr 08:00-18:00', new Date('2026-11-25T12:00')), { tot: '18:00' }); assert.deepEqual(PBOpen.straks('Mo-Fr 08:00-18:00', new Date('2026-11-25T06:00')), { om: '08:00' }); assert.deepEqual(PBOpen.straks('Mo-Su 22:00-02:00', new Date('2026-11-25T01:00')), { tot: '02:00' });
});
await ok('gemeenten: urinoir is voor heren, en een lege plek valt weg', () => {
  const r = lees(GEMEENTEN.find(g => g.id === 'haarlem-wc'), [{ p: { object: 'Toilet', type: 'Urinoir' }, lat: 52.39, lon: 4.63 }, { p: { object: 'Bank' }, lat: 52.39, lon: 4.64 }, { p: { object: 'Toilet' } }]);
  assert.equal(r.length, 1); assert.deepEqual(r[0][4], { x: 'm', u: 1 }); assert.equal(PB.clean(r).length, 1); assert.equal(PB.open(r[0]).source, 'gemeente');
});

await ok('over de grens: vakjes links van Greenwich, hokken en bits', () => {
  for (const p of [{ lat: 51.5074, lon: -0.1278 }, { lat: 55.95, lon: -3.19 }, { lat: 52.52, lon: 13.4 }, { lat: 50.85, lon: 4.35 }, { lat: 32.649, lon: -16.908 }]) {
    const k = PB.vakVan(p), r = PB.vakRand(k); assert.match(k, /^\d+_-?\d+$/); assert.ok(p.lat >= r.south && p.lat < r.north && p.lon >= r.west && p.lon < r.east, k); assert.ok(PB.inGebied(p) && !PB.inNL(p));
    const [y, x] = PB.hokVan(k).split('_').map(n => n * 5), b = PB.bitVan(k); assert.equal(`${y + (b / 5 | 0)}_${x + b % 5}`, k);
  }
  assert.ok(!PB.inGebied({ lat: 48.85, lon: 2.35 }) && !PB.inGebied({ lat: 38.72, lon: -9.14 })); for (const [lat, lon] of [[52.38, 4.63], [50.85, 5.69], [53.21, 6.56], [51.49, 3.61], [52.22, 6.89], [51.44, 5.47]]) assert.ok(PB.inNL({ lat, lon }), lat + ' ' + lon); for (const [lat, lon] of [[51.22, 4.4], [51.05, 3.72], [51.22, 6.77], [50.77, 6.08]]) assert.ok(!PB.inNL({ lat, lon }), lat + ' ' + lon);
  const s = split([[51.5, -0.12, 'wc', 'node/1', { z: 'gb' }], [51.51, -0.12, 'water', 'node/2', { z: 'gb' }], [51.62, -0.12, 'wc', 'node/3', { z: 'gb', a: 'customers' }]]); assert.equal(Object.values(s.hok).reduce((n, h) => n + h[0], 0), 2); assert.equal(Object.values(s.tel).flatMap(t => Object.values(t.cells)).reduce((n, c) => n + c[0], 0), 2);
});
await ok('over de grens: Toilet Map, Berlijn en München', () => {
  const p = { active: true, updated_at: '2024-01-01T00:00:00Z', created_at: '2015-01-01T00:00:00Z', name: 'Public Toilets', no_payment: false, payment_details: '20p', men: true, women: true, accessible: true, baby_change: true, opening_times: [...Array(5).fill(['09:00', '17:00']), [], []] };
  assert.deepEqual(brits(p), { h: 'Mo-Fr 09:00-17:00; Sa-Su off', f: 'yes', c: '0.20 GBP', w: 'yes', l: 1, x: 'b' }); assert.equal(brits({ ...p, updated_at: '2016-01-01' }), null); assert.equal(brits({ ...p, updated_at: '2025-11-23T01:57:57Z' }), null); assert.equal(brits({ ...p, active: false }), null); assert.equal(brits({ ...p, verified_at: '2026-02-02T10:00:00Z' }).m, '2026-02-02');
  assert.equal(weektijden(Array(7).fill(['00:00', '00:00'])), '24/7'); assert.equal(weektijden(Array(7).fill([])), undefined); assert.equal(weektijden([null, 'x']), undefined);
  const b = berlijn({ standort: 'WC-Center', kategorie: 'Bestand im ToiV', oeffnungszeiten: 'Mo-Sa 07:00-22:00\nSo 10:00-22:00', nutzungsentgelt: .5, barrierefrei: 'nein', wickeltisch: 'ja', kabinen: 'getrennt' }); assert.deepEqual([b.h, b.c, b.w, b.x], ['Mo-Sa 07:00-22:00; Su 10:00-22:00', '0.50 EUR', 'no', 'b']); assert.equal(PBOpen(b.h, new Date('2026-11-29T12:00')), true);
  assert.equal(munchen({ zustand: 'defekt oder nicht zugänglich' }), null); assert.equal(munchen({ oeffnungszeiten: 'Täglich 06:00 Uhr bis 24:00 Uhr', kategorie: 'männlich' }).h, 'Mo-Su 06:00-24:00');
});
await ok('over de grens: feestdagen per land', () => { const h = 'Mo-Su 08:00-18:00', t = new Date('2026-10-03T12:00'); assert.equal(PBOpen(h, t), true); assert.equal(PBOpen(h, t, 'de'), null); assert.equal(PBOpen(h, new Date('2026-08-31T12:00'), 'gb'), null); assert.equal(PBOpen(h, new Date('2026-07-01T12:00'), 'pt'), null); assert.equal(PBOpen(h, new Date('2026-04-27T12:00'), 'gb'), true); });
await ok('plaatsen: andere namen, stad in de buurt en vreemde letters', () => {
  const r = (name, place, lon, lat, o = {}) => uitRegel(JSON.stringify({ geometry: { type: 'Point', coordinates: [lon, lat] }, properties: { name, place, ...o } }));
  assert.equal(r('<b>', 'city', 1, 51), null); const d = plaatsen([{ z: 'de', plaats: [r('Köln', 'city', 6.96, 50.94, { 'name:nl': 'Keulen', 'name:en': 'Cologne', population: '1000000' }), r('Kölnerdorf', 'village', 6.97, 50.95)] }]);
  assert.deepEqual(d.ke, [['Keulen', 50.94, 6.96, 'de', 0]]); assert.deepEqual(d.ko.map(x => x[0]), ['Köln', 'Kölnerdorf']); assert.equal(d.ko[1][5], 'Köln'); assert.deepEqual(d.zz, []);
});

// ---------- de hele bouw, met nagemaakte servers ----------
const J = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const osmRows = n => ({ rows: Array.from({ length: n }, (_, i) => [52.0 + (i % 100) * .003, 4.5 + Math.floor(i / 100) * .004, 'wc', 'node/' + (i + 1), {}]), date: '2026-12-23T10:00:00Z' });
const dirNew = () => mkdtemp(path.join(tmpdir(), 'pinloo-'));
let calls;
async function run(dir, o = {}, at = now) {
  calls = []; const real = globalThis.fetch, log = console.log; console.log = () => {};
  globalThis.fetch = async url => { url = String(url); calls.push(url); return o.wc ? o.wc(url) : J({ features: [g('wc1', 5.3, 52.2, '2025-01-01T00:00:00Z'), g('bank', 5.3, 52.21, '2025-01-01T00:00:00Z', null, 'bank')], links: [] }); };
  try { return await build({ dir, wait: 1, gemeenten: [], adressen: false, now: at, min: { osm: 500, wc: 1 }, osm: o.osm || (async () => osmRows(900)) }); } finally { globalThis.fetch = real; console.log = log; }
}
const count = (d, id) => Object.values(d.cells).flatMap(c => c.p).filter(r => PB.open(r).source === id).length, D1 = await dirNew(), good = await run(D1), later = new Date(+now + 7 * 864e5);
await ok('bouw: bronnen en aantallen kloppen', () => { assert.deepEqual(good.index.sources.map(s => s.id), ['osm', 'bgt']); for (const s of good.index.sources) assert.equal(s.count, count(good, s.id)); assert.deepEqual(good.index.total, [901, 901, 0]); assert.deepEqual(good.index.tel, PB.TEL); });
await ok('bouw: binnen een week niets opnieuw ophalen', async () => { const d = await run(D1, { osm: () => { throw new Error('mag niet'); } }); assert.equal(calls.length, 0); assert.equal(count(d, 'osm'), 900); });
await ok('bouw: bron stuk na een week, de oude lijst blijft', async () => { const d = await run(D1, { osm: async () => { throw new Error('weg'); }, wc: () => J('', 500) }, later); assert.deepEqual(d.index.total, [901, 901, 0]); });
await ok('bouw: verdacht kleine lijst geweigerd', async () => { const d = await run(D1, { osm: async () => osmRows(550) }, later); assert.equal(count(d, 'osm'), 900); });
await ok('bouw: geen OSM en geen oude lijst, dan stoppen zodat de live site blijft', async () => { await assert.rejects(run(await dirNew(), { osm: async () => { throw new Error('weg'); } }), /Geen OpenStreetMap-lijst/); });
await ok('bouw: vreemde vervolglink geweigerd', async () => { const d = await run(await dirNew(), { wc: () => J({ features: [g('wc1', 5.3, 52.2, '2025-01-01T00:00:00Z')], links: [{ rel: 'next', href: 'https://fout.test/?cursor=a' }] }) }); assert.equal(count(d, 'bgt'), 0); assert.ok(!calls.some(c => c.includes('fout.test'))); });
