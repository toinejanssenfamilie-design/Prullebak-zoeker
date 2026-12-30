// Edge Function `route`: looproute via straten, berekend door Geoapify. Deploy met verify_jwt = false: de app werkt ook zonder account.
// Zo blijft de sleutel geheim en ziet Geoapify nooit het IP-adres van de gebruiker. Log hier nooit een plek.
// Een route met straatnamen kost 2 punten; gratis zijn er 3000 per dag. dienst_route_mag bewaakt dat.
// Geheim (Supabase, Edge Functions, Secrets): GEOAPIFY_KEY.
const APPS = ['https://pinloo.nl', 'https://toinejanssenfamilie-design.github.io', 'capacitor://localhost'], BASE = Deno.env.get('SUPABASE_URL')!, VER = 12000;
const uit = (naam: string) => { try { return Object.values(JSON.parse(Deno.env.get(naam) || '{}'))[0] as string; } catch { return ''; } };
const SLEUTEL = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || uit('SUPABASE_SECRET_KEYS');
const STATUS: Record<string, number> = { TE_VAAK: 429, GEEN_ROUTE: 404, STUK: 502 };
class Fout extends Error {}
const mis = (code: string): never => { throw new Fout(code); };
const kop = (req: Request) => ({ 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'Access-Control-Allow-Origin': APPS.find(a => a === req.headers.get('origin')) || APPS[0] });
const stuur = (req: Request, d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...kop(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

async function mag(ip: string) {
  const r = await fetch(BASE + '/rest/v1/rpc/dienst_route_mag', { method: 'POST', headers: { apikey: SLEUTEL, 'Content-Type': 'application/json', ...(SLEUTEL.startsWith('eyJ') && { Authorization: 'Bearer ' + SLEUTEL }) }, body: JSON.stringify({ p_ip: ip }), signal: AbortSignal.timeout(5000) });
  if (!r.ok) { console.error('sql', r.status); mis('STUK'); } if (await r.json() !== true) mis('TE_VAAK');
}
type Plek = [number, number];   // lat, lon
const plek = (x: any): Plek => Array.isArray(x) && x.length === 2 && x.every(Number.isFinite) && Math.abs(x[0]) <= 90 && Math.abs(x[1]) <= 180 ? [+x[0].toFixed(5), +x[1].toFixed(5)] : mis('VERZOEK_ONGELDIG');
const meters = (a: Plek, b: Plek) => Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180)) * 111195;

// De app kent de vorm van OSRM. Die houden we aan: lijn als [lon, lat], en per bocht de straat waar je in gaat.
function vorm(d: any) {
  const f = d?.features?.[0], lijnen = f?.geometry?.coordinates, legs = f?.properties?.legs; if (f?.geometry?.type !== 'MultiLineString' || !Array.isArray(lijnen) || !Array.isArray(legs)) mis('GEEN_ROUTE');
  const lijn = lijnen.flat(); if (lijn.length < 2) mis('GEEN_ROUTE');
  const steps = legs.flatMap((l: any, n: number) => (l.steps || []).flatMap((s: any) => { const p = lijnen[n]?.[s.from_index]; return p && s.name && s.from_index > 0 ? [{ name: String(s.name).slice(0, 60), maneuver: { type: 'turn', location: p } }] : []; }));
  return { code: 'Ok', routes: [{ geometry: { coordinates: lijn }, duration: f.properties.time, legs: [{ steps }] }] };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: kop(req) });
  try {
    if (req.method !== 'POST' || !APPS.includes(req.headers.get('origin') || '') || !req.headers.get('content-type')?.startsWith('application/json')) mis('VERZOEK_ONGELDIG');
    const tekst = await req.text(); if (tekst.length > 300) mis('VERZOEK_ONGELDIG');
    let b: any = null; try { b = JSON.parse(tekst); } catch { /* hieronder */ }
    const van = plek(b?.van), naar = plek(b?.naar); if (meters(van, naar) > VER) mis('VERZOEK_ONGELDIG');
    const key = (Deno.env.get('GEOAPIFY_KEY') || '').trim(); if (!key) { console.error('GEOAPIFY_KEY ontbreekt'); mis('STUK'); }
    await mag(req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0] || '');
    const r = await fetch('https://api-eu.geoapify.com/v1/routing?' + new URLSearchParams({ waypoints: `${van}|${naar}`, mode: 'walk', details: 'route_details', apiKey: key }), { signal: AbortSignal.timeout(8000) });
    if (!r.ok) { console.error('geoapify', r.status); mis(r.status === 429 ? 'TE_VAAK' : r.status === 400 ? 'GEEN_ROUTE' : 'STUK'); }
    return stuur(req, vorm(await r.json()));
  } catch (e) {
    const code = e instanceof Fout ? e.message : 'STUK'; if (!(e instanceof Fout)) console.error('fout', (e as Error)?.name);
    return stuur(req, { fout: code }, STATUS[code] || 400);
  }
});
