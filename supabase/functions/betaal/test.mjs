// Proef zonder internet: node supabase/functions/betaal/test.mjs. Doet Supabase en Mollie na.
let handler, geld = {}, sqlLog = [], env = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x' }, mag = 'OK', gemaakt = null;
globalThis.Deno = { env: { get: k => env[k] }, serve: h => { handler = h; } };
const J = (d, status = 200) => new Response(JSON.stringify(d), { status });
globalThis.fetch = async (url, o = {}) => {
  if (url.endsWith('/auth/v1/user')) return o.headers.Authorization === 'Bearer a.b.c' ? J({ id: 'u1' }) : J({}, 401);
  if (url.includes('/rpc/dienst_betaal_')) { const n = url.split('dienst_betaal_')[1], a = JSON.parse(o.body); sqlLog.push([n, a]); return J(n === 'mag' ? mag : n === 'bekend' ? a.p_betaling in geld : n === 'laatste' ? 'tr_goed' : null); }
  if (url.startsWith('https://api.mollie.com/v2/payments')) { if (o.headers.Authorization !== 'Bearer ' + env.MOLLIE_KEY) return J({}, 401); if (o.method === 'POST') { gemaakt = JSON.parse(o.body); return J({ id: 'tr_nieuw', mode: 'live', _links: { checkout: { href: 'https://www.mollie.com/checkout/x' } } }, 201); } const id = url.split('/').pop(); return id in geld ? J({ id, mode: 'live', ...geld[id] }) : J({}, 404); }
  throw new Error('onverwacht ' + url);
};
await import('./index.ts');
let bad = 0, n = 0; const ok = (t, c, x) => { n++; if (!c) { bad++; console.log('FOUT', t, JSON.stringify(x)); } };
const app = async (b, h = {}) => { const r = await handler(new Request('https://f/', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://toinejanssenfamilie-design.github.io', ...h }, body: JSON.stringify(b) })); return { s: r.status, d: await r.json() }; }, in_ = { authorization: 'Bearer a.b.c' };
const hook = async t => (await handler(new Request('https://f/', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: t }))).status;
ok('zonder sleutel uit', (await app({ actie: 'stand' })).d.koop === false && (await app({ actie: 'koop', akkoord: true }, in_)).d.fout === 'NIET_TE_KOOP');
env.MOLLIE_KEY = 'live_x'; ok('live zonder VERKOOP blijft uit', (await app({ actie: 'stand' })).d.koop === false && (await app({ actie: 'koop', akkoord: true }, in_)).d.fout === 'NIET_TE_KOOP'); env.VERKOOP = 'aan'; ok('aan', (await app({ actie: 'stand' })).d.koop === true);
ok('zonder account', (await app({ actie: 'koop', akkoord: true })).d.fout === 'NIET_INGELOGD'); ok('zonder akkoord', (await app({ actie: 'koop' }, in_)).s === 400); ok('andere site', (await app({ actie: 'stand' }, { origin: 'https://nep.nl' })).s === 400);
let r = await app({ actie: 'koop', akkoord: true, prijs: '0.01' }, in_); ok('kopen', r.d.link?.startsWith('https://www.mollie.com/') && gemaakt.amount.value === '2.99' && sqlLog.some(([k, a]) => k === 'nieuw' && a.p_id === 'u1' && a.p_betaling === 'tr_nieuw'), r); mag = 'HEEFT_AL'; ok('heeft al', (await app({ actie: 'koop', akkoord: true }, in_)).s === 409);
const eur = v => ({ currency: 'EUR', value: v }), stand = async () => { sqlLog = []; const s = await hook('id=tr_goed'); return [s, sqlLog.find(x => x[0] === 'zet')?.[1].p_stand]; };
geld.tr_goed = { status: 'paid', amount: eur('2.99') }; ok('betaald', String(await stand()) === '200,betaald'); geld.tr_goed.amount = eur('0.01'); ok('ander bedrag', (await stand())[1] === 'anders'); geld.tr_goed = { status: 'paid', amount: eur('2.99'), amountRefunded: eur('2.99') }; ok('geld terug', (await stand())[1] === 'terug'); geld.tr_goed = { status: 'expired', amount: eur('2.99') }; ok('verlopen', (await stand())[1] === 'mislukt');
sqlLog = []; ok('onbekend nummer: ok, niets gedaan', await hook('id=tr_vreemd') === 200 && !sqlLog.some(x => x[0] === 'zet')); ok('rommel', await hook('id=../../x') === 200); geld.tr_goed = { status: 'paid', amount: eur('2.99') }; ok('kijk na terugkomst', (await app({ actie: 'kijk' }, in_)).d.stand === 'betaald');
env.MOLLIE_KEY = 'test_x'; ok('test: niet te koop voor iedereen', (await app({ actie: 'stand' })).d.koop === false); geld.tr_goed.mode = 'test'; await hook('id=tr_goed'); ok('test wordt als test vastgelegd', sqlLog.at(-1)[1].p_test === true); ok('lekt geen sleutel', !JSON.stringify(r).includes('live_'));
console.log(`${n} proeven, ${bad} fout`); process.exit(bad ? 1 : 0);
