// Test zonder internet: node scripts/test-bakken.mjs
// De voorbeelden van Heemstede en de BGT zijn echte records (opgehaald 23 december 2026). De OpenStreetMap-bakken en foutgevallen zijn verzonnen testgevallen.
import assert from 'node:assert/strict';
import { rdToWgs, fromHeemstede, fromBgt, group, merge, toRows, shrunk } from './bronnen.mjs';
import { build } from './haal-bakken.mjs';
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

// ---------- de hele bouw, met nagemaakte servers ----------
const osm = (n, date = '2026-12-23T10:00:00Z') => ({ osm3s: { timestamp_osm_base: date }, elements: Array.from({ length: n }, (_, i) => ({ type: 'node', id: i + 1, lat: 52.33 + (i % 40) * .003, lon: 4.5 + Math.floor(i / 40) * .004, tags: { amenity: 'waste_basket' } })) });
const J = (body, status = 200, headers = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
let calls;
async function run(o = {}) {
  calls = []; const real = globalThis.fetch, log = console.log; console.log = () => {};
  globalThis.fetch = async (url, init) => {
    url = String(url); calls.push(url);
    if (url.includes('bakken.json')) return o.old === undefined ? J('', 404) : typeof o.old === 'function' ? o.old() : J(o.old);
    if (url.includes('arcgis')) return o.heem ? o.heem(url) : J({ spatialReference: { wkid: 28992 }, features: MANY });
    if (url.includes('pdok')) return o.bgt ? o.bgt(url) : J({ features: BGT, links: [] });
    assert.equal(init.method, 'POST'); assert.ok(init.headers['User-Agent']);
    return o.osm ? o.osm(url, calls.filter(c => c === url).length) : J(osm(900));
  };
  try { return await build({ siteUrl: 'https://voorbeeld.test/', wait: 1, small: 1, now }); } finally { globalThis.fetch = real; console.log = log; }
}
// Genoeg rijen voor de ondergrens van 100: echte bakken plus verschoven testkopieën.
const MANY = [...HEEM, ...Array.from({ length: 120 }, (_, i) => h('test-' + i, 101100 + (i % 12) * 200, 482300 + Math.floor(i / 12) * 300))];
const count = (d, id) => d.bins.filter(r => PB.unpack(r).source === id).length;
const good = await run();
await ok('bouw: alles lukt, bronnen en aantallen kloppen', () => { assert.deepEqual(good.sources.map(s => s.id), ['osm', 'heemstede', 'bgt']); for (const s of good.sources) assert.equal(s.count, count(good, s.id)); assert.equal(new Set(good.bins.map(r => r[3])).size, good.bins.length); });
await ok('bouw: servers haperen eerst (504, 429, geen JSON), daarna goed', async () => { const d = await run({ osm: (u, n) => n < 3 ? J('<html>', [504, 429, 200][n % 3]) : J(osm(900)) }); assert.equal(count(d, 'osm'), 900); });
await ok('bouw: 406 wordt niet steeds herhaald', async () => { await run({ old: good, osm: () => J('', 406) }); assert.equal(calls.filter(c => c.includes('interpreter')).length, 3); });
await ok('bouw: OSM weg, oude OSM blijft en extra bronnen zijn nieuw', async () => { const d = await run({ old: { date: good.date, bins: good.bins.filter(r => r.length === 6) }, osm: () => { throw new Error('weg'); } }); assert.equal(count(d, 'osm'), 900); assert.ok(count(d, 'heemstede') > 100); });
await ok('bouw: verdacht kleine of oude OSM-lijst geweigerd', async () => { for (const bad of [osm(550), osm(900, '2026-10-01T00:00:00Z'), { ...osm(900), remark: 'runtime error' }]) { const d = await run({ old: good, osm: () => J(bad) }); assert.equal(count(d, 'osm'), 900); assert.equal(d.date, good.date); } });
await ok('bouw: extra bronnen weg, oude blijven staan', async () => { const d = await run({ old: good, heem: () => J({ error: { code: 400, message: 'x' } }), bgt: () => J('', 503) }); assert.equal(count(d, 'heemstede'), count(good, 'heemstede')); assert.equal(count(d, 'bgt'), count(good, 'bgt')); });
await ok('bouw: BGT met meer pagina’s, vreemde link geweigerd', async () => {
  const link = u => J({ features: [BGT[0]], links: [{ rel: 'next', href: u }] });
  let d = await run({ bgt: u => u.includes('cursor') ? J({ features: [BGT[1]], links: [] }) : link('https://api.pdok.nl/kadaster/bgt/ogc/v1/collections/bak/items?cursor=a') }); assert.equal(count(d, 'bgt'), 2);
  d = await run({ bgt: () => link('https://fout.test/?cursor=a') }); assert.equal(count(d, 'bgt'), 0); assert.ok(!calls.some(c => c.includes('fout.test')));
});
await ok('bouw: Heemstede met meer pagina’s', async () => { const d = await run({ heem: u => J({ spatialReference: { wkid: 28992 }, features: u.includes('resultOffset=0') ? MANY.slice(0, 60) : MANY.slice(60), exceededTransferLimit: u.includes('resultOffset=0') }) }); assert.equal(count(d, 'heemstede'), count(good, 'heemstede')); });
await ok('bouw: niets bereikbaar, dan stoppen zodat de live site blijft', async () => { await assert.rejects(run({ old: () => J('', 503), osm: () => J('', 504) }), /allebei onbereikbaar/); });
await ok('bouw: eerste keer zonder OSM geeft geen lijst', async () => { assert.equal(await run({ osm: () => J('', 504) }), null); });
