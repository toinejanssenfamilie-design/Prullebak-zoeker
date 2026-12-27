// Toiletten van gebruikers, sterren, aanvullingen en "is hij er nog?". Staat in een database bij Supabase (zie database/schema.sql).
// De openbare sleutel (js/sessie.js) mag alleen de functies aanroepen die daar klaarstaan. Ben je ingelogd, dan telt je account.
(function (root) {
  'use strict';
  const S = root.PBSessie, URL_ = S.BASE + '/rest/v1/rpc/', DEV = 'pb_x_toestel', FRESH = 3 * 60000;
  const FOUT = {
    TOESTEL_ONGELDIG: 'Er ging iets mis. Sluit de app en probeer het opnieuw.', SOORT_ONGELDIG: 'Kies eerst een soort.', PLEK_ONGELDIG: 'Dit werkt alleen in Nederland, België, Duitsland, het VK en op Madeira.',
    GPS_ONNAUWKEURIG: 'Je locatie is nog niet precies genoeg. Wacht even, liefst buiten, en probeer het opnieuw.', NIET_INGELOGD: 'Log opnieuw in.', TE_VAAK: 'Je hebt dit vandaag al vaak gedaan. Probeer het later nog eens.', DUBBEL: 'Deze staat er al.', UIT: 'Dit staat nu even uit.', WAARDE_ONGELDIG: 'Dit kan niet worden bewaard.', GEEN_BAAS: 'Dit mag alleen de baas.',
    PLEK_WEG: 'Deze plek is al weg.', EIGEN_PLEK: 'Je hebt deze zelf toegevoegd. Iemand anders moet hem bevestigen.', TE_VER: 'Je staat er te ver vanaf. Ga er dichterbij staan.', ZELFDE_NETWERK: 'Iemand met een ander internet moet deze bevestigen.', STEM_ONGELDIG: 'Dit lukt niet bij deze plek.', PRIJS_ONGELDIG: 'Vul een prijs in tot 10 euro.', TIJD_ONGELDIG: 'Deze openingstijd klopt niet.',
    GEEN_PLUS: 'Dit hoort bij Pinloo Plus.', NAAM_ONGELDIG: 'Kies een naam van 2 tot 16 letters of cijfers.', NAAM_NIET_GOED: 'Deze naam kan niet. Kies een andere.', GROEP_WEG: 'Deze groep is gestopt of bestaat niet.', GROEP_VOL: 'Deze groep zit vol. Er passen 20 mensen in.', NIET_IN_GROEP: 'Je zit niet meer in deze groep.', AL_GROEP: 'Je hebt al een groep. Stop die eerst.'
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
  const got = new Map(), okId = /^(node|way|relation|bgt|heemstede|gemeente|mens)\/\d{1,16}$/;   // vakje -> { at, spots, votes, reports, sterren, infos }
  let running = Promise.resolve();
  const okSpot = s => s && Number.isFinite(s.id) && Number.isFinite(s.lat) && Number.isFinite(s.lon) && Object.hasOwn(PB.TYPES, s.type);
  const LOS = ['votes', 'reports', 'sterren', 'infos', 'dicht'], leeg = () => ({ spots: [], votes: [], reports: [], sterren: [], infos: [], dicht: [] });
  // Twee vragen kunnen hetzelfde toilet bevatten, want hun gebieden overlappen. Het nieuwste antwoord telt.
  let vraag = 0;
  // Wat je zelf net deed, zie je meteen. Opslaan gaat op de achtergrond; lukt dat niet, dan draaien we het terug en krijg je de fout te zien.
  const los = new Map(), beurt = new Map();   // soort|toilet -> { n, t, rij }; toilet -> de laatste opdracht
  function push() { const d = { spots: [], ...Object.fromEntries(LOS.map(n => [n, new Map()])) }; for (const g of [...got.values()].sort((a, b) => (a.nr || 0) - (b.nr || 0))) { d.spots.push(...g.spots); for (const n of LOS) for (const x of g[n]) d[n].set(x.t, x); } for (const x of los.values()) { if (x.rij) d[x.n].set(x.t, x.rij); else d[x.n].delete(x.t); } PBLijst.share(d); }
  async function fetchBox(keys) {
    const r = keys.map(PB.vakRand), b = { min_lat: Math.min(...r.map(x => x.south)), min_lon: Math.min(...r.map(x => x.west)), max_lat: Math.max(...r.map(x => x.north)), max_lon: Math.max(...r.map(x => x.east)) };
    const d = await call('binloo_area', { ...b, p_device: device(false) }), at = Date.now(), nr = ++vraag, fresh = Object.fromEntries(keys.map(k => [k, { at, nr, met: keys, ...leeg() }]));
    if (d && root.PBMens.nieuw !== ('sterren' in d)) { root.PBMens.nieuw = 'sterren' in d; root.dispatchEvent?.(new Event('binloo-nieuw')); }   // kent de database sterren en groepen al?
    for (const s of Array.isArray(d?.spots) ? d.spots.filter(okSpot) : []) fresh[PB.vakVan(s)]?.spots.push(s);
    // De rest heeft geen plek; we hangen het aan het eerste vakje van deze vraag.
    for (const n of LOS) fresh[keys[0]][n] = (Array.isArray(d?.[n]) ? d[n] : []).filter(x => x && okId.test(x.t));
    for (const k of keys) got.set(k, fresh[k]);
  }
  // Haalt op wat nieuw of ouder dan drie minuten is. Lukt het niet, dan werkt de rest van de app gewoon door.
  function load(keys, again) {
    const want = [...new Set(keys.filter(k => again || !(Date.now() - got.get(k)?.at < FRESH)).flatMap(k => [k, ...(got.get(k)?.met || [])]))]; if (!want.length) return running;
    for (const k of want) got.set(k, { ...leeg(), ...got.get(k), at: Date.now() });   // niet dubbel vragen
    return running = running.then(async () => {
      const groups = []; for (const k of want.sort()) { const r = PB.vakRand(k), g = groups.find(g => { const a = [...g, k].map(PB.vakRand); return Math.max(...a.map(x => x.north)) - Math.min(...a.map(x => x.south)) <= .45 && Math.max(...a.map(x => x.east)) - Math.min(...a.map(x => x.west)) <= .75; }); if (g) g.push(k); else groups.push([k]); }
      let ok = true; for (const g of groups) try { await fetchBox(g); } catch { ok = false; for (const k of g) { const x = got.get(k); if (x) x.at = Date.now() - FRESH + 20000; } break; }
      if (got.size > 150) for (const k of [...got.keys()].slice(0, got.size - 150)) got.delete(k);
      push(); return ok;
    });
  }
  const around = p => PBLijst.within(p, 300), gps = m => ({ p_lat: m.lat, p_lon: m.lon, p_accuracy: m.acc }), bij = (b, m) => ({ p_lat: b.lat, p_lon: b.lon, p_user_lat: m.lat, p_user_lon: m.lon, p_accuracy: m.acc });
  // Na iets doen bij een toilet: vergeet eerst wat we er in andere vakjes nog van wisten, anders blijft een oud antwoord staan.
  const refresh = p => { if (p.id) for (const g of got.values()) for (const n of LOS) g[n] = g[n].filter(x => x.t !== p.id); return load([...new Set([PB.vakVan(p), ...around(p)])], true); };
  async function direct(b, n, rij, naam, args) {
    const sleutel = n + '|' + b.id, nu = { n, t: b.id, rij }; los.set(sleutel, nu); push(); const geldt = () => los.get(sleutel) === nu;
    const stuur = async () => { if (!geldt()) return; try { await call(naam, args); } catch (e) { if (e.code) throw e; await new Promise(ok => setTimeout(ok, 1200)); if (geldt()) await call(naam, args); } };   // mobiel internet hapert vaak even: één keer opnieuw. Tik je snel door, dan sturen we alleen de laatste
    const werk = (beurt.get(b.id) || Promise.resolve()).catch(() => {}).then(stuur); beurt.set(b.id, werk);
    try { await werk; } catch (e) { if (geldt()) { los.delete(sleutel); push(); } throw e; } finally { if (beurt.get(b.id) === werk) beurt.delete(b.id); }
    refresh(b).then(ok => { if (ok && geldt()) { los.delete(sleutel); push(); } }, () => {});
  }
  const did = kind => root.dispatchEvent?.(new CustomEvent('binloo-mee', { detail: kind }));
  root.PBMens = {
    load,
    async add(type, me) { const id = await call('binloo_add', { p_device: device(true), p_type: type, ...gps(me) }); did('erbij'); await refresh(me); return 'mens/' + id; },
    async confirm(b, me) { await call('binloo_confirm', { p_device: device(true), p_id: +b.id.split('/')[1], ...gps(me) }); did('check'); await refresh(b); },
    async vote(b, gone, me) { const eerste = !b.seen?.mine; await call('binloo_vote', { p_device: device(true), p_target: b.id, p_gone: gone, p_lat: b.lat, p_lon: b.lon, p_user_lat: me.lat, p_user_lon: me.lon, p_accuracy: me.acc }); if (eerste) did('check'); await refresh(b); },
    // sterren: 1 tot 5, of 0 om je sterren weg te halen
    ster(b, n) {
      const s = b.ster || { g: 0, n: 0, mijn: 0 }, m = s.n - (s.mijn ? 1 : 0) + (n ? 1 : 0), rij = m > 0 ? { t: b.id, g: Math.round((s.g * s.n - s.mijn + n) / m * 10) / 10, n: m, mijn: n || null } : null;
      return direct(b, 'sterren', rij, 'binloo_ster', { p_device: device(true), p_target: b.id, p_ster: n, p_lat: b.lat, p_lon: b.lon, p_user_lat: null, p_user_lon: null, p_accuracy: null });
    },
    // wat: { voor: 'm' | 'v' | 'b' | null, prijs: centen of null, open: '24/7' | '08:00-20:00' | null }
    aanvul(b, w, me, baas) {
      const oud = b.aanvul, leeg_ = !w.voor && w.prijs == null && !w.open, n = (oud?.n || 0) - (oud?.mijn ? 1 : 0) + (leeg_ ? 0 : 1), r = oud?.rij || {}, rij = n > 0 ? { t: b.id, voor: w.voor || r.voor || null, prijs: w.prijs ?? r.prijs ?? null, open: w.open || r.open || null, n, mijn: leeg_ ? null : w, baas: !!(baas || r.baas) } : null;
      return direct(b, 'infos', rij, 'binloo_aanvul', { p_device: device(true), p_target: b.id, p_voor: w.voor, p_prijs: w.prijs, p_open: w.open, ...bij(b, me || { lat: null, lon: null, acc: null }) });
    },
    // kind: kapot of goed (goed haalt de meldingen weg)
    async report(b, kind, me) { await call('binloo_report', { p_device: device(true), p_target: b.id, p_kind: kind, p_lat: b.lat, p_lon: b.lon, p_user_lat: me.lat, p_user_lon: me.lon, p_accuracy: me.acc }); if (kind !== 'goed') did('meld'); await refresh(b); },
    async remove(b) { await call('binloo_remove', { p_device: device(true), p_id: +b.id.split('/')[1] }); await refresh(b); },
    async wipe() { const d = device(false); if (d || S.user) await call('binloo_wipe', { p_device: d }); },
    ververs: refresh, direct, nieuw: null, call, device, async link() { const d = device(false); if (d) await call('binloo_account_link', { p_device: d }); },
    fresh() { if (got.size) load([...got.keys()], true); },
    can: b => okId.test(b.id)
  };
})(globalThis);
