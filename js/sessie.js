// Inloggen met naam en wachtwoord, of met Google, via Supabase. Alleen de sessie; de pagina staat in js/x-account.js en de database in database/schema.sql.
// De sleutel hieronder is openbaar. Een wachtwoord bewaren we nooit op het toestel.
(function (root) {
  'use strict';
  const BASE = 'https://ppvwlsxonuybcopdvubd.supabase.co', KEY = 'sb_publishable_2QqXrFV77Yc1_z9xbkPFwQ_RaIAsygY', SES = 'pb_x_sessie', CODE = 'pb_x_inlogcode', ER = 'pb_x_account_er', DOMEIN = '@gebruiker.binloo.invalid';
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, drop = k => { try { localStorage.removeItem(k); } catch { /* geen opslag */ } };
  let ses = read(SES), asking = null, note = ''; if (!ses?.at || !ses.rt) ses = null;
  const keep = (d, now = ses) => {
    if (!d?.access_token || !d.refresh_token) throw new Error('geen sessie'); const u = d.user, m = u?.user_metadata;
    ses = { at: d.access_token, rt: d.refresh_token, exp: Date.now() + (d.expires_in || 3600) * 1000, id: u?.id || now?.id, name: String(m?.full_name || m?.name || now?.name || '').slice(0, 80), mail: String(u?.email || now?.mail || '').slice(0, 120) };
    if (ses.mail.endsWith(DOMEIN)) ses.name = ses.mail.slice(0, -DOMEIN.length);   // de naam in user_metadata kan iemand zelf wijzigen
    try { localStorage.setItem(SES, JSON.stringify(ses)); } catch { /* geen opslag: alleen nu ingelogd */ }
  };
  const post = (path, body, at) => fetch(BASE + '/auth/v1/' + path, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(at && { Authorization: 'Bearer ' + at }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000), referrerPolicy: 'no-referrer', credentials: 'omit' });
  function forget() { ses = null; drop(SES); }
  // Geeft een geldige sleutel, of null als je niet bent ingelogd of als het nu niet lukt.
  async function token() {
    await back; if (!ses) return null; if (ses.exp - Date.now() > 60000) return ses.at;
    return asking ||= eenVoorEen(async () => {
      const nu = read(SES); if (!nu?.rt) { ses = null; return null; }   // uitgelogd in een ander tabblad
      ses = nu; if (ses.exp - Date.now() > 60000) return ses.at;        // een ander tabblad was al bezig. Neem altijd de nieuwste rt: een oude nog eens gebruiken logt je overal uit
      try { const r = await post('token?grant_type=refresh_token', { refresh_token: ses.rt }); if (r.ok) { keep(await r.json()); return ses.at; } if (r.status === 400 || r.status === 401 || r.status === 403) forget(); } catch { /* geen internet: later weer */ }
      return null;
    }).finally(() => { asking = null; });
  }
  const eenVoorEen = f => navigator.locks ? navigator.locks.request('binloo-sessie', f) : f();
  root.addEventListener?.('storage', e => { if (e.key === SES || e.key === null) { const n = read(SES); ses = n?.at && n.rt ? n : null; } });

  // ---------- naam en wachtwoord ----------
  const FOUT = {
    NAAM_ONGELDIG: 'Kies een naam van 3 tot 20 tekens: letters, cijfers, - of _.', NAAM_BEZET: 'Deze naam is al bezet. Kies een andere.',
    WACHTWOORD_KORT: 'Gebruik minstens 10 tekens.', WACHTWOORD_LANG: 'Dit wachtwoord is te lang.', WACHTWOORD_ZWAK: 'Dit wachtwoord is makkelijk te raden. Kies een ander.',
    HERSTEL_FOUT: 'De naam of de herstelcode klopt niet.', INLOG_FOUT: 'De naam of het wachtwoord klopt niet.', TE_VAAK: 'Je hebt dit te vaak geprobeerd. Wacht een uur en probeer het opnieuw.', RUSTIG: 'Je hebt dit te vaak geprobeerd. Wacht een paar minuten.',
    NIET_INGELOGD: 'Log opnieuw in.', OPNIEUW_INLOGGEN: 'Log opnieuw in.', GEEN_NET: 'Dat lukt nu niet. Controleer je internet.', STUK: 'Dat lukt nu niet. Probeer het later nog eens.',
    NIEUW_OPGESLAGEN: 'Je nieuwe wachtwoord is opgeslagen. Log er opnieuw mee in.'
  };
  const mis = c => Object.assign(new Error(FOUT[c] || FOUT.STUK), { code: c }), net = p => p.catch(() => { throw mis('GEEN_NET'); });
  const schoon = n => String(n).normalize('NFKC').trim().toLowerCase(), vorm = w => String(w).normalize('NFKC');   // precies zoals de server het doet
  async function dienst(actie, extra, at) {
    const r = await net(fetch(BASE + '/functions/v1/account', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(at && { Authorization: 'Bearer ' + at }) }, body: JSON.stringify({ actie, ...extra }), signal: AbortSignal.timeout(20000), referrerPolicy: 'no-referrer', credentials: 'omit' }));
    const d = await r.json().catch(() => null); if (r.ok && d) return d; throw mis(d?.fout || 'STUK');
  }
  async function inloggen(naam, wachtwoord) {
    naam = schoon(naam); if (!/^[a-z0-9_-]{3,20}$/.test(naam)) throw mis('INLOG_FOUT');
    const r = await net(post('token?grant_type=password', { email: naam + DOMEIN, password: vorm(wachtwoord) })), d = await r.json().catch(() => null);
    if (!r.ok) throw mis(r.status === 429 ? 'RUSTIG' : r.status === 400 ? 'INLOG_FOUT' : 'STUK'); keep(d, null);
  }
  // Geeft de herstelcode. Die staat nergens bewaard: laat hem meteen zien. null: het account is er, maar de code kwam niet aan.
  async function maak(naam, wachtwoord) {
    let code = null; try { code = (await dienst('maak', { naam, wachtwoord })).code; } catch (e) { if (e.code !== 'GEEN_NET') throw e; try { await inloggen(naam, wachtwoord); return null; } catch { throw e; } }
    await inloggen(naam, wachtwoord).catch(() => {}); return code;
  }
  async function herstel(naam, code, wachtwoord) {
    let d; try { d = await dienst('herstel', { naam, code, wachtwoord }); } catch (e) { if (e.code !== 'GEEN_NET') throw e; try { await inloggen(naam, wachtwoord); return null; } catch { throw e; } }   // antwoord kwijt, maar het lukte misschien wel
    await inloggen(naam, wachtwoord).catch(() => {}); return d.code;
  }
  // Voor een nieuw wachtwoord of een nieuwe code moet je je wachtwoord nog eens typen.
  async function opnieuw(wachtwoord) { const naam = ses?.name, oud = ses?.at; if (!naam) throw mis('NIET_INGELOGD'); await inloggen(naam, wachtwoord); if (oud) post('logout?scope=local', {}, oud).catch(() => {}); return naam; }
  async function wachtwoord(oud, nieuw) { const naam = await opnieuw(oud); await dienst('wachtwoord', { wachtwoord: nieuw }, ses.at); await inloggen(naam, nieuw).catch(() => { forget(); throw mis('NIEUW_OPGESLAGEN'); }); }
  async function nieuweCode(ww) { await opnieuw(ww); return (await dienst('code', {}, ses.at)).code; }

  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  async function login() {
    const secret = b64(crypto.getRandomValues(new Uint8Array(32))); localStorage.setItem(CODE, JSON.stringify(secret));
    const hash = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
    location.href = `${BASE}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(new URL('./', location.href).href.split(/[?#]/)[0])}&code_challenge=${hash}&code_challenge_method=s256`;
  }
  // Terug van Google: de code staat in het adres. Die halen we daar meteen weg.
  const back = (async () => {
    const q = new URLSearchParams(location.search), secret = read(CODE); if (!secret || !(q.has('code') || q.has('error'))) return;
    const code = q.get('code'); for (const k of ['code', 'error', 'error_code', 'error_description', 'state', 'sb']) q.delete(k);
    history.replaceState(history.state, '', location.pathname + (q.size ? '?' + q : '')); drop(CODE);
    if (!code) { note = 'Inloggen is niet gelukt. Probeer het nog eens.'; return; }
    try { const r = await post('token?grant_type=pkce', { auth_code: code, code_verifier: secret }); if (!r.ok) throw 0; keep(await r.json(), null); note = 'Je bent ingelogd.'; } catch { note = 'Inloggen is niet gelukt. Probeer het nog eens.'; }
  })();
  // Staat de dienst voor accounts met een naam al aan? Die geeft op deze vraag altijd 400 met VERZOEK_ONGELDIG. Eén keer per start; een ja onthouden we, zodat het ook zonder internet werkt.
  let er = read(ER) === true, gevraagd = null;
  const naamBestaat = () => gevraagd ||= fetch(BASE + '/functions/v1/account', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: '{"actie":"bestaat"}', signal: AbortSignal.timeout(12000), referrerPolicy: 'no-referrer', credentials: 'omit' })
    .then(async r => { const ja = r.status === 400 && (await r.json().catch(() => null))?.fout === 'VERZOEK_ONGELDIG'; if (ja && !er) { er = true; try { localStorage.setItem(ER, 'true'); } catch { /* geen opslag */ } } if (r.status === 404) { er = false; drop(ER); } return er; }).catch(() => er);
  let on = null;
  root.PBSessie = {
    BASE, KEY, token, login, maak, inloggen, herstel, wachtwoord, nieuweCode, naamBestaat, get naamKan() { return er; }, forget, back, get user() { const m = ses?.mail.endsWith(DOMEIN); return ses && { id: ses.id, name: ses.name, mail: m ? '' : ses.mail, soort: m ? 'naam' : 'google' }; }, get note() { const n = note; note = ''; return n; },
    // Direct uitgelogd op dit toestel. Is de sleutel verlopen, dan halen we eerst een nieuwe: anders blijft de sessie bij Supabase bestaan.
    async logout() { const s = ses; forget(); if (!s) return; try { let at = s.at; if (s.exp < Date.now() + 5000) { const r = await post('token?grant_type=refresh_token', { refresh_token: s.rt }); at = r.ok && (await r.json()).access_token; } if (at) await post('logout?scope=local', {}, at); } catch { /* geen internet */ } },
    // Staat inloggen met Google aan bij Supabase? Zo niet, dan laat de app geen knop zien.
    available: () => on ||= fetch(BASE + '/auth/v1/settings', { headers: { apikey: KEY }, signal: AbortSignal.timeout(12000), credentials: 'omit' }).then(r => r.json()).then(d => d?.external?.google === true).catch(() => { on = null; return false; })
  };
})(globalThis);
