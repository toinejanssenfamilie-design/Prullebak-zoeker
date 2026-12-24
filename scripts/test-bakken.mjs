// Test zonder internet: node scripts/test-bakken.mjs
// De voorbeelden van Heemstede en de BGT zijn echte records (opgehaald 23 december 2026). De OpenStreetMap-bakken en foutgevallen zijn verzonnen testgevallen.
import assert from 'node:assert/strict';
import { rdToWgs, fromHeemstede, fromBgt, group, merge, toRows, shrunk } from './bronnen.mjs';
import { build, element, split } from './haal.mjs';
import { fromOsm as plek, merge as plekSamen } from './plekken.mjs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const now = new Date('2026-12-23T12:00:00Z');

const h = (GEOVISIA_ID, x, y, OBJECTTYPE = 'Afvalbak', TYPEAFVAL = 'Restafval', STATUS = 'In gebruik') => ({ attributes: { OBJECTTYPE, TYPEAFVAL, STATUS, GEOVISIA_ID }, geometry: { x, y } });
const HEEM = [
  h('CC2466E2-6053-406F-895F-7A0FB8BDBEF6', 103372.33313558, 486098.33645713964),
  h('AB16D1AC-35A2-4E72-A466-6910D1F9F77A', 101841.73273468003, 482431.77846367884, 'Afvalbak', 'Restafval', null),
  h('CCD7B309-D16D-4A9A-970C-42351783EF7E', 101834.13994748, 482434.26390133082),
  h('B54A00E4-CE99-0D47-8598-7F70220BE41B', 102626.39148458003, 485333.754105292, 'Container'),
  h('5B8E98CA-ECDA-7347-B573-51212623EDC3', 102458.67173730003, 483245.29005101271, 'Container', 'Restafval', 'Ongewenst'),
  h('B85AFFBC-B907-004F-9DD4-B4AD122C7679', 102460.73615293996, 483244.36470641987, 'Container', 'Plastic'),
  h('A423BDFA-5BC0-D646-AF81-FE193E1EB8A3', 103722.45150685011, 484143.77552215185, 'Container', 'Textiel')
];
const PROJ = [   // x, y, lon, lat uit PROJ (EPSG:28992 naar EPSG:4326)
  [103372.33313558, 486098.33645713964, 4.629294214167349, 52.36034872572884], [101841.73273468003, 482431.77846367884, 4.607405592632936, 52.32725160154076],
  [103064.32784236004, 486270.46115732315, 4.624746400301126, 52.3618665633247], [101063.18, 482216.22, 4.596020259282785, 52.32523856269172], [103864.38, 486420.92, 4.636467960708798, 52.36329379734546]
];
const g = (id, lon, lat, tijdstip_registratie, eind_registratie = null, plus_type = 'afvalbak') => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: { lokaal_id: id, plus_type, status: 'bestaand', relatieve_hoogteligging: 0, tijdstip_registratie, eind_registratie } });
const BGT = [
  g('G0392.25bf497e4fc9456d81c455d059da51d9', 4.647043520797343, 52.41691841686497, '2015-08-19T12:40:10Z'),
  g('G0392.4cbaa1d6b3ed44e4824559d47b6d7a49', 4.647655908918965, 52.41677602746481, '2015-08-19T12:40:10Z'),
  g('G0392.0159dc82a8474cf5bb73a98c7d73a101', 4.631045335055479, 52.38146810444245, '2015-04-07T12:57:23Z', '2022-03-16T12:34:06Z'),
  g('G0392.0015507a393a47ea8185a42ae67e3535', 4.61107692845969, 52.37050734417019, '2015-07-02T08:22:21Z', null, 'afval apart plaats')
];
const ok = (name, f) => Promise.resolve(f()).then(() => console.log('OK  ', name), e => { console.log('FOUT', name, e.message); process.exitCode = 1; });

await ok('RD naar WGS84 klopt binnen 1 meter (tegen PROJ)', () => {
  for (const [x, y, lon, lat] of PROJ) { const d = PB.distance(rdToWgs(x, y), { lat, lon }); assert.ok(d < 1, d + ' m'); }
});
await ok('Heemstede: soorten, status en vaste nummers', () => {
  const b = HEEM.map(fromHeemstede);
  assert.deepEqual(b[0].types, ['straat']); assert.equal(b[0].old, false); assert.equal(b[3].restricted, true); assert.equal(b[4].old, true);
  assert.deepEqual(b[5].types, ['plastic']); assert.equal(b[5].restricted, false); assert.equal(b[6], null);
  assert.match(b[0].key, /^heemstede:heemstede\/\d+$/); assert.equal(b[0].key, fromHeemstede(HEEM[0]).key);
  assert.deepEqual(fromHeemstede(h('x', 1e5, 4.8e5, 'Container', 'Bruin glas;Wit glas')).types, ['glas']);
  assert.equal(fromHeemstede({ attributes: { GEOVISIA_ID: 'x' } }), null);
});
await ok('BGT: alleen afvalbak die nog geldt, met jaar', () => {
  const b = BGT.map(f => fromBgt(f, now)); assert.equal(b[0].year, 2015); assert.equal(b[0].old, true); assert.equal(b[2], null); assert.equal(b[3], null);
  assert.equal(fromBgt(g('n', 4.6, 52.4, '2025-01-01T00:00:00Z'), now).old, false);
});
await ok('pack en unpack, oude rijen blijven werken', () => {
  const r = PB.pack(fromBgt(BGT[0], now)), b = PB.unpack(r);
  assert.equal(b.source, 'bgt'); assert.equal(b.old, true); assert.equal(b.year, 2015); assert.match('#bak=' + b.id, /^#bak=(\w+\/\d+)$/);
  assert.deepEqual(PB.unpack([52.3, 4.6, 'glas,papier', 'node/1', 0, 1]), { lat: 52.3, lon: 4.6, types: ['glas', 'papier'], id: 'node/1', restricted: false, dog: true, source: 'osm', old: false, year: 0 });
  assert.equal(PB.pack(PB.fromOsm({ type: 'node', id: 1, lat: 52.3, lon: 4.6, tags: { amenity: 'waste_basket' } })).length, 6);
});
const at = (m, types = 'straat', id = 'node/1', dog = 0) => [52.4 + m / 111195, 4.6, types, id, 0, dog], x = (m, types, id) => [...at(m, types, id), 'h', 0, 0];
await ok('dubbele bakken: afstand en soort', () => {
  assert.equal(merge([at(0)], [x(10, 'straat', 'heemstede/1')]).length, 1);
  assert.equal(merge([at(0)], [x(20, 'straat', 'heemstede/1')]).length, 2);
  assert.equal(merge([at(0, 'glas')], [x(1, 'straat', 'heemstede/1')]).length, 2);
  assert.equal(merge([at(0, 'straat', 'node/1', 1)], [x(1, 'straat', 'heemstede/1')]).length, 2);
  assert.equal(merge([at(0, 'glas')], [x(20, 'glas,papier', 'heemstede/1')])[1][2], 'papier');
  assert.equal(merge([], [x(0, 'straat', 'heemstede/1'), x(5, 'straat', 'heemstede/2')]).length, 2);
  assert.equal(merge([], [x(0, 'straat', 'heemstede/1')], [[...at(5, 'straat', 'bgt/1'), 'b', 1, 2017]]).length, 1);
});
await ok('containers op één plek samen, bewoners apart', () => {
  const c = (m, types, restricted = false) => ({ lat: 52.4 + m / 111195, lon: 4.6, types, restricted, old: false });
  assert.deepEqual(group([c(0, ['papier']), c(3, ['glas']), c(4, ['container'], true)]).map(b => b.types), [['glas', 'papier'], ['container']]);
});
await ok('krimp', () => { const old = { count: 1000, date: '2026-12-20' }; assert.equal(shrunk(600, old, now), true); assert.equal(shrunk(800, old, now), false); assert.equal(shrunk(600, { count: 1000, date: '2026-09-01' }, now), false); assert.equal(shrunk(1, null, now), false); });

const toilet = (tags, id = 1, lat = 52.1, lon = 5.1) => plek({ type: 'node', id, lat, lon, tags });
await ok('toiletten: los, in een gebouw, voor klanten, privé', () => {
  assert.deepEqual(toilet({ amenity: 'toilets', fee: 'no' })[4], { f: 'no' });
  assert.equal(toilet({ amenity: 'toilets', access: 'private' }), null);
  assert.equal(toilet({ amenity: 'toilets', access: 'customers' })[4].a, 'customers');
  assert.deepEqual(toilet({ amenity: 'library', toilets: 'yes', name: 'Bieb', wheelchair: 'yes' })[4], { n: 'Bieb', v: 1 });
  assert.equal(toilet({ amenity: 'restaurant', toilets: 'yes', name: 'Eten' })[4].a, 'customers');
  assert.equal(toilet({ amenity: 'cafe', toilets: 'yes', 'toilets:access': 'yes', name: 'Koffie' })[4].a, undefined);
  assert.equal(toilet({ amenity: 'school', toilets: 'yes', name: 'School' }), null);
});
await ok('toiletten samenvoegen: BGT en gebouw vallen weg als de wc er al staat', () => {
  const a = toilet({ amenity: 'toilets' }), b = toilet({ amenity: 'library', toilets: 'yes', name: 'Bieb' }, 2, 52.1001), c = [52.1002, 5.1, 'wc', 'bgt/9', { o: 1 }];
  assert.deepEqual(plekSamen([c, b, a]).map(r => r[3]), ['node/1']); assert.equal(plekSamen([c]).length, 1);
});
await ok('osmium-regels: punt, vlak en relatie', () => {
  const vlak = id => JSON.stringify({ id, geometry: { type: 'Polygon', coordinates: [[[5, 52], [5.2, 52], [5.2, 52.2], [5, 52]]] }, properties: { a: 'b' } });
  assert.deepEqual(element('\x1e' + vlak('a10')), { type: 'way', id: 5, lat: 52.1, lon: 5.1, tags: { a: 'b' } }); assert.equal(element(vlak('a11')).type, 'relation'); assert.equal(element(vlak('w7')).id, 7);
});
await ok('vakjes: alles komt precies één keer terug en de telling klopt', () => {
  const rows = Array.from({ length: 500 }, (_, i) => [50.8 + (i * 37 % 270) / 100, 3.5 + (i * 53 % 360) / 100, i % 3 ? 'straat' : 'glas,papier', 'node/' + i, i % 50 ? 0 : 1, 0]), { cells, counts, total } = split(rows, [[52.1, 5.1, 'wc', 'node/9', { a: 'customers' }]]);
  assert.equal(Object.values(cells).reduce((s, c) => s + c.b.length, 0), 500);
  for (const [k, c] of Object.entries(cells)) for (const r of [...c.b, ...c.p]) { const v = PB.vakRand(k); assert.ok(r[0] >= v.south - 1e-6 && r[0] < v.north + 1e-6 && r[1] >= v.west - 1e-6 && r[1] < v.east + 1e-6, k + ' ' + r); }
  const at = t => total[PB.TEL.indexOf(t)]; assert.equal(at('alles'), 490); assert.equal(at('wc'), 1); assert.equal(at('wcvrij'), 0); assert.equal(Object.keys(counts).length, Object.keys(cells).length);
});

await ok('openingstijden: nu open of niet', async () => {
  await import('../js/open.js'); const at = (s) => new Date(s), wo = '2026-12-23T', za = '2026-12-19T', zo = '2026-12-20T', kerst = '2026-12-25T';
  for (const [h, t, want] of [['24/7', wo + '03:00', true], ['Mo-Fr 08:00-18:00; Sa 10:00-17:00', wo + '08:00', true], ['Mo-Fr 08:00-18:00; Sa 10:00-17:00', wo + '18:00', false], ['Mo-Fr 08:00-18:00; Sa 10:00-17:00', za + '16:59', true], ['Mo-Fr 08:00-18:00, Sa 10:00-17:00', za + '09:00', false], ['Mo-Fr 08:00-18:00', zo + '12:00', false],
    ['Fr-Mo 10:00-12:00,13:00-15:00', zo + '12:30', false], ['Fr-Mo 10:00-12:00, 13:00-15:00', zo + '14:00', true], ['Mo-Sa 20:00-02:00', zo + '01:00', true], ['Mo-Sa 20:00-02:00', zo + '21:00', false], ['08:00-22:00; We off', wo + '12:00', false], ['Mo-Su 07:00-23:00; PH off', wo + '12:00', true], ['Mo-Su', wo + '12:00', true], ['Mo-Su 07:00-23:00; PH off', kerst + '12:00', false], ['Mo-Fr 08:00-18:00', kerst + '12:00', null], ['24/7', kerst + '12:00', true],
    ['Apr-Oct: 08:00-20:00', wo + '12:00', null], ['sunrise-sunset', wo + '12:00', null], ['Mo-Fr 08:00+', wo + '12:00', null], ['', wo + '12:00', null], ['dagelijks', wo + '12:00', null], [undefined, wo + '12:00', null]]) assert.equal(PBOpen(h, at(t)), want, h + ' ' + t);
});

// ---------- lijsten van gemeenten ----------
const { GEMEENTEN, lees } = await import('./gemeenten.mjs'), gem = id => GEMEENTEN.find(g => g.id === id);
await ok('gemeenten: Haarlem bakken, containers en wat niet mee mag', () => {
  const P = (naam, fractie, i, status) => ({ p: { naam, fractie, status }, lat: 52.39 + i * .001, lon: 4.63 });
  const r = lees(gem('haarlem'), [P('afvalbak', 'Restafval', 0), P('container ondergronds', 'Restafval', 1), P('container ondergronds', 'PBD', 2), P('container bovengronds', 'Textiel', 3), P('gft op standaard', 'GFT + etensresten', 4), P('dispenser', 'Restafval', 5), P('afvalbak', 'Restafval', 6, 'buiten gebruik'), { ...P('afvalbak', 'Restafval', 7), lat: undefined }], now);
  assert.deepEqual(r.bins.map(b => [b.types[0], b.restricted]), [['straat', false], ['container', true], ['plastic', false]]); assert.equal(r.places[0][2], 'textiel');
  assert.match(r.bins[0].key, /^gemeente:gemeente\/\d{1,15}$/); assert.equal(PB.clean([PB.pack(r.bins[0])]).length, 1); assert.equal(PB.unpack(PB.pack(r.bins[0])).source, 'gemeente');
});
await ok('gemeenten: elke lijst heeft een eigen naam en https-adres', () => { assert.equal(new Set(GEMEENTEN.map(g => g.id)).size, GEMEENTEN.length); for (const g of GEMEENTEN) { assert.match(g.arcgis || g.geojson, /^https:/); assert.ok(g.wie && g.n); } });
await ok('gemeenten: toilet dat al op de kaart staat komt niet dubbel', async () => {
  const { merge: samen, fromOsm } = await import('./plekken.mjs'), a = [52.4, 4.6, 'wc', 'node/1', {}], b = id => [52.4001, 4.6, 'wc', id, { n: 'Urinoir', f: 'no' }]; assert.deepEqual(samen([a, b('gemeente/5')]).map(r => r[3]), ['node/1']);
  assert.equal(fromOsm({ type: 'node', id: 1, lat: 52, lon: 5, tags: { amenity: 'library', 'toilets:wheelchair': 'yes' } })[4].v, 1); assert.equal(fromOsm({ type: 'node', id: 1, lat: 52, lon: 5, tags: { amenity: 'cafe', 'toilets:wheelchair': 'yes' } })[4].a, 'customers'); assert.equal(fromOsm({ type: 'node', id: 1, lat: 52, lon: 5, tags: { amenity: 'cafe', 'toilets:wheelchair': 'no' } }), null); assert.equal(fromOsm({ type: 'node', id: 1, lat: 52, lon: 5, tags: { shop: 'shoes', name: 'X', 'toilets:wheelchair': 'yes' } }), null); assert.equal(fromOsm({ type: 'way', id: 1, lat: 52, lon: 5, tags: { building: 'toilets' } })[2], 'wc');
});

// ---------- de hele bouw, met nagemaakte servers ----------
const J = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const MANY = [...HEEM, ...Array.from({ length: 120 }, (_, i) => h('test-' + i, 101100 + (i % 12) * 200, 482300 + Math.floor(i / 12) * 300))];
const osmRows = n => ({ rows: Array.from({ length: n }, (_, i) => [52.0 + (i % 100) * .003, 4.5 + Math.floor(i / 100) * .004, 'straat', 'node/' + (i + 1), 0, 0]), places: [], date: '2026-12-23T10:00:00Z' });
const dirNew = () => mkdtemp(path.join(tmpdir(), 'binloo-'));
let calls;
async function run(dir, o = {}, at = now) {
  calls = []; const real = globalThis.fetch, log = console.log; console.log = () => {};
  globalThis.fetch = async url => {
    url = String(url); calls.push(url);
    if (url.includes('arcgis')) return o.heem ? o.heem(url) : J({ spatialReference: { wkid: 28992 }, features: MANY });
    if (url.includes('straatmeubilair')) return o.wc ? o.wc(url) : J({ features: [g('wc1', 5.3, 52.2, '2025-01-01T00:00:00Z', null, 'openbaar toilet'), g('bank', 5.3, 52.21, '2025-01-01T00:00:00Z', null, 'bank')], links: [] });
    return o.bgt ? o.bgt(url) : J({ features: BGT, links: [] });
  };
  try { return await build({ dir, wait: 1, gemeenten: o.gemeenten || [], now: at, min: { osm: 500, bgt: 1, heemstede: 100, wc: 1 }, osm: o.osm || (async () => osmRows(900)) }); } finally { globalThis.fetch = real; console.log = log; }
}
const count = (d, id) => Object.values(d.cells).flatMap(c => c.b).filter(r => PB.unpack(r).source === id).length, D1 = await dirNew(), good = await run(D1), later = new Date(+now + 7 * 864e5);
await ok('bouw: alles lukt, bronnen, aantallen en BGT-toilet kloppen', () => { assert.deepEqual(good.index.sources.map(s => s.id), ['osm', 'heemstede', 'bgt']); for (const s of good.index.sources) assert.equal(s.count, count(good, s.id)); assert.equal(good.index.total[PB.TEL.indexOf('wc')], 1); });
await ok('bouw: binnen een week niets opnieuw ophalen', async () => { const d = await run(D1, { osm: () => { throw new Error('mag niet'); } }); assert.equal(calls.length, 0); assert.equal(count(d, 'osm'), 900); });
await ok('bouw: bron stuk na een week, de oude lijst blijft', async () => { const d = await run(D1, { osm: async () => { throw new Error('weg'); }, bgt: () => J('', 503), heem: () => J({ error: { code: 400 } }), wc: () => J('', 500) }, later); for (const id of ['osm', 'heemstede', 'bgt']) assert.equal(count(d, id), count(good, id)); assert.equal(d.index.total[PB.TEL.indexOf('wc')], 1); });
await ok('bouw: verdacht kleine lijst geweigerd', async () => { const d = await run(D1, { osm: async () => osmRows(550) }, later); assert.equal(count(d, 'osm'), 900); });
await ok('bouw: geen OSM en geen oude lijst, dan stoppen zodat de live site blijft', async () => { await assert.rejects(run(await dirNew(), { osm: async () => { throw new Error('weg'); } }), /Geen OpenStreetMap-lijst/); });
await ok('bouw: BGT met meer pagina’s, vreemde link geweigerd', async () => {
  const link = u => J({ features: [BGT[0]], links: [{ rel: 'next', href: u }] });
  let d = await run(await dirNew(), { bgt: u => u.includes('cursor') ? J({ features: [BGT[1]], links: [] }) : link('https://api.pdok.nl/kadaster/bgt/ogc/v1/collections/bak/items?cursor=a') }); assert.equal(count(d, 'bgt'), 2);
  d = await run(await dirNew(), { bgt: () => link('https://fout.test/?cursor=a') }); assert.equal(count(d, 'bgt'), 0); assert.ok(!calls.some(c => c.includes('fout.test')));
});
