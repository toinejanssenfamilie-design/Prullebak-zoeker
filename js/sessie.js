// Inloggen met Google via Supabase. Alleen de sessie; de pagina staat in js/x-account.js en de database in database/schema.sql.
// De sleutel hieronder is openbaar. Het wachtwoord van Google ziet de app nooit.
(function (root) {
  'use strict';
  const BASE = 'https://ppvwlsxonuybcopdvubd.supabase.co', KEY = 'sb_publishable_2QqXrFV77Yc1_z9xbkPFwQ_RaIAsygY', SES = 'pb_x_sessie', CODE = 'pb_x_inlogcode';
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, drop = k => { try { localStorage.removeItem(k); } catch { /* geen opslag */ } };
  let ses = read(SES), asking = null, note = ''; if (!ses?.at || !ses.rt) ses = null;
  const keep = (d, now = ses) => {
    if (!d?.access_token || !d.refresh_token) throw new Error('geen sessie'); const u = d.user, m = u?.user_metadata;
    ses = { at: d.access_token, rt: d.refresh_token, exp: Date.now() + (d.expires_in || 3600) * 1000, id: u?.id || now?.id, name: String(m?.full_name || m?.name || now?.name || '').slice(0, 80), mail: String(u?.email || now?.mail || '').slice(0, 120) };
    localStorage.setItem(SES, JSON.stringify(ses));
  };
  const post = (path, body, at) => fetch(BASE + '/auth/v1/' + path, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(at && { Authorization: 'Bearer ' + at }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000), referrerPolicy: 'no-referrer', credentials: 'omit' });
  function forget() { ses = null; drop(SES); }
  // Geeft een geldige sleutel, of null als je niet bent ingelogd of als het nu niet lukt.
  async function token() {
    await back; if (!ses) return null; if (ses.exp - Date.now() > 60000) return ses.at;
    return asking ||= (async () => {
      const newer = read(SES); if (newer?.exp - Date.now() > 60000) { ses = newer; return ses.at; }   // een ander tabblad was al bezig
      try { const r = await post('token?grant_type=refresh_token', { refresh_token: ses.rt }); if (r.ok) { keep(await r.json()); return ses.at; } if (r.status === 400 || r.status === 401 || r.status === 403) forget(); } catch { /* geen internet: later weer */ }
      return null;
    })().finally(() => { asking = null; });
  }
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
  let on = null;
  root.PBSessie = {
    BASE, KEY, token, login, forget, back, get user() { return ses && { id: ses.id, name: ses.name, mail: ses.mail }; }, get note() { const n = note; note = ''; return n; },
    async logout() { const at = ses?.at; forget(); if (at) try { await post('logout?scope=local', {}, at); } catch { /* sleutel verloopt vanzelf */ } },
    // Staat inloggen met Google aan bij Supabase? Zo niet, dan laat de app geen knop zien.
    available: () => on ||= fetch(BASE + '/auth/v1/settings', { headers: { apikey: KEY }, signal: AbortSignal.timeout(12000), credentials: 'omit' }).then(r => r.json()).then(d => d?.external?.google === true).catch(() => { on = null; return false; })
  };
})(globalThis);
