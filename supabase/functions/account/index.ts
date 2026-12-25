// Edge Function `account`. Deploy met verify_jwt = false: wie een account maakt heeft nog geen sleutel.
// Acties: maak, herstel, wachtwoord, code. Log hier nooit de inhoud van een verzoek.
const APPS = ['https://pinloo.nl', 'https://toinejanssenfamilie-design.github.io', 'capacitor://localhost'], DOMEIN = '@gebruiker.binloo.invalid', BASE = Deno.env.get('SUPABASE_URL')!;
const uit = (naam: string) => { try { return Object.values(JSON.parse(Deno.env.get(naam) || '{}'))[0] as string; } catch { return ''; } };
const SLEUTEL = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || uit('SUPABASE_SECRET_KEYS');
const KOP = { 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
const STATUS: Record<string, number> = { TE_VAAK: 429, NAAM_BEZET: 409, NIET_INGELOGD: 401, OPNIEUW_INLOGGEN: 403, STUK: 500 };
class Fout extends Error {}
const mis = (code: string): never => { throw new Fout(code); };
// De website of de iPhone-app. Een ander adres krijgt het adres van de website terug, dus dan weigert de browser.
const kop = (req: Request) => ({ ...KOP, 'Access-Control-Allow-Origin': APPS.find(a => a === req.headers.get('origin')) || APPS[0] });
const stuur = (req: Request, d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...kop(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// Sleutel van de dienst. Een oude sleutel (JWT) moet ook in Authorization, een nieuwe (sb_secret_) juist niet.
const dienst = (pad: string, method: string, body?: unknown) => fetch(BASE + pad, { method, headers: { apikey: SLEUTEL, 'Content-Type': 'application/json', ...(SLEUTEL.startsWith('eyJ') && { Authorization: 'Bearer ' + SLEUTEL }) }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000) });
async function sql(naam: string, args: unknown) {
  const r = await dienst('/rest/v1/rpc/dienst_account_' + naam, 'POST', args);
  if (!r.ok) { console.error('sql', naam, r.status); mis('STUK'); }
  return r.status === 204 ? null : JSON.parse(await r.text() || 'null');
}

const GEEN = new Set(['admin', 'administrator', 'beheer', 'beheerder', 'binloo', 'bakbij', 'support', 'help', 'hulp', 'info', 'root', 'system', 'systeem', 'moderator', 'service', 'supabase', 'google', 'null', 'undefined']);
function leesNaam(x: unknown) {
  const n = typeof x === 'string' && x.length <= 60 ? x.normalize('NFKC').trim().toLowerCase() : '';
  // Minstens één letter: zo kiest niemand per ongeluk een telefoonnummer.
  return /^[a-z0-9][a-z0-9_-]{1,18}[a-z0-9]$/.test(n) && /[a-z]/.test(n) ? n : mis('NAAM_ONGELDIG');
}
const ZWAK = /^(.)\1+$|^(..?.?)\2+$|^(?:0?123456789\d*|9876543210?|qwertyuiop.{0,3}|azertyuiop.{0,3}|(?:wachtwoord|password|welkom|welcome|geheim|qwerty|iloveyou|binloo|prullenbak)[\d!?.]*)$/;
function leesWachtwoord(x: unknown, naam: string) {
  if (typeof x !== 'string' || x.length > 300) return mis('WACHTWOORD_LANG');
  const w = x.normalize('NFKC'), laag = w.toLowerCase();
  if ([...w].length < 10) mis('WACHTWOORD_KORT');
  if (new TextEncoder().encode(w).length > 72) mis('WACHTWOORD_LANG');   // bcrypt kijkt niet verder dan 72 bytes
  if (ZWAK.test(laag) || laag.replaceAll(naam, '').length < 6) mis('WACHTWOORD_ZWAK');
  return w;
}
const ABC = '0123456789abcdefghjkmnpqrstvwxyz';   // 32 tekens, zonder i, l, o en u
const maakCode = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => ABC[b & 31]).join('');
const toonCode = (c: string) => c.toUpperCase().match(/.{5}/g)!.join('-');
const leesCode = (x: unknown) => typeof x === 'string' && x.length <= 60 ? x.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/o/g, '0').replace(/[il]/g, '1') : '';
const hash = async (c: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('binloo-herstel:' + c)))].map(b => b.toString(16).padStart(2, '0')).join('');

async function zetWachtwoord(id: string, password: string) {
  const r = await dienst('/auth/v1/admin/users/' + id, 'PUT', { password }); if (r.ok) return;
  const d = await r.json().catch(() => null); if (d?.error_code === 'weak_password') mis('WACHTWOORD_ZWAK'); console.error('wachtwoord', r.status, d?.error_code); mis('STUK');
}
// Wie is dit, en typte die net nog het wachtwoord? De app logt daarvoor vlak ervoor opnieuw in.
async function pasIngelogd(req: Request) {
  const at = /^Bearer (\S+)$/.exec(req.headers.get('authorization') || '')?.[1] || ''; if (at.split('.').length !== 3) mis('NIET_INGELOGD');
  const r = await fetch(BASE + '/auth/v1/user', { headers: { apikey: SLEUTEL, Authorization: 'Bearer ' + at }, signal: AbortSignal.timeout(10000) }); if (r.status >= 500) mis('STUK'); if (!r.ok) mis('NIET_INGELOGD');
  const u = await r.json(); if (!String(u?.email).endsWith(DOMEIN)) mis('VERZOEK_ONGELDIG');   // Google-account: heeft geen wachtwoord bij ons
  const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(at.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0))));   // echtheid is hierboven door Supabase gecontroleerd
  if (!Array.isArray(c.amr) || !c.amr.some((a: any) => a?.method === 'password' && Date.now() / 1000 - a.timestamp < 300)) mis('OPNIEUW_INLOGGEN');
  return { id: u.id as string, naam: String(u.email).slice(0, -DOMEIN.length) };
}

const ACTIES: Record<string, (b: any, ip: string, req: Request) => Promise<unknown>> = {
  async maak(b, ip) {
    const naam = leesNaam(b.naam), password = leesWachtwoord(b.wachtwoord, naam); if (GEEN.has(naam)) mis('NAAM_BEZET');
    const id = crypto.randomUUID(), code = maakCode(), s = await sql('reserveer', { p_ip: ip, p_naam: naam, p_id: id, p_code: await hash(code) }); if (s !== 'OK') mis(s);
    const r = await dienst('/auth/v1/admin/users', 'POST', { id, email: naam + DOMEIN, password, email_confirm: true, user_metadata: { full_name: naam } });
    if (!r.ok) {
      const d = await r.json().catch(() => null); await sql('vrij', { p_id: id }).catch(() => {});
      if (d?.error_code === 'weak_password') mis('WACHTWOORD_ZWAK'); if (d?.error_code === 'email_exists') mis('NAAM_BEZET');
      console.error('maak', r.status, d?.error_code); mis('STUK');
    }
    return { naam, code: toonCode(code) };
  },
  async herstel(b, ip) {
    let naam = ''; try { naam = leesNaam(b.naam); } catch { mis('HERSTEL_FOUT'); }
    const password = leesWachtwoord(b.wachtwoord, naam), oud = leesCode(b.code); if (oud.length !== 20) mis('HERSTEL_FOUT');
    const s = await sql('herstel', { p_ip: ip, p_naam: naam, p_code: await hash(oud) }); if (!s?.id) mis(s?.fout || 'STUK');
    await zetWachtwoord(s.id, password);   // eerst het wachtwoord, dan pas de oude code ongeldig: mislukt het, dan kun je het nog eens proberen
    return { naam, code: await nieuw(s.id, true) };
  },
  async wachtwoord(b, _ip, req) {
    const u = await pasIngelogd(req), password = leesWachtwoord(b.wachtwoord, u.naam); await zetWachtwoord(u.id, password);
    await sql('zet', { p_id: u.id, p_code: null, p_uit: true }); return { naam: u.naam };
  },
  async code(_b, _ip, req) { const u = await pasIngelogd(req), code = await nieuw(u.id, false); return code ? { naam: u.naam, code } : mis('STUK'); }
};
// Geeft null als opslaan niet lukt. De oude code blijft dan geldig.
async function nieuw(id: string, uitloggen: boolean) {
  const code = maakCode(); try { return await sql('zet', { p_id: id, p_code: await hash(code), p_uit: uitloggen }) ? toonCode(code) : null; } catch { return null; }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: kop(req) });
  try {
    const van = req.headers.get('origin'); if (req.method !== 'POST' || (van && !APPS.includes(van)) || !req.headers.get('content-type')?.startsWith('application/json') || Number(req.headers.get('content-length')) > 2000) mis('VERZOEK_ONGELDIG');
    const tekst = await req.text(); if (tekst.length > 2000) mis('VERZOEK_ONGELDIG');
    let b: any = null; try { b = JSON.parse(tekst); } catch { /* hieronder */ }
    if (!b || typeof b !== 'object' || typeof b.actie !== 'string' || !Object.hasOwn(ACTIES, b.actie)) mis('VERZOEK_ONGELDIG');
    const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0] || '';
    return stuur(req, await ACTIES[b.actie](b, ip, req));
  } catch (e) {
    const code = e instanceof Fout ? e.message : 'STUK'; if (!(e instanceof Fout)) console.error('fout', (e as Error)?.name);
    return stuur(req, { fout: code }, STATUS[code] || 400);
  }
});
