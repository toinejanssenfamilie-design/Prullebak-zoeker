// Edge Function `betaal`: Pinloo Plus kopen via Creem (zij zijn de verkoper en regelen de btw). Deploy met verify_jwt = false: Creem heeft geen sleutel van ons.
// Geheimen (Supabase, Edge Functions, Secrets): CREEM_KEY (creem_test_... of creem_...), CREEM_PRODUCT (prod_...), CREEM_WEBHOOK en VERKOOP.
// Verkopen kan pas met een echte sleutel, alle vier de geheimen en VERKOOP = aan.
// Met een test-sleutel kan alleen iemand met gratis Plus een nepbetaling doen, en die geeft nooit Plus.
// Acties van de app: stand, koop, kijk. Berichten van Creem moeten een geldige handtekening hebben, en wat er is betaald vragen we altijd zelf nog eens op.
// De site staat op pinloo.nl. Het oude adres blijft ook werken.
const PAGINAS: Record<string, string> = { 'https://pinloo.nl': 'https://pinloo.nl/', 'https://toinejanssenfamilie-design.github.io': 'https://toinejanssenfamilie-design.github.io/Prullebak-zoeker/' }, BASE = Deno.env.get('SUPABASE_URL')!;
const uit = (naam: string) => { try { return Object.values(JSON.parse(Deno.env.get(naam) || '{}'))[0] as string; } catch { return ''; } };
const SLEUTEL = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || uit('SUPABASE_SECRET_KEYS');
const KOP = { 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
const STATUS: Record<string, number> = { TE_VAAK: 429, HEEFT_AL: 409, NIET_INGELOGD: 401, NIET_TE_KOOP: 403, STUK: 500 };
class Fout extends Error {}
const mis = (code: string): never => { throw new Fout(code); };
const stuur = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...KOP, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const geheim = (n: string) => (Deno.env.get(n) || '').trim(), sleutel = () => geheim('CREEM_KEY'), product = () => geheim('CREEM_PRODUCT');
const isTest = () => sleutel().startsWith('creem_test_') && !!product(), teKoop = () => /^creem_(?!test_)/.test(sleutel()) && !!product() && !!geheim('CREEM_WEBHOOK') && geheim('VERKOOP') === 'aan';
const ID = /^[a-z]{2,8}_[A-Za-z0-9]{4,60}$/;

async function sql(naam: string, args: unknown) {
  const r = await fetch(BASE + '/rest/v1/rpc/dienst_betaal_' + naam, { method: 'POST', headers: { apikey: SLEUTEL, 'Content-Type': 'application/json', ...(SLEUTEL.startsWith('eyJ') && { Authorization: 'Bearer ' + SLEUTEL }) }, body: JSON.stringify(args), signal: AbortSignal.timeout(10000) });
  if (!r.ok) { console.error('sql', naam, r.status); mis('STUK'); }
  return r.status === 204 ? null : JSON.parse(await r.text() || 'null');
}
async function wie(req: Request) {
  const at = /^Bearer (\S+)$/.exec(req.headers.get('authorization') || '')?.[1] || ''; if (at.split('.').length !== 3) mis('NIET_INGELOGD');
  const r = await fetch(BASE + '/auth/v1/user', { headers: { apikey: SLEUTEL, Authorization: 'Bearer ' + at }, signal: AbortSignal.timeout(10000) }); if (r.status >= 500) mis('STUK'); if (!r.ok) mis('NIET_INGELOGD');
  const u = await r.json(); return typeof u?.id === 'string' ? u.id as string : mis('NIET_INGELOGD');
}
const creem = (pad: string, body?: unknown) => fetch(`https://${sleutel().startsWith('creem_test_') ? 'test-api' : 'api'}.creem.io/v1/checkouts${pad}`, { method: body ? 'POST' : 'GET', headers: { 'x-api-key': sleutel(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(12000) });
const idVan = (x: any) => typeof x === 'string' ? x : x?.id;

// Haalt een betaling op bij Creem en legt vast hoe het ervoor staat. Alleen een betaalde bestelling van ons eigen product geeft Plus.
async function verwerk(id: string) {
  const r = await creem('?checkout_id=' + encodeURIComponent(id)); if (r.status === 404) return null; if (!r.ok) { console.error('creem', r.status); mis('STUK'); }
  const p = await r.json(); if (p.id !== id) return null;
  const stand = p.status === 'expired' ? 'mislukt' : p.status !== 'completed' || p.order?.status !== 'paid' ? 'open' : idVan(p.product) === product() ? 'betaald' : 'anders';
  return await sql('zet', { p_id: id, p_stand: stand, p_test: p.mode !== 'prod' }) || stand;   // 'terug' blijft 'terug'
}
// Klopt de handtekening (HMAC-SHA256 over de hele tekst)?
async function echt(tekst: string, teken: string) {
  if (!geheim('CREEM_WEBHOOK') || !/^[0-9a-f]{64}$/i.test(teken)) return false; const e = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', e.encode(geheim('CREEM_WEBHOOK')), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', k, Uint8Array.from(teken.match(/../g)!, x => parseInt(x, 16)), e.encode(tekst));
}
async function bericht(tekst: string) {
  const b = JSON.parse(tekst), o = b?.object; if (b?.eventType === 'checkout.completed') { if (ID.test(o?.id) && await sql('bekend', { p_betaling: o.id })) await verwerk(o.id); return; }
  if (b?.eventType !== 'refund.created' && b?.eventType !== 'dispute.created') return;
  const id = idVan(o?.checkout), alles = b.eventType === 'dispute.created' || !(Number(o.refund_amount) < Number(o.order?.amount));   // een deel terug: Plus blijft
  if (ID.test(id) && alles && await sql('bekend', { p_betaling: id })) await sql('zet', { p_id: id, p_stand: 'terug', p_test: o.mode !== 'prod' && sleutel().startsWith('creem_test_') });
}

const ACTIES: Record<string, (b: any, req: Request) => Promise<unknown>> = {
  async stand() { return { koop: teKoop(), test: isTest() }; },
  async koop(b, req) {
    if (!teKoop() && !isTest()) mis('NIET_TE_KOOP'); if (b.akkoord !== true) mis('VERZOEK_ONGELDIG');
    const u = await wie(req), m = await sql('mag', { p_id: u, p_test: isTest() }); if (m !== 'OK') mis(m);
    const r = await creem('', { product_id: product(), request_id: crypto.randomUUID(), success_url: (PAGINAS[req.headers.get('origin') || ''] || PAGINAS['https://pinloo.nl']) + '?betaald=1' });
    const p = await r.json().catch(() => null), link = p?.checkout_url;
    if (!r.ok || !ID.test(p?.id) || !/^https:\/\/([a-z0-9-]+\.)*creem\.io\//.test(link)) { console.error('creem koop', r.status); mis('STUK'); }
    await sql('nieuw', { p_id: u, p_betaling: p.id, p_test: p.mode !== 'prod' }); return { link };
  },
  // Terug van het betalen: kijk zelf, ook als het bericht van Creem nog niet binnen is.
  async kijk(_b, req) { const id = await sql('laatste', { p_id: await wie(req) }); return { stand: id ? await verwerk(id) : null, test: isTest() }; }
};

const herkomst = (req: Request) => { const van = req.headers.get('origin') || ''; return Object.hasOwn(PAGINAS, van) ? van : 'https://pinloo.nl'; };
Deno.serve(async (req: Request) => { const r = await antwoord(req); r.headers.set('Access-Control-Allow-Origin', herkomst(req)); return r; });
async function antwoord(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: KOP });
  const soort = req.headers.get('content-type') || '';
  const teken = req.headers.get('creem-signature');
  if (req.method === 'POST' && teken !== null) {
    try { const tekst = await req.text(); if (tekst.length > 100000 || !await echt(tekst, teken)) return new Response('nee', { status: 401 }); await bericht(tekst); return new Response('ok'); }
    catch { return new Response('later', { status: 503 }); }   // Creem probeert het dan nog eens
  }
  try {
    const van = req.headers.get('origin'); if (req.method !== 'POST' || (van && !Object.hasOwn(PAGINAS, van)) || !soort.startsWith('application/json')) mis('VERZOEK_ONGELDIG');
    const tekst = await req.text(); if (tekst.length > 500) mis('VERZOEK_ONGELDIG'); let b: any = null; try { b = JSON.parse(tekst); } catch { /* hieronder */ }
    if (!b || typeof b !== 'object' || typeof b.actie !== 'string' || !Object.hasOwn(ACTIES, b.actie)) mis('VERZOEK_ONGELDIG');
    return stuur(await ACTIES[b.actie](b, req));
  } catch (e) { const code = e instanceof Fout ? e.message : 'STUK'; if (!(e instanceof Fout)) console.error('fout', (e as Error)?.name); return stuur({ fout: code }, STATUS[code] || 400); }
}
