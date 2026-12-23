// Andere handige plekken uit data/plekken.json: eigen pagina, en op de kaart alleen als je daarvoor kiest.
(function () {
  'use strict';
  const A = window.PBApp, { el, ic, btn, link, round, map } = A, $ = id => document.getElementById(id);
  const SOORT = {
    wc:           { knop: 'Toilet',       een: 'Openbaar toilet', veel: 'Openbare toiletten', hint: 'Hier kun je naar de wc',              kleur: '#4b3fa8' },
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
  const mem = A.data('plekken', { soort: 'wc' });
  if (!Object.hasOwn(SOORT, mem.v.soort)) mem.v.soort = 'wc';
  const soort = () => mem.v.soort, S = () => SOORT[soort()];
  const beeld = t => el('img', { src: `icons/plek-${t}.svg`, alt: '' });

  // ---------- gegevens ----------
  let plekken = null, datum = '', bezig = null;
  function laad() {
    if (plekken) return Promise.resolve(true);
    return bezig ||= (async () => {
      try {
        const r = await fetch('data/plekken.json', { cache: 'no-cache', signal: AbortSignal.timeout(12000) }); if (!r.ok) throw 0;
        const d = await r.json();
        const rows = d.places.filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && typeof p[2] === 'string')
          .map(p => ({ lat: p[0], lon: p[1], types: p[2].split(',').filter(t => Object.hasOwn(SOORT, t)), id: String(p[3]), i: p[4] || {} })).filter(p => p.types.length);
        if (!rows.length) throw 0;
        plekken = rows; const t = new Date(d.date); if (!isNaN(t)) datum = t.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' });
        return true;
      } catch { return false; } finally { bezig = null; }
    })();
  }
  // Een soort waar we geen enkele plek van kennen laten we weg.
  const soorten = () => Object.entries(SOORT).filter(([t]) => plekken ? van(t).length : t !== 'statiegeld');
  const van = t => (plekken || []).filter(p => p.types.includes(t));
  const dichtbij = (punt, t, n) => van(t).map(p => ({ p, d: PB.distance(punt, p) })).sort((a, b) => a.d - b.d).slice(0, n);

  // ---------- weetjes: alleen wat echt in de gegevens staat ----------
  const WOORD = { Mo: 'ma', Tu: 'di', We: 'wo', Th: 'do', Fr: 'vr', Sa: 'za', Su: 'zo', PH: 'feestdagen', SH: 'schoolvakantie', off: 'dicht', closed: 'dicht', sunrise: 'zonsopgang', sunset: 'zonsondergang', Jan: 'jan', Feb: 'feb', Mar: 'mrt', Apr: 'apr', May: 'mei', Jun: 'jun', Jul: 'jul', Aug: 'aug', Sep: 'sep', Oct: 'okt', Nov: 'nov', Dec: 'dec' };
  const tijden = h => /^24\/7$/.test(h) ? 'Altijd open' : 'Open: ' + h.split(/("[^"]*")/).map((s, i) => i % 2 ? s.slice(1, -1) : s.replace(/[A-Za-z]+/g, w => Object.hasOwn(WOORD, w) ? WOORD[w] : w).replace(/\s*;\s*/g, ', ').replace(/,(?=\S)/g, ', ').replace(/(\d\d:\d\d)-(?=\d\d:\d\d)/g, '$1 tot ')).join('').replace(/[\s,]+$/, '');
  function prijs(i) {
    const m = /^(?:€|EUR)?\s*(\d+)(?:[.,](\d{1,2}))?\s*(?:€|EUR|euro)?$/i.exec(i.c || ''), c = i.c && (m ? `€ ${m[1]},${(m[2] || '').padEnd(2, '0')}` : i.c);
    return i.f === 'no' ? 'Gratis' : i.f === 'donation' ? 'Je mag zelf iets geven' : c ? 'Kost ' + c : i.f === 'yes' ? 'Kost geld' : '';
  }
  const TOEGANG = { customers: 'Alleen voor klanten', residents: 'Alleen voor bewoners', permit: 'Alleen met een pas' };
  const ROL = { yes: 'Rolstoel kan', limited: 'Rolstoel kan beperkt', no: 'Rolstoel kan niet' };
  function weetjes(p) {
    const i = p.i, uit = [];
    if (typeof i.h === 'string') uit.push(['klok', tijden(i.h)]);
    if (prijs(i)) uit.push(['euro', prijs(i)]);
    if (soort() === 'batterij') uit.push(['check', i.b && i.e ? 'Batterijen en elektronica' : i.b ? 'Batterijen' : 'Elektronica']);
    if (Object.hasOwn(ROL, i.w || '')) uit.push([i.w === 'no' ? 'kruis' : 'check', ROL[i.w]]);
    if (Object.hasOwn(TOEGANG, i.a || '')) uit.push(['slot', TOEGANG[i.a]]);
    if (i.s) uit.push(['info', 'Werkt niet het hele jaar']);
    if (i.g) uit.push(['info', 'De plek op de kaart is geschat']);
    return uit;
  }
  const weetLijst = p => { const w = weetjes(p); return w.length ? el('ul', { className: 'plek-weet' }, w.map(([icoon, t]) => el('li', {}, ic(icoon), el('span', { textContent: t })))) : null; };
  const naam = p => p.i.n || S().een, onder = p => p.i.n ? S().een : S().hint;
  const route = p => { const a = link('Route', 'gaan', A.mapsUrl(p)); a.classList.add('hoofd'); a.setAttribute('aria-label', 'Route naar ' + naam(p)); return a; };

  // ---------- pagina ----------
  let open = null, doos = null;
  function kies(t) { if (Object.hasOwn(SOORT, t)) { mem.v.soort = t; mem.save(); open = null; } }
  function pagina(t) {
    kies(t); open = null;
    A.openPage('Andere plekken', v => {
      doos = el('div', { className: 'plekken' }); v.append(doos); vul();
      if (!plekken) { const d = doos; laad().then(ok => { if (d.isConnected) vul(!ok); }); }
    });
  }
  function vul(fout) {
    const keuze = el('div', { className: 'plek-keuze', role: 'group', 'aria-label': 'Kies een soort plek' }, soorten().map(([t, s]) =>
      el('button', { type: 'button', 'aria-pressed': String(t === soort()), onclick: () => { kies(t); vul(); doos.querySelector('[aria-pressed=true]').focus({ preventScroll: true }); } }, beeld(t), el('span', { textContent: s.knop }))));
    const uit = [el('p', { className: 'uitleg', textContent: 'Wat zoek je?' }), keuze], punt = A.from, vak = (tekst, ...k) => el('div', { className: 'leegvak' }, el('p', { textContent: tekst }), ...k);
    if (!plekken) uit.push(fout ? vak('De lijst laden lukt nu niet.', btn('Probeer opnieuw', 'volgende', () => { vul(); laad().then(ok => vul(!ok)); }, 'hoofd')) : vak('Plekken laden…'));
    else if (!van(soort()).length) uit.push(vak(`We kennen hier nog geen ${S().veel.toLowerCase()}.`));
    else {
      uit.push(btn('Bekijk op de kaart', 'kaart', () => opKaart(soort())), el('h3', { textContent: 'Dichtbij' }));
      if (punt && A.inArea(punt)) {
        const l = dichtbij(punt, soort(), 15); open ??= l[0].p.id;
        uit.push(el('ul', { className: 'lijst' }, l.map(x => rij(x.p, x.d, punt))));
      } else if (punt) uit.push(vak('Je bent buiten Haarlem en omstreken. Zoek op de kaart een straat.'));
      else uit.push(vak('Zet je locatie aan om te zien wat dichtbij is.', btn('Gebruik mijn locatie', 'plek', () => A.locate().then(() => vul(), e => A.toast(e.message)), 'hoofd')));
      uit.push(el('p', { className: 'uitleg plek-voet', textContent: `Geen tijd of prijs te zien? Dan weten we die niet. Uit OpenStreetMap${datum ? ', bijgewerkt op ' + datum : ''}. Er kunnen plekken ontbreken.` }));
    }
    doos.replaceChildren(...uit);
  }
  function rij(p, d, punt) {
    const aan = open === p.id, extra = weetjes(p).filter(w => w[0] === 'euro' || w[1] === 'Altijd open').map(w => w[1]);
    return el('li', {}, el('button', { type: 'button', className: 'item', 'data-plek': p.id, 'aria-expanded': String(aan), onclick: () => { open = aan ? '' : p.id; vul(); [...doos.querySelectorAll('[data-plek]')].find(b => b.dataset.plek === p.id)?.focus({ preventScroll: true }); } },
      beeld(soort()), el('span', { className: 't' }, el('b', { textContent: naam(p) }), el('small', { textContent: [A.walk(d).replace(' lopen', ''), 'naar het ' + PB.wind(PB.bearing(punt, p)), ...(aan ? [] : extra)].join(', ') })), el('span', { className: 'm', textContent: PB.formatDistance(d) })),
      aan && el('div', { className: 'open' }, weetLijst(p), el('div', { className: 'rij' }, route(p), btn('Op de kaart', 'kaart', () => { opKaart(soort(), p); }))));
  }

  // ---------- op de kaart ----------
  const laag = A.mapLayer(), balk = el('div', { id: 'plek-balk', hidden: true }), kaartje = el('section', { id: 'plek-kaart', 'aria-label': 'Gekozen plek', hidden: true });
  // De knop op de kaart, zodat je hier niet naar hoeft te zoeken.
  $('top').append(el('button', { type: 'button', id: 'plek-knop', onclick: () => pagina() }, beeld('wc'), beeld('water'), el('span', { textContent: 'Toilet, water en meer' })));
  document.body.classList.add('met-plekken');
  $('top').append(balk); $('bottom').append(kaartje);
  let actief = false, gekozen = null, volg = [];
  const hash = p => history.replaceState(null, '', p ? `#plek=${soort()}/${p.id}` : location.pathname + location.search);

  function opKaart(t, p) {
    kies(t); A.go('kaart'); A.home();          // zet eerst een gekozen bak weg
    actief = true; gekozen = null; volg = [];
    document.body.classList.add('plekken-aan'); balk.hidden = kaartje.hidden = false; A.hideBins('plekken', true);
    balk.replaceChildren(beeld(t), el('div', {}, el('b', { textContent: S().veel }), el('small', { role: 'status' })), round('Terug naar de bakken', 'kruis', () => { stop(); A.home(); }));
    if (p) { toon(p); beweeg(p); }
    else {
      begin(); const c = map.getCenter(), punt = A.from && A.inArea(A.from) ? A.from : null, l = dichtbij(punt || { lat: c.lat, lon: c.lng }, t, 4).map(x => x.p);
      if (l.length) A.show(punt ? [punt, ...l] : l, 17);
    }
    teken();
  }
  // Houdt de plek vrij van de balk boven en het kaartje onder of, liggend, rechts.
  function beweeg(p) {
    const m = map.getContainer().getBoundingClientRect(), k = kaartje.getBoundingClientRect(), naast = k.left - m.left > m.width * .3;
    const boven = balk.getBoundingClientRect().bottom - m.top + 40, onder = naast ? 40 : Math.max(40, Math.min(m.bottom - k.top + 40, m.height - boven - 10));
    const punten = A.from && A.inArea(A.from) ? [A.from, p] : [p];
    map.fitBounds(L.latLngBounds(punten.map(x => [x.lat, x.lon])), { paddingTopLeft: [40, boven], paddingBottomRight: [naast ? m.right - k.left + 40 : 80, onder], maxZoom: 17 });
  }
  function stop() {
    if (!actief) return; actief = false; gekozen = null; laag.clear(); A.hideBins('plekken', false);
    document.body.classList.remove('plekken-aan', 'plek-gekozen'); balk.hidden = kaartje.hidden = true; if (location.hash.startsWith('#plek=')) hash(null);
  }
  function begin() {
    gekozen = null; volg = []; hash(null); document.body.classList.remove('plek-gekozen');
    kaartje.replaceChildren(btn(`Dichtstbijzijnde ${S().een.toLowerCase().replace('openbaar ', '')}`, 'gaan', async () => {
      try {
        const punt = A.from || await A.locate();
        if (!A.inArea(punt)) return A.toast('Je bent buiten Haarlem en omstreken.');
        const l = dichtbij(punt, soort(), 1); if (actief && l.length) { toon(l[0].p); beweeg(l[0].p); }
      } catch (e) { A.toast(e.message); }
    }, 'hoofd zweef'));
    teken();
  }
  function afstand(p) {
    const f = A.from, m = A.me, d = f && PB.distance(f, p);
    return el('div', { className: 'meet' }, f ? [el('b', { textContent: PB.formatDistance(d) }), el('span', { textContent: f === m ? A.walk(d) : `vanaf ${f.name}` })] : el('span', { textContent: 'Tik op het rondje om te zien hoe ver het is.' }));
  }
  function toon(p, houd) {
    gekozen = p; if (!houd) volg = []; hash(p); document.body.classList.add('plek-gekozen');
    kaartje.replaceChildren(el('div', { className: 'kaartje' },
      el('div', { className: 'kop' }, beeld(soort()), el('div', {}, el('h2', { textContent: naam(p) }), el('p', { textContent: onder(p) })), round('Sluiten', 'kruis', begin)),
      afstand(p), weetLijst(p), route(p),
      el('div', { className: 'vier plek-drie' }, btn('Volgende', 'volgende', () => volgende(p)), btn('Delen', 'deel', () => A.send(`${naam(p)}:`, `${location.origin}${location.pathname}#plek=${soort()}/${p.id}`)), link('Klopt niet', 'fout', A.noteUrl(p)))));
    teken();
  }
  function volgende(p) {
    if (!volg.length) volg = dichtbij(A.from || p, soort(), 12).map(x => x.p);
    const n = volg[(volg.indexOf(p) + 1) % volg.length];
    if (!n || n === p) return A.toast('Er is geen andere plek dichtbij.');
    toon(n, true); beweeg(n);
  }
  function punt(lat, lon, inhoud, maat, titel, klik, boven) {
    laag.marker({ lat, lon }, inhoud, { size: maat, title: titel, onclick: klik, top: boven ? 1000 : 0 });
  }
  function teken() {
    if (!actief) return; laag.clear();
    const z = map.getZoom(), ruim = map.getBounds().pad(.15), echt = map.getBounds(), maat = z >= 17 ? 0 : 58, vakken = new Map(); let n = 0;
    for (const p of van(soort())) {
      if (echt.contains([p.lat, p.lon])) n++;
      if (p === gekozen || !ruim.contains([p.lat, p.lon])) continue;
      const q = map.project([p.lat, p.lon], z), k = maat ? Math.floor(q.x / maat) + '_' + Math.floor(q.y / maat) : p.id;
      if (vakken.has(k)) vakken.get(k).push(p); else vakken.set(k, [p]);
    }
    const een = (p, aan) => punt(p.lat, p.lon, el('div', { className: 'plek-punt' + (aan ? ' gekozen' : '') }, beeld(soort())), 46, naam(p), () => toon(p), aan);
    for (const g of vakken.values()) {
      if (g.length === 1) { een(g[0]); continue; }
      const lat = g.reduce((s, p) => s + p.lat, 0) / g.length, lon = g.reduce((s, p) => s + p.lon, 0) / g.length, b = el('div', { className: 'plek-groep', textContent: g.length }); b.style.color = b.style.borderColor = S().kleur;
      punt(lat, lon, b, 46, `${g.length} plekken, tik om in te zoomen`, () => map.setView([lat, lon], Math.min(18, z + 2)));
    }
    if (gekozen) een(gekozen, true);
    const s = balk.querySelector('small'), t = n ? `${n} in beeld` : 'Niets in beeld. Zoom uit.'; if (s.textContent !== t) s.textContent = t;
  }
  map.on('moveend', teken);
  const ververs = () => { if (actief && gekozen) kaartje.querySelector('.meet')?.replaceWith(afstand(gekozen)); };
  A.on('place', ververs);
  A.on('choose', stop);                        // kies je een bak, dan zijn de bakken weer in beeld
  $('locate').addEventListener('click', () => { if (actief) A.locate().then(ververs, () => {}); });

  async function vanLink() {
    const m = /^#plek=([a-z]+)\/(\w+\/\d+)$/.exec(location.hash); if (!m || !Object.hasOwn(SOORT, m[1])) return;
    if (!await laad()) return A.toast('De lijst met plekken laden lukt nu niet.');
    const p = van(m[1]).find(x => x.id === m[2]); if (p) opKaart(m[1], p); else A.toast('Deze plek staat niet meer in de lijst.');
  }
  A.ready.then(vanLink); addEventListener('hashchange', vanLink);
  A.addMore(10, () => [el('h3', { textContent: 'Andere plekken' }), el('ul', { className: 'lijst' }, A.action('plekken', 'Toilet, water en meer', 'Ook textiel, batterijen en de milieustraat', () => pagina()))]);
  // Voor andere uitbreidingen: PBPlekken.open('batterij') opent de pagina met die soort gekozen.
  window.PBPlekken = { open: pagina, soorten: Object.keys(SOORT) };
})();
