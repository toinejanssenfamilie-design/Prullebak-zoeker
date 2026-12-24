// Andere handige plekken : toiletten met een eigen schakelaar op de kaart, de rest via een eigen pagina.
(function () {
  'use strict';
  const A = window.PBApp, { el, ic, btn, link, round, map } = A, $ = id => document.getElementById(id);
  const SOORT = {
    wc:           { knop: 'Toilet',       een: 'Openbaar toilet', veel: 'Openbare toiletten', hint: '',                         kleur: '#4b3fa8' },
    water:        { knop: 'Drinkwater',   een: 'Watertap',       veel: 'Watertappunten',  hint: 'Vul hier je flesje',           kleur: '#00758a' },
    textiel:      { knop: 'Textiel',      een: 'Textielbak',     veel: 'Textielbakken',   hint: 'Kleding en schoenen',          kleur: '#a3246b' },
    batterij:     { knop: 'Batterijen',   een: 'Inleverpunt',    veel: 'Inleverpunten',   hint: 'Batterijen of elektronica',    kleur: '#b3261e' },
    milieustraat: { knop: 'Milieustraat', een: 'Milieustraat',   veel: 'Milieustraten',   hint: 'Voor grof en gevaarlijk afval', kleur: '#4a6700' },
    statiegeld:   { knop: 'Statiegeld',   een: 'Statiegeldpunt', veel: 'Statiegeldpunten', hint: 'Lever flesjes en blikjes in',  kleur: '#7a4a12' }
  };
  A.addIcon('plekken', '<path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM12 6.500v6M9 9.500h6"/>');
  A.addIcon('klok', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>');
  A.addIcon('euro', '<path d="M17.500 6.200A7 7 0 1 0 17.500 17.800M4 10.300h9M4 13.700h8"/>');
  A.addIcon('info', '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.1"/>');
  const mem = A.data('plekken', { soort: 'wc', wc: 'iedereen', aan: false, nieuw: 0 });
  if (!mem.v.nieuw) { if (mem.v.wc === 'alles') mem.v.wc = 'iedereen'; mem.v.nieuw = 1; }   // 'alles' was eerst de gewone keuze
  if (!Object.hasOwn(SOORT, mem.v.soort)) mem.v.soort = 'wc';
  const FILTER = {
    iedereen: { naam: 'Voor iedereen', kort: 'Alle', past: p => p.i.a !== 'customers' },
    gratis:   { naam: 'Gratis',         past: p => p.i.f === 'no' },
    rolstoel: { naam: 'Rolstoel',         past: p => p.i.w === 'yes' },
    nu:       { naam: 'Nu open', kort: 'Open',      past: p => PBOpen(p.i.h) === true },
    altijd:   { naam: 'Altijd open', kort: '24/7',    past: p => /^24\/7$/.test(p.i.h || '') },
    alles:    { naam: 'Ook voor klanten', kort: 'Klanten', past: () => true }
  };
  if (!Object.hasOwn(FILTER, mem.v.wc)) mem.v.wc = 'iedereen';
  const wcNaam = () => mem.v.wc === 'nu' ? 'nu' + Math.floor(Date.now() / 6e5) : mem.v.wc;   // 'nu open' elke tien minuten opnieuw bekijken
  const soort = () => mem.v.soort, S = () => SOORT[soort()];
  const beeld = t => el('img', { src: `icons/plek-${t}.svg`, alt: '' }), soortVan = (t, p) => t === 'wc' && p.i.a === 'customers' ? 'wc-klant' : t;   // alleen voor klanten: een lichter rondje

  // ---------- gegevens ----------
  const KIND = t => t === 'wc' ? 'wcvrij' : t, midden = () => { const c = map.getCenter(); return { lat: c.lat, lon: c.lng }; };
  const past = (p, t) => p.types.includes(t) && (t !== 'wc' || FILTER[mem.v.wc].past(p));
  const van = t => PBLijst.places.filter(p => !p.gone && past(p, t));
  // Zoekt op je eigen plek, op de gezochte straat of anders midden op de kaart. Geeft false als er geen internet is.
  const laad = async (t = soort(), punt = A.from && A.inArea(A.from) ? A.from : midden(), n = 15) => { await PBLijst.ready; return PBLijst.near(punt, KIND(t), n, t === 'wc' && !/^(alles|iedereen)$/.test(mem.v.wc) ? FILTER[mem.v.wc].past : null); };
  // Een wc alleen voor klanten staat wel op de kaart, maar is nooit "de dichtstbijzijnde".
  const dichtbij = (punt, t, n) => van(t).filter(p => p.i.a !== 'customers').map(p => ({ p, d: PB.distance(punt, p) })).sort((a, b) => a.d - b.d).slice(0, n);
  const soorten = () => Object.entries(SOORT).filter(([t]) => PBLijst.index ? PBLijst.total(t) : t !== 'statiegeld');
  const datum = () => { const t = new Date(PBLijst.index?.date); return isNaN(t) ? '' : t.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }); };

  // ---------- weetjes: alleen wat echt in de gegevens staat ----------
  const WOORD = { Mo: 'ma', Tu: 'di', We: 'wo', Th: 'do', Fr: 'vr', Sa: 'za', Su: 'zo', PH: 'feestdagen', SH: 'schoolvakantie', off: 'dicht', closed: 'dicht', sunrise: 'zonsopgang', sunset: 'zonsondergang', Jan: 'jan', Feb: 'feb', Mar: 'mrt', Apr: 'apr', May: 'mei', Jun: 'jun', Jul: 'jul', Aug: 'aug', Sep: 'sep', Oct: 'okt', Nov: 'nov', Dec: 'dec' };
  const tijden = h => /^24\/7$/.test(h) ? 'Altijd open' : 'Open: ' + h.split(/("[^"]*")/).map((s, i) => i % 2 ? s.slice(1, -1) : s.replace(/[A-Za-z]+/g, w => Object.hasOwn(WOORD, w) ? WOORD[w] : w).replace(/\s*;\s*/g, ', ').replace(/,(?=\S)/g, ', ').replace(/(\d\d:\d\d)-(?=\d\d:\d\d)/g, '$1 tot ')).join('').replace(/[\s,]+$/, '');
  function prijs(i) {
    const m = /^(?:€|EUR)?\s*(\d+)(?:[.,](\d{1,2}))?\s*(?:€|EUR|euro)?$/i.exec(i.c || ''), c = i.c && (m ? `€ ${m[1]},${(m[2] || '').padEnd(2, '0')}` : i.c);
    return i.f === 'no' ? 'Gratis' : i.f === 'donation' ? 'Vrijwillige bijdrage' : c ? 'Kost ' + c : i.f === 'yes' ? 'Betaald' : '';
  }
  const TOEGANG = { customers: 'Alleen voor klanten', residents: 'Alleen voor bewoners', permit: 'Alleen met een pas' };
  const ROL = { yes: 'Rolstoeltoegankelijk', limited: 'Deels rolstoeltoegankelijk', no: 'Niet rolstoeltoegankelijk' };
  function weetjes(p) {
    const i = p.i, uit = [];
    const open = PBOpen(i.h); if (open !== null && !/^24\/7$/.test(i.h)) uit.push([open ? 'check' : 'kruis', open ? 'Nu open' : 'Nu dicht']);
    if (typeof i.h === 'string') uit.push(['klok', tijden(i.h)]);
    if (prijs(i)) uit.push(['euro', prijs(i)]);
    if (soort() === 'batterij') uit.push(['check', i.b && i.e ? 'Batterijen en elektronica' : i.b ? 'Batterijen' : 'Elektronica']);
    if (Object.hasOwn(ROL, i.w || '')) uit.push([i.w === 'no' ? 'kruis' : 'check', ROL[i.w]]);
    if (Object.hasOwn(TOEGANG, i.a || '') && TOEGANG[i.a] !== onder(p)) uit.push(['slot', TOEGANG[i.a]]);
    if (i.v) uit.push(['info', 'Binnen in dit gebouw. Vraag even of het mag.']);
    if (i.eigen) uit.push(['info', 'Door jou toegevoegd. Alleen jij ziet deze plek.']);
    if (i.o) uit.push(['info', 'Mogelijk verouderd' + (i.j ? ` (uit ${i.j})` : '')]);
    if (i.s) uit.push(['info', 'Werkt niet het hele jaar']);
    if (i.g) uit.push(['info', 'De plek op de kaart is geschat']);
    return uit;
  }
  const weetLijst = p => { const w = weetjes(p); return w.length ? el('ul', { className: 'plek-weet' }, w.map(([icoon, t]) => el('li', { className: icoon === 'kruis' ? 'nee' : '' }, ic(icoon), el('span', { textContent: t })))) : null; };
  const naam = p => p.i.n || S().een, onder = p => soort() !== 'wc' ? (p.i.n ? S().een : S().hint) : p.i.a === 'customers' ? 'Alleen voor klanten' : p.i.v ? 'In een gebouw' : p.i.n ? S().een : '';
  const route = p => { const a = link('Route', 'gaan', A.mapsUrl(p)); a.classList.add('hoofd'); a.setAttribute('aria-label', 'Route naar ' + naam(p)); return a; };

  // ---------- pagina ----------
  let open = null, doos = null;
  function kies(t) { if (Object.hasOwn(SOORT, t)) { mem.v.soort = t; mem.save(); open = null; } }
  function pagina(t) {
    kies(t); open = null;
    A.openPage('Andere plekken', v => {
      doos = el('div', { className: 'plekken' }); v.append(doos); haal();
    });
  }
  // Eerst ophalen wat dichtbij is, dan pas de lijst laten zien.
  function haal() { const d = doos, t = soort(); vul('wacht'); laad().then(ok => { if (d.isConnected && t === soort()) vul(!ok && !van(t).length ? 'fout' : ''); }); }
  function vul(staat) {
    const keuze = el('div', { className: 'plek-keuze', role: 'group', 'aria-label': 'Kies een soort plek' }, soorten().map(([t, s]) =>
      el('button', { type: 'button', 'aria-pressed': String(t === soort()), onclick: () => { kies(t); haal(); doos.querySelector('[aria-pressed=true]').focus({ preventScroll: true }); } }, beeld(t), el('span', { textContent: s.knop }))));
    const uit = [el('p', { className: 'uitleg', textContent: 'Wat zoek je?' }), keuze], punt = A.from, vak = (tekst, ...k) => el('div', { className: 'leegvak' }, el('p', { textContent: tekst }), ...k);
    if (staat) uit.push(...(staat === 'fout' ? [vak('De lijst laden lukt nu niet.', btn('Probeer opnieuw', 'volgende', haal, 'hoofd'))] : [el('h3', { textContent: 'Dichtbij' }), A.skelet()]));
    else if (!van(soort()).length) uit.push(vak(`We kennen hier nog geen ${S().veel.toLowerCase()}.`));
    else {
      uit.push(btn('Bekijk op de kaart', 'kaart', () => opKaart(soort())), el('h3', { textContent: 'Dichtbij' }));
      if (punt && A.inArea(punt)) {
        const l = dichtbij(punt, soort(), 15); open ??= l[0]?.p.id;
        uit.push(el('ul', { className: 'lijst' }, l.map(x => rij(x.p, x.d, punt))));
      } else if (punt) uit.push(vak('Je bent buiten Nederland. Zoek op de kaart een straat of plaats.'));
      else uit.push(vak('Zet je locatie aan om te zien wat dichtbij is.', btn('Gebruik mijn locatie', 'plek', () => A.locate().then(haal, e => A.toast(e.message)), 'hoofd')));
      uit.push(el('p', { className: 'uitleg plek-voet', textContent: `Geen tijd of prijs te zien? Dan weten we die niet. Uit OpenStreetMap${datum() ? ', bijgewerkt op ' + datum() : ''}. Er kunnen plekken ontbreken.` }));
    }
    doos.replaceChildren(...uit);
  }
  const klein = s => s && s[0].toLowerCase() + s.slice(1);   // midden in een regel
  const ver = (p, d, punt) => [A.walk(d).replace(' lopen', ''), PB.wind(PB.bearing(punt, p))];   // hoe lang lopen en welke kant op, zoals bij Dichtbij
  function rij(p, d, punt) {
    const aan = open === p.id, extra = weetjes(p).filter(w => w[0] === 'euro' || /^(Altijd open|Nu open|Nu dicht)$/.test(w[1])).map(w => klein(w[1]));
    return el('li', {}, el('button', { type: 'button', className: 'item', 'data-plek': p.id, 'aria-expanded': String(aan), onclick: () => { open = aan ? '' : p.id; vul(); [...doos.querySelectorAll('[data-plek]')].find(b => b.dataset.plek === p.id)?.focus({ preventScroll: true }); } },
      beeld(soort()), el('span', { className: 't' }, el('b', { textContent: naam(p) }), el('small', { textContent: [...ver(p, d, punt), ...(aan ? [] : extra)].join(', ') })), el('span', { className: 'm', textContent: PB.formatDistance(d) })),
      aan && el('div', { className: 'open' }, weetLijst(p), el('div', { className: 'rij' }, route(p), btn('Op de kaart', 'kaart', () => { opKaart(soort(), p); }))));
  }

  // ---------- op de kaart ----------
  const lijnen = A.mapLayer(), laag = A.mapLayer(), leeg = el('div', { id: 'kk-leeg', role: 'status', hidden: true }), D = A.kaartdelen, balk = el('div', { id: 'plek-balk', hidden: true }), kaartje = el('section', { id: 'plek-kaart', 'aria-label': 'Gekozen plek', hidden: true });
  // De schakelaar: bakken of toiletten. Staat op de kaart en bij Dichtbij.
  function schakel() {
    const wc = actief && soort() === 'wc', knop = (naam, beeldje, aan, doe) => el('button', { type: 'button', 'aria-pressed': String(aan), onclick: () => { if (!aan) doe(); } }, el('img', { src: beeldje, alt: '' }), el('span', { textContent: naam }));
    const rij = el('div', { className: 'schakel' + (wc ? ' rechts' : ''), role: 'group', 'aria-label': 'Wat zoek je?' }, knop('Bakken', 'icons/tile-straat.svg', !wc, () => wissel(false)), knop('Toiletten', 'icons/plek-wc.svg', wc, () => wissel(true)));
    return rij;
  }
  async function wissel(wc) {
    const near = A.tab === 'dichtbij', y = near;
    if (wc) opKaart('wc', null, true); else { stop(); A.home(); }
    mem.v.aan = wc; mem.save();
    if (y) A.go('dichtbij'); (y ? $('view') : $('kiesrij')).querySelector('.schakel [aria-pressed=true]')?.focus({ preventScroll: true });
  }
  const plaatsSchakel = () => { $('kiesrij').querySelector('.schakel')?.remove(); $('kiesrij').prepend(schakel()); wcSoort.replaceChildren(el('button', { type: 'button', className: 'chip kies', title: 'Kies een soort toilet', 'aria-label': 'Soort toilet: ' + FILTER[mem.v.wc].naam, onclick: kiesWc }, el('span', { textContent: FILTER[mem.v.wc].kort || FILTER[mem.v.wc].naam }), ic('omlaag'))); };
  function kiesWc() {
    A.openPage('Welk toilet zoek je?', v => v.append(el('div', { className: 'plek-keuze', role: 'group', 'aria-label': 'Kies een soort toilet' }, Object.entries(FILTER).map(([f, x]) => el('button', { type: 'button', 'aria-pressed': String(mem.v.wc === f), onclick: () => { mem.v.wc = f; mem.save(); opKaart('wc', null, true); } }, beeld('wc'), el('span', { textContent: x.naam })))),
      el('p', { className: 'uitleg', textContent: 'We weten niet van elk toilet of het gratis is, wanneer het open is of dat een rolstoel past. Die toiletten vallen dan weg. Bij ‘Ook voor klanten’ zie je ook toiletten in cafés en restaurants, met een lichter rondje.' })));
  }
  const wcSoort = el('div', { id: 'wc-soort' }); $('kiesrij').append(wcSoort);
  $('top').append(balk); $('bottom').append(leeg, kaartje);
  let actief = false, gekozen = null, volg = [];
  const naamPlek = p => `#plek=${soort()}/${A.at(p)}`;
  const hash = p => history.replaceState(history.state, '', p ? naamPlek(p) : location.pathname + location.search);

  function opKaart(t, p, stil) {              // stil: de kaart blijft waar hij is
    kies(t); if (A.tab !== 'kaart' || !$('view').hidden) A.go('kaart'); A.home();          // zet eerst een gekozen bak weg
    actief = true; gekozen = null; volg = [];
    document.body.classList.add('plekken-aan'); document.body.classList.toggle('wc-aan', t === 'wc'); kaartje.hidden = false; balk.hidden = t === 'wc'; A.hideBins('plekken', true); A.instead(t === 'wc' ? dichtste : null); plaatsSchakel(); if (t === 'wc') { mem.v.aan = true; mem.save(); }
    balk.replaceChildren(beeld(t), el('div', {}, el('b', { textContent: S().veel }), el('small', { role: 'status' })), round('Terug naar de bakken', 'kruis', () => { stop(); A.home(); }));
    if (p) { toon(p); beweeg(p); }
    else {
      begin(); if (!stil) laad(t).then(() => { if (!actief || soort() !== t || gekozen) return; const punt = A.from && A.inArea(A.from) ? A.from : null, l = dichtbij(punt || midden(), t, 4).map(x => x.p); if (l.length) A.show(punt ? [punt, ...l] : l, 17); });
    }
    teken();
  }
  // Houdt de plek vrij van de balk boven en het kaartje onder of, liggend, rechts.
  function beweeg(p) {
    const m = map.getContainer().getBoundingClientRect(), k = kaartje.getBoundingClientRect(), naast = k.left - m.left > m.width * .3;
    const boven = $('top').getBoundingClientRect().bottom - m.top + 62, onder = naast ? 40 : Math.max(40, Math.min(m.bottom - k.top + 40, m.height - boven - 10));
    const punten = A.from && A.inArea(A.from) ? [A.from, p] : [p];
    map.fitBounds(L.latLngBounds(punten.map(x => [x.lat, x.lon])), { paddingTopLeft: [56, boven], paddingBottomRight: [naast ? m.right - k.left + 40 : 80, onder], maxZoom: 17 });
  }
  function stop() {
    if (!actief) return; actief = false; gekozen = null; laag.clear(); lijnen.clear(); leeg.hidden = true; los = null; A.only(null); A.instead(null); A.hideBins('plekken', false);
    document.body.classList.remove('plekken-aan', 'plek-gekozen', 'wc-aan'); plaatsSchakel(); balk.hidden = kaartje.hidden = true; if (location.hash.startsWith('#plek=')) hash(null);
  }
  function begin() {
    const terug = kaartje.contains(document.activeElement); gekozen = null; volg = []; hash(null); document.body.classList.remove('plek-gekozen');
    kaartje.replaceChildren(btn(`Dichtstbijzijnde ${S().een.toLowerCase().replace('openbaar ', '')}`, 'gaan', dichtste, 'hoofd zweef'));
    teken(); if (terug) kaartje.querySelector('.hoofd').focus({ preventScroll: true });
  }
  let bezig = false;
  async function dichtste() {
    if (bezig) return; bezig = true; if (A.tab !== 'kaart') A.go('kaart');
    const b = kaartje.querySelector('.hoofd span:last-child'), oud = b?.textContent; if (b) b.textContent = A.from ? 'Even zoeken…' : 'Je locatie zoeken…';
    try {
      const punt = A.from || await A.locate();
      if (!A.inArea(punt)) return A.toast('Je bent buiten Nederland.');
      const t = soort(), ok = await laad(t, punt, 12); if (!actief || t !== soort()) return;
      const l = A.liever(dichtbij(punt, t, 8), x => x.p); if (l.length) { toon(l[0].p); beweeg(l[0].p); } else A.toast(ok ? t === 'wc' && !/^(alles|iedereen)$/.test(mem.v.wc) ? 'Geen toilet van deze soort gevonden. Kies bovenin alle toiletten.' : 'Niets gevonden.' : 'De lijst laden lukt nu niet.');
    } catch (e) { A.toast(e.message); } finally { bezig = false; if (b?.isConnected) b.textContent = oud; }
  }
  function afstand(p) {
    const f = A.from && A.inArea(A.from) ? A.from : null, m = A.me, d = f && PB.distance(f, p);
    return el('div', { className: 'meet' }, f ? [el('b', { textContent: PB.formatDistance(d) }), el('span', { textContent: f === m ? A.walk(d) : `vanaf ${f.name}` })] : el('span', { textContent: 'Zet je locatie aan om te zien hoe ver het is.' }), D.tel(volg.indexOf(p), volg.length));
  }
  const loop = p => A.startGuide(p, { naam: naam(p), host: kaartje, nog: () => actief && gekozen?.id === p.id });
  function toon(p, houd) {
    gekozen = p; if (!houd || volg.length < 2) { volg = dichtbij(A.from || p, soort(), 12).map(x => x.p); if (!volg.includes(p)) volg.unshift(p); }
    hash(p); document.body.classList.add('plek-gekozen');
    kaartje.replaceChildren(el('div', { className: 'kaartje' },
      el('div', { className: 'kop' }, beeld(soort()), el('div', {}, el('h2', { textContent: naam(p) }), onder(p) && el('p', { textContent: onder(p) })), round('Sluiten', 'kruis', begin)),
      afstand(p), weetLijst(p), D.gaan(p, () => loop(p)),
      D.rij(volg.indexOf(p), volg.length, stap, () => A.send(`${naam(p)}:`, location.origin + location.pathname + naamPlek(p)), () => meld(p)),
      !p.i.eigen && window.PBCheck?.block(p, begin), p.i.eigen && btn('Verwijder', 'kruis', () => { PBLijst.remove(p.id); begin(); }), window.PBRoute?.vak(p)));
    teken(); { const h = kaartje.querySelector('h2'); h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  // Eerst een eigen scherm, net als bij een bak.
  function meld(p) {
    const terug = () => { if (gekozen?.id === p.id) toon(gekozen, true); };
    kaartje.replaceChildren(el('div', { className: 'kaartje' },
      el('div', { className: 'kop' }, el('div', {}, el('h2', { textContent: 'Wat is er mis?' })), round('Terug', 'terug', terug)),
      window.PBCheck?.meld(p, terug),
      D.keuzes(D.keuze('kruis', 'Is weg of klopt niet', 'Laat een notitie achter op OpenStreetMap. Iedereen kan die zien.', A.noteUrl(p)))));
    const h = kaartje.querySelector('h2'); h.tabIndex = -1; h.focus({ preventScroll: true });
  }
  async function stap(k) {
    const p = gekozen; if (!p) return;
    if (volg.length < 5) {   // nog weinig bekend: eerst verder om je heen kijken
      await laad(soort(), A.from || p, 12); if (gekozen !== p) return;
      volg = dichtbij(A.from || p, soort(), 12).map(x => x.p); if (!volg.includes(p)) volg.unshift(p);
    }
    const n = volg[volg.indexOf(p) + k]; if (!n) return A.toast('Er is geen andere plek dichtbij.');
    toon(n, true); beweeg(n); D.naBlader(kaartje, k);
  }
  // Stippellijn van jou naar de plek, net als bij een bak. Niet als de looproute er al staat.
  function lijn() {
    lijnen.clear(); if (actief && gekozen && A.from && A.inArea(A.from) && !window.PBRoute?.aan) lijnen.line([A.from, gekozen], { width: 6, dash: '1 12' });
  }
  function punt(lat, lon, inhoud, maat, titel, klik, boven) {
    laag.marker({ lat, lon }, inhoud, { size: maat, title: titel, onclick: klik, top: boven ? 1000 : 0 });
  }
  let los = null;
  function teken() {
    if (!actief) return; lijn();
    const meld = (n, uitleg) => {
      const s = balk.querySelector('small'), t = n ? `${n} in beeld` : uitleg; if (s && s.textContent !== t) s.textContent = t;
      const niets = soort() === 'wc' && !n && !gekozen && !!PBLijst.index; leeg.hidden = !niets; if (niets && !leeg.textContent) leeg.textContent = 'Geen toiletten in beeld. Zoom uit.';
    };
    if (map.gl) {   // vloeiende kaart: alleen de gekozen plek is een los plaatje
      const t = soort(), f = t === 'wc' ? wcNaam() : '';
      const n = A.only({ kind: t === 'wc' && mem.v.wc !== 'alles' ? 'wcvrij' : t, name: `plek ${t} ${f}`, test: p => past(p, t), looks: p => ['plek-' + soortVan(t, p)], color: S().kleur, pick: p => toon(p), hide: gekozen?.id });
      if (los !== (gekozen || laag)) { laag.clear(); los = gekozen || laag; if (gekozen) { const g = gekozen; punt(g.lat, g.lon, el('div', { className: 'plek-punt gekozen' }, beeld(t)), 46, naam(g), () => toon(g), true); } }
      return meld(n, A.far() ? 'Niets in beeld.' : 'Niets in beeld. Zoom uit.');
    }
    if (A.far()) { const n = A.overview(laag, soort() === 'wc' && mem.v.wc !== 'alles' ? 'wcvrij' : soort(), S().kleur); if (gekozen) punt(gekozen.lat, gekozen.lon, el('div', { className: 'plek-punt gekozen' }, beeld(soort())), 46, naam(gekozen), () => toon(gekozen), true); return meld(n, 'Niets in beeld.'); }
    laag.clear();
    const z = map.getZoom(), ruim = map.getBounds().pad(.15), echt = map.getBounds(), maat = z >= 17 ? 0 : 58, vakken = new Map(); let n = 0;
    for (const p of van(soort())) {
      if (echt.contains([p.lat, p.lon])) n++;
      if (p === gekozen || !ruim.contains([p.lat, p.lon])) continue;
      const q = map.project([p.lat, p.lon], z), k = maat ? Math.floor(q.x / maat) + '_' + Math.floor(q.y / maat) : p.id;
      if (vakken.has(k)) vakken.get(k).push(p); else vakken.set(k, [p]);
    }
    const een = (p, aan) => punt(p.lat, p.lon, el('div', { className: 'plek-punt' + (aan ? ' gekozen' : '') }, beeld(soortVan(soort(), p))), 46, naam(p), () => toon(p), aan);
    for (const g of vakken.values()) {
      if (g.length === 1) { een(g[0]); continue; }
      const lat = g.reduce((s, p) => s + p.lat, 0) / g.length, lon = g.reduce((s, p) => s + p.lon, 0) / g.length, b = el('div', { className: 'plek-groep', textContent: g.length }); b.style.color = b.style.borderColor = S().kleur;
      punt(lat, lon, b, 46, `${g.length} plekken, tik om in te zoomen`, () => map.setView([lat, lon], Math.min(18, z + 2)));
    }
    if (gekozen) een(gekozen, true);
    meld(n, 'Niets in beeld. Zoom uit.');
  }
  map.on('moveend', teken); map.on('thema', lijn); map.on('engine', () => { los = null; A.only(null); teken(); }); PBLijst.on(() => { if (gekozen && !PBLijst.places.includes(gekozen)) { const p = PBLijst.places.find(x => x.id === gekozen.id); if (p) gekozen = p; } if (!map.gl) teken(); });
  const ververs = () => { if (!actief || !gekozen) return; lijn(); if (A.guiding) return; kaartje.querySelector('.meet')?.replaceWith(afstand(gekozen)); window.PBRoute?.ververs(); };
  A.on('guide', b => { if (!b) ververs(); });
  A.on('place', ververs);
  A.on('choose', () => { if (actief) { stop(); mem.v.aan = false; mem.save(); } });   // kies je een bak, dan zijn de bakken weer in beeld
  $('locate').addEventListener('click', () => { if (actief) A.locate().then(ververs, () => {}); });

  async function vanLink() {
    let h = ''; try { h = decodeURIComponent(location.hash); } catch { return; }
    const m = /^#plek=([a-z]+)\/(\w+\/\d+)(?:@(\d+\.\d+),(\d+\.\d+))?$/.exec(h); if (!m || !Object.hasOwn(SOORT, m[1]) || gekozen?.id === m[2]) return;
    // Links van voor heel Nederland hebben geen plek; die lagen allemaal rond Haarlem.
    if (!await PBLijst.need(m[3] ? PBLijst.within({ lat: +m[3], lon: +m[4] }, 200) : PBLijst.inView({ south: 52.30, west: 4.49, north: 52.46, east: 4.72 }))) return A.toast('De lijst met plekken laden lukt nu niet.');
    const p = PBLijst.places.find(x => x.id === m[2] && x.types.includes(m[1])); if (p) opKaart(m[1], p); else A.toast('Deze plek staat niet meer in de lijst.');
  }
  plaatsSchakel();
  // Koos je de vorige keer toiletten, dan begin je daar weer.
  A.ready.then(async () => { if (/^#plek=/.test(location.hash)) return vanLink(); const begin_ = A.pref('begin'); if ((begin_ === 'wc' || begin_ !== 'bakken' && mem.v.aan) && !A.chosen && !/doe=/.test(location.search) && A.tab === 'kaart') opKaart('wc', null, true); });
  A.on('bins', () => { if (actief) { stop(); mem.v.aan = false; mem.save(); } });
  addEventListener('hashchange', vanLink);
  const tegels = () => [el('h3', { textContent: 'Andere plekken' }), el('div', { className: 'plek-keuze' }, soorten().map(([t, s]) => el('button', { type: 'button', onclick: () => pagina(t) }, beeld(t), el('span', { textContent: s.knop }))))];
  A.addMore(82, () => A.keuzerij('Soort toilet', mem.v.wc, Object.entries(FILTER).map(([f, x]) => [f, x.naam]), f => { mem.v.wc = f; mem.save(); plaatsSchakel(); if (actief && !gekozen) begin(); else teken(); }));
  A.on('reset', () => { mem.v.wc = 'iedereen'; mem.save(); plaatsSchakel(); teken(); });
  A.addMore(3, () => { const [kop, rij] = tegels(); kop.className = 'groepkop'; rij.classList.add('vijf'); if (soorten()[0]?.[0] === 'wc') rij.firstChild.remove();   // toilet zit al in de schakelaar
    return rij.firstChild && [kop, rij]; });
  // Bij Dichtbij, als de schakelaar op toiletten staat.
  function lijst(p) {
    const l = dichtbij(p, 'wc', 12), alle = () => btn('Toon alle toiletten', 'volgende', () => { mem.v.wc = 'iedereen'; mem.save(); plaatsSchakel(); A.render(); }, 'hoofd'), filter = !/^(alles|iedereen)$/.test(mem.v.wc);
    if (!l.length) return [el('div', { className: 'leegvak' }, el('p', { textContent: 'Geen toilet van deze soort gevonden.' }), filter && alle())];
    return [filter && el('p', { className: 'uitleg', textContent: `Je ziet alleen: ${FILTER[mem.v.wc].naam}` }), filter && alle(), el('ul', { className: 'lijst' }, l.map(({ p: x, d }) => el('li', {}, el('button', { type: 'button', className: 'item', onclick: () => opKaart('wc', x) }, beeld('wc'), el('span', { className: 't' }, el('b', { textContent: x.i.n || SOORT.wc.een }), el('small', { textContent: [...ver(x, d, p), klein(prijs(x.i)), klein(tijdKort(x.i))].filter(Boolean).join(', ') })), el('span', { className: 'm', textContent: PB.formatDistance(d) }))))), mem.v.wc === 'alles' && el('p', { className: 'uitleg', textContent: 'Toiletten alleen voor klanten staan wel op de kaart, maar niet in deze lijst.' })];
  }
  const tijdKort = i => /^24\/7$/.test(i.h || '') ? 'Altijd open' : { true: 'Nu open', false: 'Nu dicht' }[PBOpen(i.h)] || '';
  // PBPlekken.open('batterij') opent de pagina met die soort gekozen.
  window.PBPlekken = { get gekozen() { return gekozen; }, lijn, opnieuw: () => gekozen && toon(gekozen, true), stop, toon: p => opKaart('wc', p), open: pagina, schakel, lijst, tegels, toiletten: zoek => { opKaart('wc', null, true); if (zoek) dichtste(); }, soorten: Object.keys(SOORT) };
})();
