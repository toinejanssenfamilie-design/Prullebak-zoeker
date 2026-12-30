// Proef zonder internet: node --experimental-strip-types supabase/functions/route/test.mjs. Doet Supabase en Geoapify na.
let handler, mag = true, geo, vraag = ''; const env = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x', GEOAPIFY_KEY: 'geheim' };
globalThis.Deno = { env: { get: k => env[k] }, serve: h => { handler = h; } }; console.error = () => {};
const J = (d, status = 200) => new Response(JSON.stringify(d), { status });
globalThis.fetch = async url => { if (url.includes('/rpc/dienst_route_mag')) return J(mag); if (url.startsWith('https://api-eu.geoapify.com/v1/routing?')) { vraag = url; return geo; } throw new Error('onverwacht ' + url); };
await import('./index.ts');
let bad = 0, n = 0; const ok = (t, c, x) => { n++; if (!c) { bad++; console.log('FOUT', t, JSON.stringify(x)); } };
const goed = () => J({ features: [{ geometry: { type: 'MultiLineString', coordinates: [[[4.63, 52.38], [4.64, 52.38], [4.64, 52.39]]] }, properties: { time: 90, legs: [{ steps: [{ from_index: 0, to_index: 1, name: 'A' }, { from_index: 1, to_index: 2, name: 'Zijlstraat' }] }] } }] });
const vr = async (b, h = {}) => { geo ||= goed(); const r = await handler(new Request('https://f/', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://pinloo.nl', ...h }, body: JSON.stringify(b) })); geo = null; const t = await r.text(); return { s: r.status, d: JSON.parse(t), t }; }, B = { van: [52.38, 4.63], naar: [52.39, 4.64] };
let r = await vr(B); ok('route', r.d.code === 'Ok' && r.d.routes[0].duration === 90 && r.d.routes[0].geometry.coordinates.length === 3, r.d); ok('bocht met straat', r.d.routes[0].legs[0].steps.length === 1 && r.d.routes[0].legs[0].steps[0].name === 'Zijlstraat' && r.d.routes[0].legs[0].steps[0].maneuver.location.join() === '4.64,52.38', r.d);
ok('te voet, lat eerst', vraag.includes('mode=walk') && decodeURIComponent(vraag).includes('52.38,4.63|52.39,4.64'), vraag); ok('sleutel lekt niet', !r.t.includes('geheim'));
ok('andere site', (await vr(B, { origin: 'https://nep.nl' })).s === 400); ok('te ver', (await vr({ van: [52.38, 4.63], naar: [53, 4.63] })).s === 400); ok('onzin', (await vr({ van: ['x', 1], naar: null })).s === 400);
mag = false; ok('te vaak', (await vr(B)).s === 429); mag = true; geo = J({}, 401); ok('sleutel fout', (await vr(B)).s === 502); geo = J({}, 400); ok('geen route', (await vr(B)).s === 404); geo = J({ features: [] }); ok('leeg', (await vr(B)).s === 404);
env.GEOAPIFY_KEY = ''; ok('geen sleutel', (await vr(B)).d.fout === 'STUK'); console.log(`${n} proeven, ${bad} fout`); process.exit(bad ? 1 : 0);
