// Verover je stad: gooi iets weg en de bak is van jou, tot iemand anders hem pakt. Alleen met een account, en alleen als je zelf meedoet.
// De regels staan op de server (database/schema.sql, deel "spel"). Hier alleen het scherm en de vlaggen.
(function () {
  'use strict';
  const A = window.PBApp, S = window.PBSessie, M = window.PBMens; if (!A || !S || !M) return;
  const { el, btn, ic } = A, NAAM = 'Verover je stad', DICHT = 50, VANAF = 15, HOOGUIT = 90;
  const KLEUR = [['#c2185b', 'Roze'], ['#1b63b8', 'Blauw'], ['#b93f04', 'Oranje'], ['#6a3fb5', 'Paars'], ['#00705f', 'Groen'], ['#3b4650', 'Grijs'], ['#a32020', 'Rood'], ['#7d5200', 'Bruin']];
  const mem = A.data('spel', { vlaggen: true, tip: false });
  A.addIcon('sp-vlag', '<path d="M6 21V4M6 4.500h12l-2.500 4 2.500 4H6"/>');
  let ik = null, wie = null, bezig = false, host = null, waar = 'buurt', bewerk = false, stoppen = false;   // ik: { naam, kleur, aantal } of null
  const speelt = () => !!(ik && S.user && wie === S.user.id);
  const bakken = n => n === 1 ? '1 bak' : `${n} bakken`;
  // Eigen vlag (Plus): een teken in plaats van je letter, en een versiering eromheen.
  const TEKEN = [['Je letter'], ['Ster', 'm12 3 2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L12 16.800l-5.400 2.900 1.100-6.100-4.500-4.200 6.100-.8z'], ['Bliksem', 'M13 2 5 13.500h6L10 22l8.500-12H12z'], ['Hart', 'M12 20.500S3.500 15.500 3.500 9.500a4.500 4.500 0 0 1 8.500-2 4.500 4.500 0 0 1 8.500 2c0 6-8.500 11-8.500 11z'], ['Vlam', 'M12 2.500c1 4 5.500 6 5.500 11.500a5.500 5.500 0 0 1-11 0c0-2 1-3.500 2-4.500 0 2 1 3 2 3 1.500-2-1-5 1.500-10z'], ['Diamant', 'M7 4h10l4 5.500L12 21 3 9.500z'], ['Kroon', 'M3.500 18.500 2.500 7l5.500 4.500L12 4l4 7.500L21.500 7l-1 11.500z'], ['Maan', 'M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z'], ['Raket', 'M12 2c3.500 2.500 5 6 4.500 10l2.500 3v4l-4-2H9l-4 2v-4l2.500-3C7 8 8.500 4.500 12 2z']];
  const STIJL = ['Gewoon', 'Goud', 'Vuur', 'Neon', 'Kroon'];
  TEKEN.forEach(([, d], i) => d && A.addIcon('sp-t' + i, `<path fill="currentColor" d="${d}"/>`));
  const vlag = (naam, k, teken = 0, stijl = 0) => { const v = el('span', { className: 'sp-vlag' + (stijl > 0 && stijl < STIJL.length ? ' sp-s' + stijl : ''), translate: false, 'aria-hidden': 'true' }, TEKEN[teken]?.[1] ? ic('sp-t' + teken) : [...naam][0].toUpperCase()); v.style.setProperty('--sp', (KLEUR[k] || KLEUR[0])[0]); return v; };

  // ---------- wie ben ik ----------
  async function haalIk() {
    const id = S.user?.id; if (!id) { ik = wie = null; vlaggen(); return; }
    const d = await M.call('binloo_spel_ik'); if (S.user?.id !== id) return;
    ik = d && typeof d.naam === 'string' ? d : null; wie = id; vlaggen();
  }

  // ---------- vlaggen op de kaart ----------
  const laag = A.mapLayer(), van = new Map(); let gehaald = null, klok = 0, nr = 0;   // van: bak -> { n, k, mine }
  const aan = () => speelt() && mem.v.vlaggen && A.map.getZoom() >= VANAF;
  function teken() {
    laag.clear(); if (!aan()) return;
    const b = A.map.getBounds().pad(.05), c = A.map.getCenter(), ver = x => (x.lat - c.lat) ** 2 + ((x.lon - c.lng) * .61) ** 2;
    const lijst = [...van.values()].filter(x => b.contains([x.lat, x.lon])).sort((p, q) => ver(p) - ver(q)).slice(0, HOOGUIT);
    for (const x of lijst) laag.marker(x, vlag(x.n, x.k, x.v, x.s), { size: 22, anchor: [-5, 47], top: 50 });
  }
  async function haal() {
    if (!aan()) return;
    const b = A.map.getBounds(), in_ = g => g && Date.now() - g.at < 60000 && b.getSouth() >= g.z && b.getNorth() <= g.n && b.getWest() >= g.w && b.getEast() <= g.o; if (in_(gehaald)) return;
    const p = b.pad(.6), g = { z: p.getSouth(), n: p.getNorth(), w: p.getWest(), o: p.getEast(), at: Date.now() }, dit = ++nr; if (g.n - g.z > .2 || g.o - g.w > .3) return;
    let d; try { d = await M.call('binloo_spel_kaart', { min_lat: g.z, min_lon: g.w, max_lat: g.n, max_lon: g.o }); } catch { return; }   // geen internet: straks weer
    if (dit !== nr) return; gehaald = g; van.clear();
    for (const x of Array.isArray(d) ? d : []) if (Number.isFinite(x.lat) && Number.isFinite(x.lon) && typeof x.n === 'string' && x.n) van.set(x.t, x);
    teken(); vulKaartje();
  }
  function vlaggen() { clearTimeout(klok); teken(); klok = setTimeout(haal, 350); }
  A.map.on('moveend', vlaggen);

  // ---------- een bak pakken ----------
  async function pak(b, stil) {
    if (bezig || !speelt() || !M.can(b)) return; bezig = true; vulKaartje();
    try {
      let me = A.me; if (!me || Date.now() - me.at > 60000) { await A.locate(); me = A.me; } if (!me) throw new Error('We weten nog niet waar je bent.');
      const r = await M.call('binloo_spel_pak', { p_target: b.id, p_lat: b.lat, p_lon: b.lon, p_user_lat: me.lat, p_user_lon: me.lon, p_accuracy: me.acc });
      ik.aantal = r.aantal; van.set(b.id, { t: b.id, lat: b.lat, lon: b.lon, n: ik.naam, k: ik.kleur, v: ik.teken, s: ik.stijl, g: ik.team, mine: true }); teken();
      A.toast(r.van ? `Afgepakt van ${r.van}! Je hebt nu ${bakken(r.aantal)}.` : r.nieuw ? `Veroverd! Je hebt nu ${bakken(r.aantal)}.` : `Deze bak blijft van jou. Je hebt er ${r.aantal}.`);
    } catch (e) { if (e.code === 'SPEEL_NIET_MEE') { ik = null; vlaggen(); } if (!stil || e.code) A.toast(e.code === 'TE_VER' ? 'Niet veroverd: je stond te ver van de bak.' : e.message || 'Dat lukt nu niet. Probeer het later nog eens.'); } finally { bezig = false; vulKaartje(); }
  }
  A.on('thrown', b => {
    if (speelt()) { if (b) pak(b, true); } else if (!mem.v.tip) { mem.v.tip = true; mem.save(); setTimeout(() => A.toast('Tip: verover deze bak met het spel bij Meer.'), 4500); }
  });

  // ---------- in het kaartje van een bak ----------
  let kaart = null;
  function vulKaartje() {
    if (!kaart?.box.isConnected) return; const { b, box } = kaart, x = van.get(b.id), me = A.me;
    const bij = me && Date.now() - me.at < 120000 && me.acc <= DICHT && PB.distance(me, b) <= DICHT, k = bij && !x?.mine && btn(x ? 'Pak hem af' : 'Verover', 'sp-vlag', () => pak(b));
    if (k) k.disabled = bezig;
    box.hidden = !speelt() || !x && !bij; const t = el('span', { className: 'check-t' });
    if (x && !x.mine) t.append(vlag(x.n, x.k, x.v, x.s), ' ', el('span', { textContent: 'Van' }), ' ', el('b', { translate: false, textContent: typeof x.g === 'string' ? `${x.n} (${x.g})` : x.n })); else t.textContent = x ? 'Deze bak is van jou.' : 'Deze bak is nog vrij.';
    box.replaceChildren(t, ...(k ? [k] : []));
  }
  A.addCard(3, b => { if (!speelt() || !M.can(b)) return null; kaart = { b, box: el('div', { className: 'check sp-kaart' }) }; setTimeout(vulKaartje); return kaart.box; });
  A.on('place', vulKaartje);

  // ---------- de pagina ----------
  const open = () => { bewerk = stoppen = false; A.openPage(NAAM, v => { host = el('div', { className: 'sp' }); v.append(host); vul(); haalIk().then(() => { if (!bewerk) vul(); }, e => { if (S.user && !speelt()) host.replaceChildren(el('p', { className: 'uitleg', textContent: e.message }), btn('Probeer opnieuw', null, open)); }); }); };
  const regels = () => el('ol', { className: 'sp-regels' }, ['Gooi iets weg in een bak en tik op Weggegooid.', 'De bak is van jou en krijgt jouw vlag.', 'Gooit iemand anders er iets in? Dan pakt hij hem af.'].map(t => el('li', {}, el('span', { textContent: t }))));
  function vul() {
    if (!host?.isConnected) return;
    if (!S.user) return host.replaceChildren(el('p', { className: 'uitleg', textContent: 'Van wie zijn de meeste bakken in jouw stad?' }), regels(), btn('Log in om mee te doen', 'persoon', () => A.openAccount?.(), 'hoofd'), el('p', { className: 'sp-klein', textContent: 'Het spel is gratis.' }));
    if (wie !== S.user.id) return host.replaceChildren(A.skelet(3));
    if (!ik || bewerk) return formulier();
    const cijfer = el('div', { className: 'sp-stand' }, vlag(ik.naam, ik.kleur, ik.teken, ik.stijl), el('div', {}, el('b', { translate: false, textContent: ik.naam }), el('span', { textContent: `Je hebt ${bakken(ik.aantal)}` })));
    const lijst = el('div', { className: 'sp-lijst', 'aria-live': 'polite' });
    const keus = el('div', { className: 'keuze', role: 'group', 'aria-label': 'Kies een ranglijst' }, [['buurt', 'Bij jou'], ['nl', 'Heel Nederland'], ['teams', 'Teams']].map(([w, t]) => el('button', { type: 'button', 'aria-pressed': String(waar === w), textContent: t, onclick: e => { waar = w; for (const k of keus.children) k.setAttribute('aria-pressed', String(k === e.currentTarget)); top(lijst); } })));
    host.replaceChildren(cijfer, btn('Bekijk de kaart', 'kaart', () => { A.go('kaart'); const m = A.me; if (m) A.map.setView([m.lat, m.lon], 17); else if (A.map.getZoom() < 16) A.map.setView(A.map.getCenter(), 16); }, 'hoofd'),
      el('h3', { className: 'groepkop', textContent: 'Ranglijst' }), keus, lijst, el('h3', { className: 'groepkop', textContent: 'Samen en opvallen' }), el('ul', { className: 'lijst pijlen' }, A.action('tr-afspreken', 'Team', ik.team ? ik.team : 'Verover samen met vrienden', teamPagina), A.action('pl-ster', 'Je vlag versieren', 'Met Binloo Plus', vlagPagina)), el('h3', { className: 'groepkop', textContent: 'Zo werkt het' }), regels(), el('p', { className: 'sp-klein', textContent: 'Kom je 60 dagen niet terug bij een bak? Dan is hij weer vrij.' }),
      el('div', { className: 'in-groep' }, A.schakelrij('Vlaggen op de kaart', 'Uit: je ziet de gewone kaart', mem.v.vlaggen, v => { mem.v.vlaggen = v; mem.save(); vlaggen(); })),
      el('ul', { className: 'lijst' }, A.action('persoon', 'Naam of kleur wijzigen', 'Anderen zien dit bij je bakken', () => { bewerk = true; vul(); }), A.action('sp-vlag', 'Stoppen met het spel', 'Je naam en je bakken gaan weg', () => { stoppen = !stoppen; vul(); host.querySelector('.sp-stop')?.scrollIntoView({ block: 'nearest' }); })),
      stoppen ? el('div', { className: 'sp-stop' }, el('p', { textContent: 'Weet je het zeker? Je raakt al je bakken kwijt.' }), btn('Nee, ik speel door', null, () => { stoppen = false; vul(); }), btn('Ja, stop', 'xb-wis', async e => { try { await M.call('binloo_spel_stop'); } catch (x) { return A.toast(x.message); } ik = null; stoppen = false; van.clear(); gehaald = null; vlaggen(); vul(); A.toast('Je doet niet meer mee.'); }, 'xb-rood')) : '');
    top(lijst);
  }
  async function top(box) {
    const w = waar; box.replaceChildren(A.skelet(3)); const p = A.from || (A.map.getZoom() >= 11 ? { lat: A.map.getCenter().lat, lon: A.map.getCenter().lng } : null);
    if (w !== 'nl' && !p) return box.replaceChildren(el('p', { className: 'sp-klein', textContent: 'We weten nog niet waar je bent. Tik eerst op de kaart op het pijltje.' }));
    let d; try { d = await M.call(w === 'teams' ? 'binloo_team_top' : 'binloo_spel_top', w === 'nl' ? {} : { p_lat: p.lat, p_lon: p.lon }); if (w === 'teams') d = { lijst: d }; } catch (e) { if (w === waar) box.replaceChildren(el('p', { className: 'sp-klein', textContent: e.message })); return; }
    if (w !== waar || !box.isConnected) return;
    const l = Array.isArray(d?.lijst) ? d.lijst : [];
    box.replaceChildren(l.length ? el('ol', { className: 'lijst sp-top' }, l.map(x => el('li', { className: 'item' + (x.mine ? ' sp-ik' : '') }, el('span', { className: 'sp-plek', textContent: x.plek }), w === 'teams' ? ic('tr-afspreken') : vlag(x.naam, x.kleur, x.teken, x.stijl), el('b', { className: 't', translate: false, textContent: x.naam }), el('span', { className: 'm', textContent: bakken(x.aantal) })))) : el('p', { className: 'sp-klein', textContent: w === 'teams' ? 'Hier is nog geen team. Begin jij het eerste?' : 'Hier heeft nog niemand een bak. Pak jij de eerste?' }),
      w !== 'nl' ? el('p', { className: 'sp-klein', textContent: 'Alle bakken tot 5 kilometer om je heen.' }) : '');
  }
  // ---------- je vlag (Plus) ----------
  const plus = () => !!window.PBPlus?.heeft();
  const verkoop = t => [el('p', { className: 'uitleg', textContent: t }), btn('Bekijk Binloo Plus', 'pl-ster', () => window.PBPlus?.open(), 'hoofd')];
  function vlagPagina() {
    if (!speelt()) return open();
    A.openPage('Je vlag', v => {
      const box = el('div', { className: 'sp' }); v.append(box); let teken = ik.teken || 0, stijl = ik.stijl || 0; const toon = el('div', { className: 'sp-toon' });
      const bij = () => toon.replaceChildren(vlag(ik.naam, ik.kleur, teken, stijl)); bij();
      const rij = (label, lijst, nu, kies, maak) => { const r = el('div', { className: 'sp-kies', role: 'group', 'aria-label': label }, lijst.map((n, i) => el('button', { type: 'button', 'aria-label': n, 'aria-pressed': String(i === nu), onclick: () => { kies(i); [...r.children].forEach((x, j) => x.setAttribute('aria-pressed', String(i === j))); bij(); } }, maak(i)))); return r; };
      const bewaar = btn('Bewaren', 'check', async () => { bewaar.disabled = true; try { ik = await M.call('binloo_spel_stijl', { p_teken: teken, p_stijl: stijl }); van.clear(); gehaald = null; vlaggen(); A.toast('Je nieuwe vlag staat op al je bakken.'); A.closePage(); } catch (e) { A.toast(e.message); bewaar.disabled = false; } }, 'hoofd');
      box.append(toon, el('p', { className: 'sp-label', textContent: 'Teken' }), rij('Kies een teken', TEKEN.map(t => t[0]), teken, i => { teken = i; }, i => vlag(ik.naam, ik.kleur, i)), el('p', { className: 'sp-label', textContent: 'Versiering' }), rij('Kies een versiering', STIJL, stijl, i => { stijl = i; }, i => vlag(ik.naam, ik.kleur, 0, i)), ...(plus() ? [bewaar] : verkoop('Probeer maar uit. Bewaren kan met Binloo Plus.')));
    });
  }
  // ---------- teams ----------
  function teamPagina() {
    if (!speelt()) return open();
    A.openPage('Team', v => {
      const box = el('div', { className: 'sp' }, A.skelet(3)); v.append(box); let vraag = false;
      const fout = e => A.toast(e.message);
      const klaar = d => { ik.team = d ? d.naam : null; van.clear(); gehaald = null; vlaggen(); teken(d); };
      const vakje = (label, knop, doe, attrs) => { const mis = el('p', { className: 'xa-fout', role: 'alert' }), id = 'sp-team-' + knop.length, i = el('input', { id, type: 'text', autocomplete: 'off', spellcheck: false, ...attrs }), k = el('button', { type: 'submit', className: 'knop hoofd', textContent: knop }); return el('form', { className: 'xa-vak xa-form', noValidate: true, onsubmit: async e => { e.preventDefault(); if (k.disabled) return; mis.textContent = ''; k.disabled = true; try { const d = await doe(i.value.trim()); if (d?.fout) throw new Error('Deze code klopt niet. Kijk hem nog eens na.'); klaar(d); } catch (x) { mis.textContent = x.message; } finally { k.disabled = false; } } }, el('div', { className: 'xa-veld' }, el('label', { htmlFor: id, textContent: label }), el('div', { className: 'xa-invoer' }, i), mis), k); };
      function teken(d) {
        if (!box.isConnected) return;
        if (!d) return box.replaceChildren(el('p', { className: 'uitleg', textContent: 'Verover samen een wijk. Alle bakken van je team tellen op.' }), vakje('Heb je een code van een vriend?', 'Doe mee', c => M.call('binloo_team_erbij', { p_code: c }), { maxLength: 12 }), el('h3', { className: 'groepkop', textContent: 'Zelf een team maken' }), ...(plus() ? [vakje('Naam van je team', 'Maak team', n => M.call('binloo_team_maak', { p_naam: n }), { maxLength: 16 })] : verkoop('Een team maken kan met Binloo Plus. Je vrienden doen gratis mee.')));
        const som = d.leden.reduce((s, x) => s + x.aantal, 0), code = d.code.slice(0, 4) + '-' + d.code.slice(4);
        box.replaceChildren(el('div', { className: 'sp-stand' }, el('span', { className: 'bol' }, ic('tr-afspreken')), el('div', {}, el('b', { translate: false, textContent: d.naam }), el('span', { textContent: `Samen ${bakken(som)}` }))),
          el('ol', { className: 'lijst sp-top' }, d.leden.map(x => el('li', { className: 'item' + (x.mine ? ' sp-ik' : '') }, vlag(x.naam, x.kleur, x.teken, x.stijl), el('b', { className: 't', translate: false, textContent: x.naam }), el('span', { className: 'm', textContent: bakken(x.aantal) })))),
          el('div', { className: 'xa-vak sp-code' }, el('p', { textContent: 'Geef deze code aan je vrienden' }), el('b', { translate: false, textContent: code }), btn('Stuur de code', 'deel', () => A.send(`Doe mee met mijn team in Binloo. Ga naar Meer, Verover je stad, Team. De code is ${code}.`, location.origin + location.pathname), 'hoofd')),
          el('ul', { className: 'lijst' }, A.action('xa-uit', 'Team verlaten', 'Je houdt je eigen bakken', () => { vraag = !vraag; teken(d); })), vraag ? el('div', { className: 'sp-stop' }, el('p', { textContent: 'Wil je echt uit dit team?' }), btn('Nee, ik blijf', null, () => { vraag = false; teken(d); }), btn('Ja, ga eruit', 'xa-uit', async () => { try { await M.call('binloo_team_uit'); vraag = false; klaar(null); } catch (e) { fout(e); } }, 'xb-rood')) : '');
      }
      M.call('binloo_team').then(teken, e => { if (box.isConnected) box.replaceChildren(el('p', { className: 'uitleg', textContent: e.message })); });
    });
  }
  window.PBPlus?.erbij({ icoon: 'tr-afspreken', titel: 'Een team met vrienden', uitleg: 'Verover samen een wijk in het spel', open: () => speelt() ? teamPagina() : open() });
  window.PBPlus?.erbij({ icoon: 'sp-vlag', titel: 'Je eigen vlag', uitleg: 'Goud, vuur, neon of een kroon op je bakken', open: () => speelt() ? vlagPagina() : open() });

  function formulier() {
    let kleur = ik ? ik.kleur : Math.floor(Math.random() * KLEUR.length);
    const mis = el('p', { id: 'sp-fout', className: 'xa-fout', role: 'alert' }), veld = el('input', { id: 'sp-naam', type: 'text', maxLength: 16, value: ik?.naam || '', autocomplete: 'off', spellcheck: false }); veld.setAttribute('autocapitalize', 'none'); veld.setAttribute('aria-describedby', 'sp-uitleg sp-fout');
    const kleuren = el('div', { className: 'sp-kleuren', role: 'group', 'aria-label': 'Kies je kleur' }, KLEUR.map(([c, n], i) => { const b = el('button', { type: 'button', 'aria-label': n, 'aria-pressed': String(i === kleur), onclick: () => { kleur = i; [...kleuren.children].forEach((x, j) => x.setAttribute('aria-pressed', String(i === j))); } }, ic('check')); b.style.setProperty('--sp', c); return b; }));
    const knop = el('button', { type: 'submit', className: 'knop hoofd', textContent: ik ? 'Bewaren' : 'Doe mee' });
    host.replaceChildren(ik ? '' : regels(), el('form', { className: 'xa-vak xa-form', noValidate: true, onsubmit: async e => {
      e.preventDefault(); if (knop.disabled) return; mis.textContent = ''; veld.removeAttribute('aria-invalid'); knop.disabled = true;
      const fout = t => { mis.textContent = t; veld.setAttribute('aria-invalid', 'true'); veld.focus(); };
      try {
        const n = veld.value.trim(); if (!/^[a-z0-9][a-z0-9_-]{1,14}[a-z0-9]$/i.test(n) || !/[a-z]/i.test(n)) return fout('Kies een naam van 3 tot 16 letters of cijfers, zonder spaties.');
        ik = await M.call('binloo_spel_mee', { p_naam: n, p_kleur: kleur }); wie = S.user?.id; bewerk = false; gehaald = null; van.clear(); vlaggen(); vul(); host.closest('.view').scrollTop = 0; A.toast('Je doet mee. Pak je eerste bak!');
      } catch (x) { fout(x.message); } finally { knop.disabled = false; }
    } }, el('div', { className: 'xa-veld' }, el('label', { htmlFor: 'sp-naam', textContent: 'Je spelnaam' }), el('div', { className: 'xa-invoer' }, veld), el('p', { id: 'sp-uitleg', className: 'xa-hulp', textContent: 'Kies niet je echte naam.' }), mis), el('p', { className: 'sp-label', textContent: 'Je kleur' }), kleuren,
      el('p', { className: 'sp-let', textContent: 'Iedereen ziet je spelnaam bij de bakken die je hebt, maar niet wanneer je er was. Verover liever geen bak vlak bij je huis.' }), knop, ik ? el('button', { type: 'button', className: 'xa-tekst', textContent: 'Annuleren', onclick: () => { bewerk = false; vul(); } }) : ''));
  }

  A.addMore(4, () => [el('h3', { textContent: 'Spel' }), el('ul', { className: 'lijst sp-rij' }, A.action('sp-vlag', NAAM, speelt() ? `Je hebt ${bakken(ik.aantal)}` : 'Pak de meeste bakken van je stad', open))]);
  const opnieuw = () => haalIk().then(() => { if (host?.isConnected && !bewerk) vul(); }, () => {});
  addEventListener('binloo-account', () => { ik = wie = null; van.clear(); gehaald = null; opnieuw(); });
  Promise.resolve(A.ready).catch(() => {}).then(() => S.back).then(() => { if (S.user) opnieuw(); });
})();
