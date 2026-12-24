// Edge Function `betaal`: Binloo Plus kopen via Mollie. Deploy met verify_jwt = false: Mollie heeft geen sleutel van ons.
// Geheimen (Supabase, Edge Functions, Secrets): MOLLIE_KEY (test_... of live_...) en VERKOOP. Verkopen kan pas met een live-sleutel en VERKOOP = aan.
// Met een test-sleutel kan alleen iemand met gratis Plus een nepbetaling doen, en die geeft nooit Plus.
// Acties van de app: stand, koop, kijk. Mollie stuurt alleen een nummer; wat er echt is betaald, vragen we altijd zelf bij Mollie op.
const SITE = 'https://toinejanssenfamilie-design.github.io', PAGINA = SITE + '/Prullebak-zoeker/', BASE = Deno.env.get('SUPABASE_URL')!, PRIJS = '2.99';
const uit = (naam: string) => { try { return Object.values(JSON.parse(Deno.env.get(naam) || '{}'))[0] as string; } catch { return ''; } };
const SLEUTEL = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || uit('SUPABASE_SECRET_KEYS');
const KOP = { 'Access-Control-Allow-Origin': SITE, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
const STATUS: Record<string, number> = { TE_VAAK: 429, HEEFT_AL: 409, NIET_INGELOGD: 401, NIET_TE_KOOP: 403, STUK: 500 };
class Fout extends Error {}
const mis = (code: string): never => { throw new Fout(code); };
const stuur = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...KOP, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const mollie = () => (Deno.env.get('MOLLIE_KEY') || '').trim();
const isTest = () => mollie().startsWith('test_'), teKoop = () => mollie().startsWith('live_') && Deno.env.get('VERKOOP') === 'aan';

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
const vraagMollie = (pad: string, body?: unknown) => fetch('https://api.mollie.com/v2/payments' + pad, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + mollie(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(12000) });

// Haalt een betaling op bij Mollie en legt vast hoe het ervoor staat. Alleen een echte betaling van het goede bedrag geeft Plus.
async function verwerk(id: string) {
  const r = await vraagMollie('/' + id); if (r.status === 404) return null; if (!r.ok) { console.error('mollie', r.status); mis('STUK'); }
  const p = await r.json(); if (p.id !== id) return null;
  const goed = p.amount?.currency === 'EUR' && p.amount?.value === PRIJS, terug = Number(p.amountRefunded?.value || 0) + Number(p.amountChargedBack?.value || 0) >= Number(PRIJS);
  const stand = p.status === 'paid' ? !goed ? 'anders' : terug ? 'terug' : 'betaald' : ['failed', 'canceled', 'expired'].includes(p.status) ? 'mislukt' : 'open';
  await sql('zet', { p_id: id, p_stand: stand, p_test: p.mode !== 'live' }); return stand;
}

const ACTIES: Record<string, (b: any, req: Request) => Promise<unknown>> = {
  async stand() { return { koop: teKoop(), test: isTest() }; },
  async koop(b, req) {
    if (!teKoop() && !isTest()) mis('NIET_TE_KOOP'); if (b.akkoord !== true) mis('VERZOEK_ONGELDIG');
    const u = await wie(req), m = await sql('mag', { p_id: u, p_test: isTest() }); if (m !== 'OK') mis(m);
    const r = await vraagMollie('', { amount: { currency: 'EUR', value: PRIJS }, description: 'Binloo Plus, eenmalig', redirectUrl: PAGINA + '?betaald=1', webhookUrl: BASE + '/functions/v1/betaal', locale: 'nl_NL' });
    const p = await r.json().catch(() => null), link = p?._links?.checkout?.href;
    if (!r.ok || !/^tr_[A-Za-z0-9]+$/.test(p?.id) || !/^https:\/\/([a-z0-9-]+\.)*mollie\.com\//.test(link)) { console.error('mollie koop', r.status); mis('STUK'); }
    await sql('nieuw', { p_id: u, p_betaling: p.id, p_test: p.mode !== 'live' }); return { link };
  },
  // Terug van het betalen: kijk zelf, ook als het bericht van Mollie nog niet binnen is.
  async kijk(_b, req) { const id = await sql('laatste', { p_id: await wie(req) }); return { stand: id ? await verwerk(id) : null, test: isTest() }; }
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: KOP });
  const soort = req.headers.get('content-type') || '';
  if (req.method === 'POST' && soort.startsWith('application/x-www-form-urlencoded')) {   // bericht van Mollie
    try {
      const tekst = await req.text(), id = tekst.length < 500 ? new URLSearchParams(tekst).get('id') || '' : '';
      if (/^tr_[A-Za-z0-9]{4,40}$/.test(id) && mollie() && await sql('bekend', { p_betaling: id })) await verwerk(id);
      return new Response('ok');   // ook bij een onbekend nummer
    } catch { return new Response('later', { status: 503 }); }   // Mollie probeert het dan nog eens
  }
  try {
    const van = req.headers.get('origin'); if (req.method !== 'POST' || (van && van !== SITE) || !soort.startsWith('application/json')) mis('VERZOEK_ONGELDIG');
    const tekst = await req.text(); if (tekst.length > 500) mis('VERZOEK_ONGELDIG'); let b: any = null; try { b = JSON.parse(tekst); } catch { /* hieronder */ }
    if (!b || typeof b !== 'object' || typeof b.actie !== 'string' || !Object.hasOwn(ACTIES, b.actie)) mis('VERZOEK_ONGELDIG');
    return stuur(await ACTIES[b.actie](b, req));
  } catch (e) { const code = e instanceof Fout ? e.message : 'STUK'; if (!(e instanceof Fout)) console.error('fout', (e as Error)?.name); return stuur({ fout: code }, STATUS[code] || 400); }
});
