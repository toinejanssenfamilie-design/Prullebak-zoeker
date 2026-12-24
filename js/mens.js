// Bakken en toiletten van gebruikers, en "staat hij er nog?". Staat in een database bij Supabase (zie database/schema.sql).
// De openbare sleutel (js/sessie.js) mag alleen de functies aanroepen die daar klaarstaan. Ben je ingelogd, dan telt je account.
(function (root) {
  'use strict';
  const S = root.PBSessie, URL_ = S.BASE + '/rest/v1/rpc/', DEV = 'pb_x_toestel', FRESH = 3 * 60000;
  const FOUT = {
    TOESTEL_ONGELDIG: 'Er ging iets mis. Sluit de app en probeer het opnieuw.', SOORT_ONGELDIG: 'Kies eerst een soort.', PLEK_ONGELDIG: 'Dit werkt alleen in Nederland.',
    GPS_ONNAUWKEURIG: 'Je locatie is nog niet precies genoeg. Wacht even, liefst buiten, en probeer het opnieuw.', NIET_INGELOGD: 'Log opnieuw in.', TE_VAAK: 'Je hebt dit vandaag al vaak gedaan. Probeer het later nog eens.', DUBBEL: 'Deze staat er al.',
    PLEK_WEG: 'Deze plek is al weg.', EIGEN_PLEK: 'Je hebt deze zelf toegevoegd. Iemand anders moet hem bevestigen.', TE_VER: 'Je staat er te ver vanaf. Ga er dichterbij staan.', ZELFDE_NETWERK: 'Iemand met een ander internet moet deze bevestigen.', STEM_ONGELDIG: 'Dit lukt niet bij deze bak.',
    SPELNAAM_ONGELDIG: 'Kies een naam van 3 tot 16 letters of cijfers, zonder spaties.', SPELNAAM_BEZET: 'Deze spelnaam is al bezet. Kies een andere.', SPELNAAM_NIET_GOED: 'Deze naam kan niet. Kies een andere.', SPEEL_NIET_MEE: 'Doe eerst mee met het spel, bij Meer.', GEEN_PLUS: 'Dit hoort bij Binloo Plus.', STIJL_ONGELDIG: 'Deze vlag kan niet. Kies een andere.', AL_IN_TEAM: 'Je zit al in een team.', TEAM_VOL: 'Dit team zit vol. Er passen 10 mensen in.', TEAMNAAM_BEZET: 'Deze teamnaam is al bezet. Kies een andere.', TE_SNEL: 'Dat ging te snel. Probeer het straks nog eens.'
  };
  // Geheime code van dit toestel, zodat je je eigen plekken kunt weghalen. Pas gemaakt als je iets toevoegt of stemt.
  let memory = '';
  function device(make) {
    let d = memory; try { d = localStorage.getItem(DEV) || d; } catch { /* geen opslag */ }
    if (!/^[0-9a-f]{64}$/.test(d)) d = '';
    if (!d && make) { d = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join(''); memory = d; try { localStorage.setItem(DEV, d); } catch { /* alleen nu */ } }
    return d || null;
  }
  async function call(name, args = {}) {
    const at = await S.token(); let r; try { r = await fetch(URL_ + name, { method: 'POST', headers: { apikey: S.KEY, ...(at && { Authorization: 'Bearer ' + at }), 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(12000), referrerPolicy: 'no-referrer', credentials: 'omit' }); } catch { throw new Error('Dat lukt nu niet. Controleer je internet.'); }
    const d = await r.json().catch(() => null); if (r.ok) return d;
    throw Object.assign(new Error(Object.hasOwn(FOUT, d?.message) ? FOUT[d.message] : 'Dat lukt nu niet. Probeer het later nog eens.'), { code: d?.message });
  }

  // ---------- ophalen per vakje ----------
  const got = new Map(), okId = /^(node|way|relation|bgt|heemstede|gemeente|mens)\/\d{1,16}$/;   // vakje -> { at, spots, votes }
  let running = Promise.resolve();
  const okSpot = s => s && Number.isFinite(s.id) && Number.isFinite(s.lat) && Number.isFinite(s.lon) && (s.type === 'wc' || s.type === 'hond' || Object.hasOwn(PB.TYPES, s.type));
  function push() { const spots = [], votes = new Map(), reports = new Map(); for (const g of got.values()) { spots.push(...g.spots); for (const v of g.votes) votes.set(v.t, v); for (const m of g.reports) reports.set(m.t, m); } PBLijst.share(spots, votes, reports); }
  async function fetchBox(keys) {
    const r = keys.map(PB.vakRand), b = { min_lat: Math.min(...r.map(x => x.south)), min_lon: Math.min(...r.map(x => x.west)), max_lat: Math.max(...r.map(x => x.north)), max_lon: Math.max(...r.map(x => x.east)) };
    const d = await call('binloo_area', { ...b, p_device: device(false) }), at = Date.now(), fresh = Object.fromEntries(keys.map(k => [k, { at, met: keys, spots: [], votes: [], reports: [] }]));
    for (const s of Array.isArray(d?.spots) ? d.spots.filter(okSpot) : []) fresh[PB.vakVan(s)]?.spots.push(s);
    // Stemmen hebben geen plek; we hangen ze aan het eerste vakje van deze vraag.
    fresh[keys[0]].votes = (Array.isArray(d?.votes) ? d.votes : []).filter(v => v && okId.test(v.t));
    fresh[keys[0]].reports = (Array.isArray(d?.reports) ? d.reports : []).filter(m => m && okId.test(m.t));
    for (const k of keys) got.set(k, fresh[k]);
  }
  // Haalt op wat nieuw of ouder dan drie minuten is. Lukt het niet, dan werkt de rest van de app gewoon door.
  function load(keys, again) {
    const want = [...new Set(keys.filter(k => again || !(Date.now() - got.get(k)?.at < FRESH)).flatMap(k => [k, ...(got.get(k)?.met || [])]))]; if (!want.length) return running;
    for (const k of want) got.set(k, { spots: [], votes: [], reports: [], ...got.get(k), at: Date.now() });   // niet dubbel vragen
    return running = running.then(async () => {
      const groups = []; for (const k of want.sort()) { const r = PB.vakRand(k), g = groups.find(g => { const a = [...g, k].map(PB.vakRand); return Math.max(...a.map(x => x.north)) - Math.min(...a.map(x => x.south)) <= .45 && Math.max(...a.map(x => x.east)) - Math.min(...a.map(x => x.west)) <= .75; }); if (g) g.push(k); else groups.push([k]); }
      let ok = true; for (const g of groups) try { await fetchBox(g); } catch { ok = false; for (const k of g) { const x = got.get(k); if (x) x.at = Date.now() - FRESH + 20000; } break; }
      if (got.size > 150) for (const k of [...got.keys()].slice(0, got.size - 150)) got.delete(k);
      push(); return ok;
    });
  }
  const around = p => PBLijst.within(p, 300), gps = m => ({ p_lat: m.lat, p_lon: m.lon, p_accuracy: m.acc });
  const refresh = p => load([...new Set([PB.vakVan(p), ...around(p)])], true);
  const did = kind => root.dispatchEvent?.(new CustomEvent('binloo-mee', { detail: kind }));   // voor de badges
  root.PBMens = {
    load,
    async add(type, me) { const id = await call('binloo_add', { p_device: device(true), p_type: type, ...gps(me) }); did('erbij'); await refresh(me); return 'mens/' + id; },
    async confirm(b, me) { await call('binloo_confirm', { p_device: device(true), p_id: +b.id.split('/')[1], ...gps(me) }); did('check'); await refresh(b); },
    async vote(b, gone, me) { const eerste = !b.seen?.mine; await call('binloo_vote', { p_device: device(true), p_target: b.id, p_gone: gone, p_lat: b.lat, p_lon: b.lon, p_user_lat: me.lat, p_user_lon: me.lon, p_accuracy: me.acc }); if (eerste) did('check'); await refresh(b); },
    // kind: vol, kapot of goed (goed haalt de meldingen weg)
    async report(b, kind, me) { await call('binloo_report', { p_device: device(true), p_target: b.id, p_kind: kind, p_lat: b.lat, p_lon: b.lon, p_user_lat: me.lat, p_user_lon: me.lon, p_accuracy: me.acc }); if (kind !== 'goed') did('meld'); await refresh(b); },
    async remove(b) { await call('binloo_remove', { p_device: device(true), p_id: +b.id.split('/')[1] }); await refresh(b); },
    async wipe() { const d = device(false); if (d || S.user) await call('binloo_wipe', { p_device: d }); },
    call, async link() { const d = device(false); if (d) await call('binloo_account_link', { p_device: d }); },
    fresh() { if (got.size) load([...got.keys()], true); },
    can: b => okId.test(b.id)
  };
})(globalThis);
