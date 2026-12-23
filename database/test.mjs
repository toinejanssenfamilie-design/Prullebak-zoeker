// Test zonder internet: PGLITE=/pad/naar/@electric-sql/pglite node database/test.mjs
import { readFileSync } from 'node:fs'; import { randomBytes } from 'node:crypto'; import { pathToFileURL } from 'node:url';
const { PGlite } = await import(pathToFileURL((process.env.PGLITE || '/home/claude/prullenbak-notes/dbtest/node_modules/@electric-sql/pglite') + '/dist/index.js').href);
const db = new PGlite(), sql = readFileSync(new URL('schema.sql', import.meta.url), 'utf8');
await db.exec(`create role anon nologin; create role authenticated nologin; alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant all on functions to anon, authenticated; grant usage on schema public to anon;`);
await db.exec(sql); await db.exec(sql);   // twee keer mag
let bad = 0, n = 0; const ok = (t, c, x) => { n++; if (!c) { bad++; console.log('FOUT', t, JSON.stringify(x)); } else console.log('OK  ', t); };
const dev = () => randomBytes(32).toString('hex'); let ipNo = 1;
const as = async (ip, q, p = []) => { try { return await db.transaction(async t => { await t.query(`select set_config('request.headers', $1, true)`, [JSON.stringify({ 'cf-connecting-ip': ip, 'x-forwarded-for': 'nep' + Math.random() })]); await t.exec('set local role anon'); const r = await t.query(q, p); return { v: r.rows[0] && Object.values(r.rows[0])[0] }; }); } catch (e) { return { err: e.message }; } };
const user = () => ({ d: dev(), ip: '10.0.0.' + ipNo++ }), M = 1 / 111195; let k = 0; const spot = () => ({ lat: 52.3 + ++k * .001, lon: 4.6 });
const add = (u, s, type = 'straat', acc = 5) => as(u.ip, 'select binloo_add($1,$2,$3,$4,$5)', [u.d, type, s.lat, s.lon, acc]);
const conf = (u, id, s, off = 0, acc = 5) => as(u.ip, 'select binloo_confirm($1,$2,$3,$4,$5)', [u.d, id, s.lat + off * M, s.lon, acc]);
const vote = (u, t, gone, s, off = 0, acc = 5) => as(u.ip, 'select binloo_vote($1,$2,$3,$4,$5,$6,$7,$8)', [u.d, t, gone, s.lat, s.lon, s.lat + off * M, s.lon, acc]);
const area = async (u, s) => (await as('9.9.9.9', 'select binloo_area($1,$2,$3,$4,$5)', [s.lat - .0004, s.lon - .0004, s.lat + .0004, s.lon + .0004, u?.d ?? null])).v;

{ const a = user(), b = user(), s = spot(), id = (await add(a, s, 'wc')).v; ok('toevoegen', Number(id) > 0, id);
  let r = await area(null, s); ok('iedereen ziet hem, nog niet bevestigd', r.spots.length === 1 && r.spots[0].ok === false && r.spots[0].mine === false && !('device' in r.spots[0]), r);
  ok('eigen herkend', (await area(a, s)).spots[0].mine === true);
  ok('eigen plek bevestigen mag niet', (await conf(a, id, s)).err === 'EIGEN_PLEK'); ok('ander toestel, zelfde netwerk mag niet', (await conf({ d: dev(), ip: a.ip }, id, s)).err === 'ZELFDE_NETWERK');
  ok('bevestigen van ver', (await conf(b, id, s, 60)).err === 'TE_VER'); ok('bevestigen', !(await conf(b, id, s, 20)).err); ok('nu definitief', (await area(null, s)).spots[0].ok === true);
  ok('definitief kun je niet weghalen', (await as(a.ip, 'select binloo_remove($1,$2)', [a.d, id])).err === 'PLEK_WEG');
  ok('dubbel binnen 10 m', (await add(b, { ...s, lat: s.lat + 8 * M }, 'wc')).err === 'DUBBEL'); ok('andere soort mag', !(await add(b, s, 'glas')).err); }
{ const a = user(), s = spot(); for (const [x, e] of [[{ lat: null, lon: 4.6 }, 'PLEK_ONGELDIG'], [{ lat: 'NaN', lon: 4.6 }, 'PLEK_ONGELDIG'], [{ lat: 48.8, lon: 2.3 }, 'PLEK_ONGELDIG']]) ok('plek ' + JSON.stringify(x), (await add(a, x)).err === e);
  for (const g of [26, -1, null, 'NaN', 'Infinity']) ok('gps ' + g, (await add(a, s, 'straat', g)).err === 'GPS_ONNAUWKEURIG'); ok('soort', (await add(a, s, 'x')).err === 'SOORT_ONGELDIG'); ok('toestel', (await add({ d: 'kort', ip: '1' }, s)).err === 'TOESTEL_ONGELDIG');
  const id = (await add(a, s)).v; ok('weghalen door ander', (await as('8', 'select binloo_remove($1,$2)', [dev(), id])).err === 'PLEK_WEG'); ok('zelf weghalen', !(await as('8', 'select binloo_remove($1,$2)', [a.d, id])).err && !(await area(a, s)).spots.length); }
{ const a = user(), b = user(), s = spot(); await vote(a, 'node/1', true, s); await vote(b, 'node/1', true, s, 40); let r = (await area(a, s)).votes[0]; ok('twee keer weg', r.weg === 2 && r.er === 0 && r.mine === 'weg', r);
  await vote(a, 'node/1', false, s); r = (await area(b, s)).votes[0]; ok('stem wijzigen', r.weg === 1 && r.er === 1 && r.mine === 'weg' && r.on, r); ok('stem van ver', (await vote(a, 'node/2', true, s, 60)).err === 'TE_VER'); ok('vreemd doel', (await vote(a, "node/1';--", true, s)).err === 'STEM_ONGELDIG'); ok('stem onnauwkeurig', (await vote(a, 'node/3', true, s, 0, 80)).err === 'GPS_ONNAUWKEURIG'); }
{ const a = user(); let last; for (let i = 0; i < 11; i++) last = await add(a, spot()); ok('limiet per toestel', last.err === 'TE_VAAK', last); const ip = '7.7.7.7'; for (let i = 0; i < 41; i++) last = await add({ d: dev(), ip }, spot()); ok('limiet per netwerk, ook met steeds een nieuw toestel', last.err === 'TE_VAAK', last); }
{ const a = user(), b = user(), s = spot(), s2 = spot(), id = (await add(a, s)).v; await conf(b, id, s); await add(a, s2); await vote(a, 'node/9', true, s); await as(a.ip, 'select binloo_wipe($1)', [a.d]); const r = await area(a, s); ok('wissen: bevestigde plek blijft zonder maker, rest weg', r.spots.length === 1 && !r.spots[0].mine && !r.votes.length && !(await area(a, s2)).spots.length, r); }
for (const q of ['select * from private.spots', 'select * from private.log', 'select salt from private.secret', "select private.ip()", "insert into private.spots(type,lat,lon) values('wc',52,5)", "create table public.x(a int)"]) { const r = await as('1', q); ok('dicht: ' + q, /permission denied/.test(r.err || ''), r); }
ok('te groot gebied', (await as('1', 'select binloo_area(50,3,53,7)')).err === 'GEBIED_TE_GROOT');
{ const r = (await db.query("select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and has_function_privilege('anon',p.oid,'execute') order by 1")).rows.map(x => x.proname); ok('alleen zes functies open', r.join() === 'binloo_add,binloo_area,binloo_confirm,binloo_remove,binloo_vote,binloo_wipe', r); }
console.log(`${n} proeven, ${bad} fout`); process.exit(bad ? 1 : 0);
