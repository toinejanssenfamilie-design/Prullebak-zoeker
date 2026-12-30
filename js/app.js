(function () {
  'use strict';
  const { TYPES, AREA } = PB, $ = id => document.getElementById(id);

  // ---------- hulpjes ----------
  const P = {
    omlaag: '<path d="m6 9.500 6 6 6-6"/>', zoek: '<circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4 4"/>', kruis: '<path d="M6 6l12 12M18 6 6 18"/>', plek: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/>',
    terug: '<path d="M19 12H5M11 6l-6 6 6 6"/>', kaart: '<path d="M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7zM9 4v13M15 7v13"/>', lijst: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>', hulp: '<circle cx="12" cy="12" r="9"/><path d="M9.300 9.300a2.800 2.800 0 1 1 4 2.600c-.9.500-1.300 1-1.300 2M12 17.200v.1"/>', meer: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    regels: '<path d="M9 6.500h11M9 12h11M9 17.500h11M4.500 6.500v.1M4.500 12v.1M4.500 17.500v.1"/>', rolstoel: '<circle cx="10" cy="4.500" r="1.800"/><path d="M10 8.500v6h5.500l3 5.500M10 11h4.500M7.500 12.300a4.700 4.700 0 1 0 6.300 6.200"/>', luier: '<circle cx="12" cy="12" r="8.500"/><path d="M9 10.500v.1M15 10.500v.1M8.800 14.500a4 4 0 0 0 6.400 0M12 3.500c-1.500 1.200-1 3 .8 2.800"/>', verdieping: '<path d="M3.500 20h4.500v-5h4.500v-5H17V5h3.500"/>', huis: '<path d="M4 11 12 4l8 7v9.500h-5.500V15h-5v5.500H4z"/>',
    hart: '<path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z"/>', deel: '<path d="M12 15V3.500M8 7l4-4 4 4M6 11H5v9.500h14V11h-1"/>', gaan: '<path d="M20.500 3.500 3.500 10.700l7 2.800 2.800 7z"/>', volgende: '<path d="M5 12h14M13 6l6 6-6 6"/>', fout: '<path d="M12 4 2.800 20h18.400zM12 10v4.500M12 17.300v.1"/>', plus: '<path d="M12 5v14M5 12h14"/>', min: '<path d="M5 12h14"/>', check: '<path d="m5 12.500 4.500 4.500L19.500 7"/>', telefoon: '<rect x="6.500" y="2.500" width="11" height="19" rx="2.500"/><path d="M10.500 18.500h3"/>', slot: '<rect x="5" y="10.500" width="14" height="10" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>', kies: '<path d="m8 9.500 4-4 4 4M8 14.500l4 4 4-4"/>', tandwiel: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>', uit: '<path d="M13 4h7v7M20 4l-9 9M10 5H4v15h15v-6"/>', wc: '<path d="M6 3.500h5v8H6zM6 11.500h12.500c0 3.600-2.200 6-5 6.800V21H8.500v-3.200C7 16.300 6 14.200 6 11.500z"/>', druppel: '<path d="M12 3.500s6.500 7 6.500 11.300a6.500 6.500 0 0 1-13 0C5.500 10.500 12 3.500 12 3.500z"/>', persoon: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500a7.500 7.500 0 0 1 15 0"/>', filter: '<path d="M4 6h16M7 12h10M10 18h4"/>', klok: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>', euro: '<path d="M17.500 6.200A7 7 0 1 0 17.500 17.800M4 10.300h9M4 13.700h8"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.1"/>', ster: '<path fill="currentColor" d="m12 3 2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L12 16.800l-5.400 2.900 1.100-6.100-4.500-4.200 6.100-.8z"/>', wis: '<path d="M4 7h16M9 7V4h6v3M6.500 7l1 13.500h9l1-13.500M10 11v5.500M14 11v5.500"/>', kopie: '<rect x="8" y="8" width="12" height="12.500" rx="2.500"/><path d="M16 8V5.500A2 2 0 0 0 14 3.500H6a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2h2"/>'
  };
  const PARSER = new DOMParser();
  const ICONS = new Map();   // elk icoon een keer lezen, daarna kopieren
  function ic(name) {
    if (ICONS.has(name)) return ICONS.get(name).cloneNode(true);
    const svg = PARSER.parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]}</svg>`, 'image/svg+xml').documentElement;
    const s = document.createElement('span'); s.className = 'i'; s.append(document.importNode(svg, true)); if (P[name]) ICONS.set(name, s); return s.cloneNode(true);
  }
  // Tekst van buiten komt altijd als tekst op het scherm, nooit als code.
  function el(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (v != null) { if (k.includes('-') || k === 'role') e.setAttribute(k, v); else e[k] = v; }
    e.append(...kids.flat().filter(k => k != null && k !== false)); return e;
  }
  const tile = t => el('img', { src: `icons/tile-${t}.svg`, alt: '' });
  const btn = (text, icon, onclick, cls = '') => el('button', { type: 'button', className: 'knop ' + cls, onclick }, icon && ic(icon), el('span', { textContent: text }));
  const link = (text, icon, href) => el('a', { className: 'knop', href, target: '_blank', rel: 'noopener' }, icon && ic(icon), el('span', { textContent: text }));
  const round = (label, icon, onclick, pressed) => el('button', { type: 'button', className: 'rond', 'aria-label': label, 'aria-pressed': pressed == null ? null : String(pressed), onclick }, ic(icon));
  let toastTimer, sayTimer;
  // Alleen voor VoiceOver. De laatste zin wint, zodat hij niet door elkaar praat.
  function say(text) { clearTimeout(sayTimer); $('spreek').textContent = ''; sayTimer = setTimeout(() => { $('spreek').textContent = text; }, 500); }
  const spoken = m => PB.formatDistance(m).replace(/ km$/, ' kilometer').replace(/ m$/, ' meter');
  function toast(text, knop, doe) {   // met een knop, zoals 'Zet terug', blijft hij langer staan
    const t = $('toast'); clearTimeout(toastTimer); clearTimeout(sayTimer); t.textContent = text; t.classList.add('aan');
    if (knop) t.replaceChildren(el('span', { textContent: text }), el('button', { type: 'button', textContent: knop, onclick: () => { t.classList.remove('aan'); t.textContent = ''; doe(); } }));
    toastTimer = setTimeout(() => { t.classList.remove('aan'); toastTimer = setTimeout(() => { t.textContent = ''; }, 300); }, knop ? 8000 : 2500 + text.length * 70);
  }

  // ---------- focus (VoiceOver en toetsenbord) ----------
  // Safari op iPhone geeft een aangetikte knop geen focus; daarom onthouden we de laatste tik.
  let tapped = null; document.addEventListener('click', e => { tapped = e.target.closest?.('button,a,[role=button]'); }, true);
  const mine = host => { const a = document.activeElement; return a && a !== document.body ? (host.contains(a) ? a : null) : tapped && host.contains(tapped) ? tapped : null; };
  const nameOf = e => e.getAttribute('aria-label') || e.textContent, stops = host => [...host.querySelectorAll('button,a[href],input,select')];
  const refocus = (host, name, i) => { const all = stops(host), e = (name && all.find(x => nameOf(x) === name)) || all[i]; e?.focus({ preventScroll: true }); return !!e; };
  function stay(host, draw) { const a = mine(host), name = a && nameOf(a), i = a ? stops(host).indexOf(a) : -1; draw(); if (a) refocus(host, name, i); }   // opnieuw tekenen zonder de plek te verliezen
  function land(e) { if (e) { e.tabIndex = -1; e.focus({ preventScroll: true }); } }
  // Wat achter een scherm of de wijzer ligt, is ook voor VoiceOver weg.
  function layers() { const over = !$('view').hidden; for (const id of ['map', 'top', 'bottom']) $(id).inert = over || guiding && !(opKaart && id === 'map'); $('view').inert = guiding; }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (guiding) stopGuide(); else if (!$('results').hidden) { hideResults(); $('q').focus(); } else if (page) closePage(); else if (tab === 'kaart' && chosen) home();
  });

  // ---------- opslag op dit toestel ----------
  const KEY = 'pb_v3', store = { saved: [], where: {}, theme: 'auto', maps: '', view: [], opent: 'mij', namen: 'gewoon', wakker: 'aan', gps: false, tempo: 'gewoon', liever: 'aan', groepjes: 'aan', beweging: 'gewoon', kompas: '', soort: 'wc', f: {} }, NIEUW = { ...store };
  try {
    const nieuw = localStorage.getItem(KEY), o = JSON.parse(nieuw || localStorage.getItem('pb_v2'));   // je instellingen van Binloo gaan mee
    for (const k in store) if (o && (nieuw || !/^(saved|where|soort)$/.test(k)) && typeof o[k] === typeof store[k] && Array.isArray(o[k]) === Array.isArray(store[k])) store[k] = o[k] ?? store[k];
  } catch { /* geen opslag */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* vol of uit */ } };

  // ---------- toestand ----------
  let bins = [], filter = Object.hasOwn(TYPES, store.soort) ? store.soort : 'wc', me = null, spot = null, chosen = null, order = [], tab = 'kaart', loadState = 'Toiletten laden…', dataDate = '', heading = null, guiding = false, watchId = null, target = null, plek = null;   // target: waar de wijzer heen loopt. plek: een eigen plek of een vriend
  const from = () => spot || me, NEAR = { wc: 'toilet', water: 'watertap' }, veel = () => filter === 'wc' ? 'toiletten' : 'watertappen';
  const typeName = b => TYPES[b.types[0]].name, straat = b => typeof b.i.p === 'string' ? b.i.p.split(',')[0].replace(/ \d+[ \w/-]*$/, '') : '', eigenNaam = b => !!(b.i.n || straat(b)), naam = b => b.i.n || straat(b) || typeName(b);
  // ---------- filters ---------- een toilet waarvan we iets niet weten, valt weg als je er wel op filtert
  const F = store.f, FILTERS = {
    nu:       ['Nu open', 'klok', b => PBOpen(b.i.h, undefined, b.i.z) === true],
    gratis:   ['Gratis', 'euro', b => b.i.f === 'no'],
    schoon:   ['Schoon', 'ster', b => b.ster?.g >= 3.5],
    rolstoel: ['Rolstoel', 'check', b => b.i.w === 'yes'],
    luier:    ['Verschoontafel', 'check', b => !!b.i.l]
  }, VOOR = { '': 'Iedereen', m: 'Heren', v: 'Dames' };
  const klanten = () => F.klanten !== false, aantalF = () => filter !== 'wc' ? 0 : Object.keys(FILTERS).filter(k => F[k]).length + (F.voor ? 1 : 0) + (klanten() ? 0 : 1);
  const past = b => (klanten() || !b.restricted) && (F.voor !== 'm' || b.i.x !== 'v') && (F.voor !== 'v' || b.i.x !== 'm') && Object.keys(FILTERS).every(k => !F[k] || FILTERS[k][2](b));
  const fits = (b, f = filter) => b.types.includes(f) && (f !== 'wc' || past(b));
  const listName = () => filter === 'wc' ? 'wc' + JSON.stringify(F) + (F.nu ? Math.floor(Date.now() / 6e5) : '') : filter;   // 'nu open' elke tien minuten opnieuw bekijken
  const telSoort = () => filter === 'wc' && !klanten() ? 'wcvrij' : filter;
  const tempo = () => ({ rustig: 65 / 80, snel: 95 / 80 })[store.tempo] || 1;   // hoe snel je loopt; gewoon is 80 meter per minuut
  const walk = m => { const min = Math.max(1, Math.round(m * 1.3 / 80 / tempo())); return `± ${min} min lopen`; };
  const inArea = p => PB.inGebied(p);
  // Houdt alleen de n dichtste bij. Vlak rekenen is binnen dit gebied precies genoeg om te vergelijken.
  function nearest(p, f, n, alle) {   // alle: ook toiletten die alleen voor klanten zijn
    const rad = Math.PI / 180, kx = Math.cos(p.lat * rad), ky = Math.sin(p.lat * rad) * rad / 2, best = [];
    for (const b of bins) {
      if (b.gone || b.restricted && !alle || !fits(b, f)) continue;
      const y = b.lat - p.lat, x = (b.lon - p.lon) * (kx - ky * y), s = x * x + y * y;
      if (best.length === n && s >= best[n - 1].s) continue;
      let i = best.length; while (i && best[i - 1].s > s) i--;
      best.splice(i, 0, { b, s }); if (best.length > n) best.pop();
    }
    return best.map(({ b }) => ({ b, d: PB.distance(p, b) })).sort((x, y) => x.d - y.d);
  }

  // Is het nu dicht? 's Nachts geldt dat ook voor een toilet in een gebouw zonder bekende tijden: daar kom je dan meestal niet in.
  const nuDicht = b => { const o = PBOpen(b.i.h, undefined, b.i.z), u = new Date().getHours(); return o === false || o == null && !!b.i.v && (u >= 22 || u < 7); };
  // Is de dichtste gemeld als kapot (300 meter verder een goede) of nu dicht (1500 meter verder een open)? Dan gaat die andere voor. Eén melding 'kapot' telt een week.
  function liever(l, get = x => x.b) {
    if (store.liever === 'uit') return l;
    const bad = x => { const m = get(x).meld; return m && (m.kapot > 1 || m.kapot && Date.now() - new Date(m.on) < 7 * 864e5); };
    if (!l.length || !bad(l[0]) && !nuDicht(get(l[0]))) return l;
    const i = l.findIndex(x => !bad(x) && !nuDicht(get(x))); if (i < 0 || l[i].d - l[0].d > (bad(l[0]) ? 300 : 1500)) return l;
    toast(bad(l[0]) ? 'De dichtstbijzijnde is kapot of dicht. Dit is de volgende.' : 'De dichtstbijzijnde is nu waarschijnlijk dicht. Dit is de volgende.');
    return [l[i], ...l.filter((_, j) => j !== i)];
  }

  // ---------- uitbreidingen (zie UITBREIDEN.md) ----------
  const hooks = {}, moreParts = [], cardParts = [], infoParts = [], startParts = []; let page = null;
  const emit = (name, x) => (hooks[name] || []).forEach(f => { try { f(x); } catch (e) { console.error(name, e); } });
  const parts = (list, x) => [...list].sort((a, b) => a.order - b.order).map(p => { try { return p.make(x); } catch (e) { console.error(e); return null; } });

  // ---------- kaart ----------
  const area = L.latLngBounds([AREA.south, AREA.west], [AREA.north, AREA.east]);
  // Zolang we niet weten waar je bent: het land waar de klok van je telefoon op staat.
  const START = { London: [52.8, -1.8, 6], Berlin: [51.2, 10.3, 6], Brussels: [50.7, 4.6, 7], Madeira: [32.75, -16.95, 10] }[Intl.DateTimeFormat().resolvedOptions().timeZone?.split('/').pop()] || [52.2, 5.3, 7];
  // kaart.js kiest zelf: vloeiend (MapLibre) of gewoon (Leaflet). map werkt in beide gevallen als een Leaflet-kaart.
  const begin = store.view.length === 3 && store.view.every(Number.isFinite) && area.contains(store.view.slice(0, 2)) ? [...store.view] : START;
  if (store.opent !== 'laatst' && begin[2] >= 11 && begin[2] < 15) begin[2] = 15;   // zo zie je losse toiletten en geen rondjes met een aantal
  const map = PBKaart.maak('map', { namen: store.namen, groepjes: store.groepjes, center: begin.slice(0, 2), zoom: begin[2], minZoom: 5, maxZoom: 19, maxBounds: area.pad(.4), icons: Object.fromEntries(['wc', 'wc-m', 'wc-v', 'wc-klant', 'water'].map(t => [t, `icons/${t}.svg`])) });
  $('zoom').append(round('Inzoomen', 'plus', () => map.setZoom(map.getZoom() + 1)), round('Uitzoomen', 'min', () => map.setZoom(map.getZoom() - 1)));
  const layer = L.layerGroup().addTo(map);
  let meMark, meRing, spotMark, line, chosenMark, NONE = [], drawn = { name: '', lists: NONE }, shown = new Map(), glideNo = 0;
  const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  const groupColor = () => css('--' + filter);
  const looks = b => [b.types.includes('wc') && filter === 'wc' ? b.restricted ? 'wc-klant' : b.i.x === 'm' || b.i.x === 'v' ? 'wc-' + b.i.x : 'wc' : 'water'];
  const noLine = new Set();   // uitbreidingen mogen het lijntje verbergen
  function hideLine(name, on = true) { if (on) noLine.add(name); else noLine.delete(name); drawLine(); }
  // Eigen spelden en lijnen van een uitbreiding. Werkt op beide kaarten en blijft staan als de kaart wisselt.
  function mapLayer() {
    const g = L.layerGroup().addTo(map);
    return {
      marker(p, node, { size = 44, anchor, title = '', onclick, top = 0 } = {}) {
        const [w, h] = [].concat(size, size); const m = L.marker([p.lat, p.lon], { icon: L.divIcon({ html: node, className: '', iconSize: [w, h], ...(anchor && { iconAnchor: anchor }) }), title, alt: title, interactive: !!onclick, keyboard: !!onclick, zIndexOffset: top });
        if (onclick) m.on('click', onclick); return m.addTo(g);
      },
      line(points, { color = css('--actie'), width = 6, dash, edge } = {}) {
        const at = points.map(p => [p.lat, p.lon]), draw1 = (c, w, d) => L.polyline(at, { color: c, weight: w, opacity: 1, dashArray: d, interactive: false }).addTo(g);
        if (edge) draw1(edge, width + 4); return draw1(color, width, dash);
      },
      clear() { g.clearLayers(); }, remove() { g.clearLayers(); g.remove(); }
    };
  }
  // Ver uitgezoomd tonen we per gebied hoeveel er staat. Dichterbij komen de echte plekken.
  const VER = 13, far = () => map.getZoom() < VER;
  const short = n => n < 1000 ? String(n) : n < 10000 ? (n / 1000).toFixed(1).replace('.', ',') + 'k' : Math.round(n / 1000) + 'k';
  function overview(on, kind, color, ink = '#ffffff') {
    on.clear(); if (!far()) return 0;
    const z = map.getZoom(), view = map.getBounds().pad(.1), real = map.getBounds(), groups = new Map(); let sum = 0;
    for (const c of PBLijst.counts(kind)) {
      if (!view.contains([c.lat, c.lon])) continue; if (real.contains([c.lat, c.lon])) sum += c.n;
      const p = map.project([c.lat, c.lon], z), k = Math.floor(p.x / 84) + '_' + Math.floor(p.y / 84), g = groups.get(k) || { n: 0, a: 0, o: 0 };
      g.n += c.n; g.a += c.lat * c.n; g.o += c.lon * c.n; groups.set(k, g);
    }
    for (const g of groups.values()) {
      const p = { lat: g.a / g.n, lon: g.o / g.n }, w = Math.round(Math.min(66, Math.max(44, 40 + 6 * Math.log10(g.n)))), box = el('div', { className: 'groep', textContent: short(g.n) }); box.style.background = color; box.style.color = ink;
      on.marker(p, box, { size: w, title: `${g.n} in dit gebied, tik om in te zoomen`, onclick: () => map.setView([p.lat, p.lon], Math.min(VER + 1, Math.floor(z) + 2)) });
    }
    return sum;
  }
  const farLayer = mapLayer(); let farDrawn = false;
  const loadView = () => { if (!far()) PBLijst.need(PBLijst.inView(edge(.1))); else if (map.getZoom() >= 9) PBLijst.fijner(edge(.1)); };
  const edge = pad => { const b = map.getBounds().pad(pad); return { south: b.getSouth(), north: b.getNorth(), west: b.getWest(), east: b.getEast() }; };
  // Hoeveel er in beeld staat. Rekent met gewone getallen, want dit gebeurt na elke beweging.
  function inSight(kind, lists) {
    const r = edge(0), ok = x => x.lat > r.south && x.lat < r.north && x.lon > r.west && x.lon < r.east; let n = 0;
    if (far()) { for (const c of PBLijst.counts(kind)) if (ok(c)) n += c.n; } else for (const l of lists) for (const b of l) if (ok(b)) n++;
    return n;
  }
  function draw() {
    let count;
    if (map.gl) count = drawFast();
    else {
      if (far()) { count = overview(farLayer, telSoort(), groupColor(), '#ffffff'); farDrawn = true; } else { if (farDrawn) { farLayer.clear(); farDrawn = false; } count = inSight(filter, PBLijst.parts(PBLijst.inView(edge(0)), listName(), b => fits(b))); }
      drawPlain();
    }
    drawChosen();
    const c = map.getCenter(), wat = veel(), text = loadState || (!inArea({ lat: c.lat, lon: c.lng }) ? 'Hier hebben we nog geen toiletten' : count ? `${count} ${wat} in beeld` : aantalF() ? `Geen ${wat} hier. Zoom uit of pas je filter aan.` : `Geen ${wat} hier. Zoom uit.`);
    if ($('status').textContent !== text) { $('status').textContent = text; $('status').classList.toggle('stil', /in beeld$/.test(text)); }
    return count;
  }
  // Vloeiende kaart: de videochip doet het werk. Wij geven alleen iets door als er echt iets verandert.
  function drawFast() {
    const kleur = groupColor(), name = listName(), test = b => fits(b);
    if (farDrawn) { farLayer.clear(); farDrawn = false; }   // aantallen van de lichte startkaart, anders staan ze dubbel
    map.toonOverzicht(PBLijst.counts(telSoort()), kleur, '#ffffff');
    const seen = PBLijst.parts(PBLijst.inView(edge(.05)), name, test);
    // Staat alles al op de kaart, dan laten we het staan. Anders pakken we meteen een ruime rand mee.
    if (!far() && (drawn.name !== name || !seen.every(l => drawn.lists.includes(l)) || drawn.turn !== PBLijst.turn)) drawn = { turn: PBLijst.turn, name, lists: PBLijst.parts(PBLijst.inView(edge(.6)), name, test) };
    if (drawn.name === name) map.toonPunten(drawn.lists, { zacht: false, beeld: looks, kleur, inkt: '#ffffff', kies: tap, weg: chosen?.id });
    return inSight(telSoort(), seen);
  }
  // Gewone kaart: plekken die blijven, blijven staan. Zo knippert er niets.
  function drawPlain() {
    const z = map.getZoom(), size = z >= 18 || store.groepjes === 'uit' && z >= 16 ? 0 : z === 17 || store.groepjes === 'uit' ? 34 : 48, cells = new Map(), next = new Map();
    const r = edge(.15), color = groupColor();
    for (const l of far() ? [] : PBLijst.parts(PBLijst.inView(r), listName(), b => fits(b))) for (const b of l) {
      if (b === chosen || b.lat < r.south || b.lat > r.north || b.lon < r.west || b.lon > r.east) continue;
      const p = map.project([b.lat, b.lon], z), k = size ? Math.floor(p.x / size) + '_' + Math.floor(p.y / size) : b.id;
      if (cells.has(k)) cells.get(k).push(b); else cells.set(k, [b]);
    }
    const zet = (id, maak) => next.set(id, shown.get(id) || maak().addTo(layer));
    for (const [k, g] of cells) if (g.length < 3) for (const b of g) zet(b.id, () => pin(b)); else zet(`${z} ${k} ${g.length} ${g[0].id} ${color}`, () => cluster(g));
    for (const [id, m] of shown) if (!next.has(id)) layer.removeLayer(m);
    shown = next;
  }
  function pin(b, on) {
    const w = 38 * looks(b).length + 10, box = el('div', { className: 'pin' + (on ? ' gekozen' : '') }, looks(b).map(t => el('img', { src: `icons/${t}.svg`, alt: '' })));
    return L.marker([b.lat, b.lon], { icon: L.divIcon({ html: box, className: '', iconSize: [w, 48], iconAnchor: [w / 2, 46] }), title: naam(b), alt: naam(b), zIndexOffset: on ? 1000 : 0 }).on('click', () => tap(b));
  }
  function cluster(g) {
    const lat = g.reduce((s, b) => s + b.lat, 0) / g.length, lon = g.reduce((s, b) => s + b.lon, 0) / g.length, w = Math.min(60, 44 + g.length / 3);
    const box = el('div', { className: 'groep', textContent: g.length }); box.style.background = groupColor();
    return L.marker([lat, lon], { icon: L.divIcon({ html: box, className: '', iconSize: [w, w] }), title: `${g.length} ${veel()}`, alt: `${g.length} ${veel()}, tik om in te zoomen` }).on('click', () => map.setView([lat, lon], Math.min(18, map.getZoom() + 2)));
  }
  // De gekozen plek groeit zacht op, en krimpt weer als je een andere kiest.
  function drawChosen() {
    const want = chosen; if ((chosenMark?.bin || null) === want) return;
    const old = chosenMark; chosenMark = null;
    if (old) { old.getElement()?.querySelector('.pin')?.classList.add('klaar'); setTimeout(() => old.remove(), PBKaart.rustig() ? 0 : 200); }
    if (want) { chosenMark = pin(want, true); chosenMark.bin = want; chosenMark.addTo(map); }
  }
  // Tik op een toilet: kies het, en schuif de kaart als het achter het kaartje of de zoekbalk zit.
  function tap(b) {
    if (guiding) return;   // onderweg kies je niet per ongeluk iets anders
    choose(b);
    map.panInside([b.lat, b.lon], room());
  }
  function drawLine() {
    const p = from(), doel = guiding && target || chosen; if (!doel || !p || noLine.size) { line?.remove(); line = null; return; }
    const at = [[p.lat, p.lon], [doel.lat, doel.lon]];
    if (line) line.setLatLngs(at).setStyle({ color: css('--actie') }); else line = L.polyline(at, { color: css('--actie'), weight: 6, dashArray: '1 12', interactive: false }).addTo(map);
  }
  // Je eigen stip glijdt naar de nieuwe plek in plaats van te springen.
  function drawMe(p) {
    const at = L.latLng(p.lat, p.lon), no = ++glideNo;
    if (!meMark) {
      meRing = L.circle(at, { radius: p.acc, color: '#1769e0', weight: 1, fillOpacity: .12, interactive: false }).addTo(map);
      meMark = L.marker(at, { icon: L.divIcon({ html: el('i', { className: 'kijkt', hidden: true }), className: 'ik', iconSize: [20, 20] }), interactive: false, keyboard: false, zIndexOffset: 500 }).addTo(map);
      return drawCone();
    }
    meRing.setLatLng(at).setRadius(p.acc);
    const a = meMark.getLatLng(), t0 = performance.now(), far = a.distanceTo(at);
    if (far < .3 || far > 150 || guiding && !opKaart || tab !== 'kaart' || PBKaart.rustig() || document.hidden) meMark.setLatLng(at);
    else requestAnimationFrame(function step(t) {
      if (no !== glideNo) return; const k = Math.min(1, Math.max(0, (t - t0) / 800)), e = 1 - (1 - k) ** 3;
      meMark.setLatLng([a.lat + (at.lat - a.lat) * e, a.lng + (at.lng - a.lng) * e]); if (k < 1) requestAnimationFrame(step);
    });
    drawCone();
  }
  // Lichtbundel in de kijkrichting. Alleen als het kompas of de gps een richting geeft.
  let coneTurn = 0, coneWait = false, coneFor;
  function drawCone() {
    coneWait = false; const c = meMark?.getElement()?.querySelector('.kijkt'); if (!c) return;
    if (coneFor === heading || guiding && !opKaart) return; coneFor = heading; c.hidden = !heading; if (!heading) return;
    coneTurn += ((heading.deg - coneTurn) % 360 + 540) % 360 - 180; c.style.transform = `rotate(${coneTurn}deg)`;
  }
  for (const n of ['deviceorientation', 'deviceorientationabsolute']) addEventListener(n, () => { if (!coneWait && meMark) { coneWait = true; requestAnimationFrame(drawCone); } });
  map.on('thema', () => { drawLine(); draw(); }); map.on('groepjes', () => draw());
  map.on('engine', () => { shown = new Map(); layer.clearLayers(); drawn = { name: '', lists: NONE }; coneFor = null; });
  // Houdt rekening met de zoekbalk boven en het kaartje onder (of rechts, als je telefoon ligt).
  function room() {
    if (guiding && opKaart) return { paddingTopLeft: [50, 70], paddingBottomRight: [50, Math.min($('guide').offsetHeight + 40, map.getSize().y * .6)] };
    const m = map.getSize(), b = $('bottom'), side = b.offsetLeft > m.x * .3;
    return { paddingTopLeft: [44, side ? 80 : $('top').offsetHeight + 60], paddingBottomRight: side ? [m.x - b.offsetLeft + 40, 40] : [44, Math.min(b.offsetHeight + 16, m.y * .6)] };
  }
  function show(points, maxZoom = 18) { map.fitBounds(L.latLngBounds(points.map(p => [p.lat, p.lon])), { ...room(), maxZoom }); }

  // ---------- kaartje onderin ----------
  function home() {
    const back = mine($('card')); chosen = null; order = []; drawLine(); setHash(''); document.body.classList.remove('gekozen-bak');
    tekenStart();
    draw(); if (back) $('card').querySelector('.hoofd').focus({ preventScroll: true });
  }
  function tekenStart() {
    $('card').replaceChildren(el('div', { className: 'start' }, el('button', { type: 'button', className: 'start-wc hoofd ' + filter, onclick: () => find() }, ic(filter === 'wc' ? 'wc' : 'druppel'), el('span', { textContent: filter === 'wc' ? 'Toilet zoeken' : 'Water zoeken' })), parts(startParts)));
  }
  function meet(b) {
    const p = from(), d = p && PB.distance(p, b);
    return el('div', { className: 'meet' }, p ? [el('b', { textContent: PB.formatDistance(d) }), el('span', { textContent: spot ? `vanaf ${spot.name}` + (me && inArea(me) ? `, ${PB.formatDistance(PB.distance(me, b))} vanaf jou` : '') : walk(d) })] : el('span', { textContent: 'Zet je locatie aan om te zien hoe ver het is.' }), kaartdelen.tel(order.indexOf(b), order.length));
  }
  const isApple = () => store.maps ? store.maps === 'apple' : /iPhone|iPad|Macintosh/.test(navigator.userAgent), mapsName = () => isApple() ? 'Apple Kaarten' : 'Google Maps';
  function mapsUrl(b) {
    return isApple() ? `https://maps.apple.com/?daddr=${b.lat},${b.lon}&dirflg=w` : `https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lon}&travelmode=walking`;
  }
  const kaartdelen = {
    tel: (i, n) => i >= 0 && n > 1 && el('span', { className: 'kk-tel', textContent: `${i + 1} van ${n}` }),
    // twee manieren om er te komen: de pijl volgen, of de route op de kaart
    gaan: start => el('div', { className: 'kk-gaan' }, btn('Volg de pijl', 'gaan', () => start(false), 'hoofd'), btn('Volg de kaart', 'kaart', () => start(true))),
    rij(i, n, stap, meer) {
      const v = btn('Vorige', 'terug', () => stap(-1)), w = btn('Volgende', 'volgende', () => stap(1)); v.dataset.blader = -1; w.dataset.blader = 1; v.disabled = i <= 0; w.disabled = n > 1 && i === n - 1;
      return el('div', { className: 'kk-rij' }, v, btn('Meer info', 'info', meer), w);
    },
    keuzes: (...k) => el('ul', { className: 'kk-keuzes' }, k),
    keuze(icon, title, sub, x) { const li = action(icon, title, sub, x); if (typeof x === 'string') { li.firstChild.target = '_blank'; li.firstChild.rel = 'noopener'; } return li; },
    naBlader(host, stap) { const k = host.querySelector(`[data-blader="${stap}"]`); (k && !k.disabled ? k : host.querySelector('h2'))?.focus({ preventScroll: true }); }
  };
  // ---------- wat we van een plek weten ----------
  const WOORD = { Mo: 'ma', Tu: 'di', We: 'wo', Th: 'do', Fr: 'vr', Sa: 'za', Su: 'zo', PH: 'feestdagen', SH: 'schoolvakantie', off: 'dicht', closed: 'dicht', sunrise: 'zonsopgang', sunset: 'zonsondergang', Jan: 'jan', Feb: 'feb', Mar: 'mrt', Apr: 'apr', May: 'mei', Jun: 'jun', Jul: 'jul', Aug: 'aug', Sep: 'sep', Oct: 'okt', Nov: 'nov', Dec: 'dec' };
  const tijden = h => /^24\/7$/.test(h) ? 'Altijd open' : 'Open: ' + h.split(/("[^"]*")/).map((x, i) => i % 2 ? x.slice(1, -1) : x.replace(/[A-Za-z]+/g, w => Object.hasOwn(WOORD, w) ? WOORD[w] : w).replace(/\s*;\s*/g, ', ').replace(/,(?=\S)/g, ', ').replace(/(\d\d:\d\d)-(?=\d\d:\d\d)/g, '$1 tot ')).join('').replace(/[\s,]+$/, '');
  function prijs(i) {
    // '0.50 EUR', '0,50€', '50 ct', '20p', '0.20 GBP': altijd netjes met het goede teken ervoor. Iets anders laten we staan zoals het is.
    const t = (i.c || '').trim(), m = /^(?:€|£|EUR|GBP)?\s*(\d*)(?:[.,](\d{1,2}))?\s*(?:€|£|EUR|euro|GBP)?$/i.exec(t), k = /^(\d{1,3})\s*(?:ct|cents?|p|pence)\.?$/i.exec(t), cent = k ? +k[1] : m && (m[1] || m[2]) ? +(m[1] || 0) * 100 + +(m[2] || '').padEnd(2, '0') : null;
    const pond = /£|GBP|\dp|pence/i.test(t) || i.z === 'gb' && !/€|EUR/i.test(t); if (cent === 0 && i.f !== 'yes') return 'Gratis';
    const c = cent ? `${pond ? '£' : '€'} ${Math.floor(cent / 100)},${String(cent % 100).padStart(2, '0')}` : cent === null ? t : '';
    return i.f === 'no' ? 'Gratis' : i.f === 'donation' ? 'Vrijwillige bijdrage' : c ? 'Kost ' + c : i.f === 'yes' ? 'Betaald' : '';
  }
  const cijfer = b => b.ster?.n ? b.ster.g.toFixed(1).replace('.', ',') : '', openNu = b => /^24\/7$/.test(b.i.h || '') ? 'Altijd open' : { true: 'Nu open', false: 'Nu dicht' }[PBOpen(b.i.h, undefined, b.i.z)] || '';
  const WIE = { m: 'Alleen voor heren', v: 'Alleen voor dames', b: 'Voor iedereen' };
  const onder = b => !b.types.includes('wc') ? (eigenNaam(b) ? typeName(b) : TYPES.water.hint) : b.i.a === 'customers' ? 'Alleen voor klanten' : b.i.v ? 'In een gebouw' : TYPES.wc.hint;
  // Op het kaartje alleen wat je moet weten voor je gaat lopen. De rest staat bij Meer info.
  const openZin = b => { const o = PBOpen(b.i.h, undefined, b.i.z), s = PBOpen.straks(b.i.h, undefined, b.i.z); return /^24\/7$/.test(b.i.h || '') ? 'Altijd open' : o === null ? '' : o ? s.tot ? `Nu open tot ${s.tot}` : 'Nu open' : s.om ? `Nu dicht, open om ${s.om}` : 'Nu dicht'; };
  function kort(b) {
    const i = b.i, uit = [], o = openZin(b); if (cijfer(b)) uit.push(['ster', `${cijfer(b)} van 5 (${b.ster.n})`]);
    if (o) uit.push([/^Nu dicht/.test(o) ? 'kruis' : 'klok', o]); if (prijs(i)) uit.push(['euro', prijs(i)]);
    if (i.x === 'm' || i.x === 'v') uit.push(['persoon', i.u && i.x === 'm' ? 'Alleen urinoirs' : WIE[i.x]]); if (i.w === 'yes') uit.push(['check', 'Rolstoel']); if (i.l) uit.push(['check', 'Verschoontafel']);
    return uit;
  }
  const weetLijst = b => { const w = kort(b); return w.length > 0 && el('ul', { className: 'plek-weet' }, w.map(([icoon, t]) => el('li', { className: /^(ster|kruis)$/.test(icoon) ? icoon : '' }, ic(icoon), el('span', { textContent: t })))); };
  function choose(b, keep, quiet) {   // quiet: laat de focus waar hij is
    const t = b.types.includes(filter) ? filter : b.types[0]; if (t !== filter) { filter = store.soort = t; save(); chips(); }
    const listed = keep && order.length; chosen = b; if (!keep || order.length < 2) { order = nearest(from() || b, filter, 12).map(x => x.b); if (!order.includes(b)) order.unshift(b); }
    if (tab !== 'kaart') go('kaart');
    setHash(at(b)); drawLine();
    const isSaved = store.saved.includes(b.id);
    $('card').replaceChildren(el('div', { className: 'kaartje' },
      el('div', { className: 'kop' }, tile(looks(b)[0]), el('div', {}, el('h2', { textContent: naam(b), translate: eigenNaam(b) ? false : null }), el('p', { textContent: onder(b) })),
        round(isSaved ? 'Niet meer bewaren' : 'Bewaren', 'hart', () => { toggleSaved(b); choose(b, true, true); clearTimeout(sayTimer); $('card').querySelector('.rond').focus({ preventScroll: true }); }), round('Sluiten', 'kruis', home)),
      meet(b), weetLijst(b),
      kaartdelen.gaan(k => startGuide(b, null, k)),
      kaartdelen.rij(order.indexOf(b), order.length, stap, () => info(b)), parts(cardParts, b)));
    $('card').querySelector('.rond').classList.toggle('aan', isSaved);
    document.body.classList.add('gekozen-bak');
    draw(); emit('choose', b);
    if (!quiet) land($('card').querySelector('h2'));
    if (from() && (!quiet || listed)) say(`${quiet ? naam(b) + ', ' : ''}${spoken(PB.distance(from(), b))}`);
  }
  // ---------- alles over een plek ----------
  const DAG = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  function info(b) {
    openPage(naam(b), v => {
      b = bins.find(x => x.id === b.id) || b; const i = b.i, wc = b.types.includes('wc'), week = PBOpen.week(i.h), zin = openZin(b), p = from(), vanB = k => b.van?.includes(k) ? ' (van een bezoeker)' : '';
      const rij = (icoon, titel, waarde, vast) => el('li', {}, ic(icoon), el('span', { textContent: titel }), waarde instanceof Node ? waarde : el('b', { className: waarde ? '' : 'weet-niet', textContent: waarde || 'Nog niet bekend', translate: vast ? false : null }));
      const rol = { yes: 'Ja', limited: 'Deels', no: 'Nee' }, toegang = i.a === 'residents' ? 'Alleen voor bewoners' : i.a === 'permit' ? 'Alleen met een pas' : i.a === 'customers' ? 'Voor klanten' : i.v ? 'In een gebouw' : 'Openbaar';
      let host = ''; try { host = /^https?:/.test(i.t) ? new URL(i.t).hostname.replace(/^www\./, '') : ''; } catch { /* kapotte link */ }
      const adres = i.p && el('b', {}, i.q ? el('span', { textContent: 'Bij ' }) : '', el('span', { textContent: i.p, translate: false })), t = i.m && new Date(i.m), n = i.o ? 'Mogelijk verouderd' + (i.j ? ` (uit ${i.j})` : '') : '';
      const let_ = [i.v ? 'Binnen in dit gebouw. Vraag even of het mag.' : '', n, i.s ? 'Werkt niet het hele jaar' : '', i.g ? 'De plek op de kaart is geschat' : ''].filter(Boolean);
      v.append(...[el('p', { className: 'uitleg info-onder' }, el('span', { textContent: onder(b) }), p && el('span', { textContent: PB.formatDistance(PB.distance(p, b)) + ', ' + walk(PB.distance(p, b)) })),
        ...parts(infoParts, b).filter(Boolean),
        let_.length > 0 && el('ul', { className: 'info-let' }, let_.map(x => el('li', {}, ic('info'), el('span', { textContent: x })))),
        wc && el('h3', { textContent: 'Openingstijden' }), wc && el('div', { className: 'info-vak' }, zin && el('p', { className: 'info-nu' + (/^Nu dicht/.test(zin) ? ' dicht' : ''), textContent: zin }), week ? el('ul', { className: 'info-week' }, week.map(d => el('li', { className: d.nu ? 'nu' : '' }, el('span', { textContent: DAG[d.dag] }), el('span', { textContent: d.uren === 'altijd' ? 'hele dag' : d.uren || 'dicht' })))) : zin !== 'Altijd open' && el('p', i.h ? { textContent: tijden(i.h) } : { className: 'weet-niet', textContent: 'Nog niet bekend' }), vanB('h') && el('p', { className: 'weet-niet', textContent: 'Van een bezoeker' })),
        el('h3', { textContent: 'Goed om te weten' }), el('ul', { className: 'info-vak info-rijen' }, [rij('plek', 'Adres', adres), ...(wc ? [rij('euro', 'Prijs', prijs(i) && prijs(i) + vanB('f')), rij('persoon', 'Voor wie', Object.hasOwn(WIE, i.x || '') ? (i.u && i.x === 'm' ? 'Alleen urinoirs' : WIE[i.x]) + vanB('x') : ''), rij('slot', 'Toegang', toegang), rij('rolstoel', 'Rolstoel', Object.hasOwn(rol, i.w || '') ? rol[i.w] : ''), rij('luier', 'Verschoontafel', i.l ? 'Ja' : '')] : []),
          Number.isInteger(i.e) && rij('verdieping', 'Verdieping', String(i.e), true), i.r && rij('druppel', 'Douche', 'Ja'), typeof i.b === 'string' && rij('huis', 'Van', i.b, true), typeof i.d === 'string' && rij('info', 'Extra', i.d, true), host && rij('uit', 'Website', el('a', { href: i.t, target: '_blank', rel: 'noopener noreferrer', textContent: host, translate: false }))]),
        el('ul', { className: 'lijst pijlen xl-los' }, [action('deel', 'Stuur naar iemand', 'Een link naar deze plek', () => share(b)), (() => { const li = action('uit', 'Open in ' + mapsName(), 'Met de route ernaartoe', mapsUrl(b)); li.firstChild.target = '_blank'; li.firstChild.rel = 'noopener'; return li; })(), action('fout', 'Er klopt iets niet', 'Kapot, dicht of weg', () => { go('kaart'); choose(b, true, true); problem(b); })]),
        el('p', { className: 'uitleg onder', textContent: `Bron: ${PB.SOURCES[b.source]?.name || 'een bezoeker van Pinloo'}` }), t && !isNaN(t) && el('p', { className: 'uitleg', textContent: `Iemand keek hier in ${t.toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' })}.` }),
        el('div', { className: 'xl-vast' }, kaartdelen.gaan(k => { go('kaart'); choose(b, true, true); startGuide(b, null, k); }))].filter(Boolean));
    });
  }
  function toggleSaved(b) {
    const i = store.saved.indexOf(b.id);
    if (i < 0) { store.saved.push(b.id); store.where[b.id] = [b.lat, b.lon]; } else { store.saved.splice(i, 1); delete store.where[b.id]; }
    save(); if (i < 0) navigator.storage?.persist?.().catch(() => {}); emit('saved'); toast(i < 0 ? 'Bewaard. Je vindt hem in de lijst.' : 'Niet meer bewaard.');
  }
  // Een plek verder of terug. x-gebaren.js laat het kaartje dan opzij schuiven (PBApp.blader).
  function stap(k) {
    if (order.length < 2) choose(chosen, true, true);
    if (!window.PBApp.blader?.(k)) {
      const n = order[order.indexOf(chosen) + k]; if (!n) return toast('Er is geen andere plek dichtbij.');
      choose(n, true, true); show(from() ? [from(), n] : [n], 17);
    }
    kaartdelen.naBlader($('card'), k);
  }
  async function copy(text, done) {
    try { await navigator.clipboard.writeText(text); toast(done); } catch { toast('Kopiëren lukt niet in deze browser.'); }
  }
  const at = b => `${b.id}@${b.lat.toFixed(4)},${b.lon.toFixed(4)}`;   // met de plek erbij, dan weten we welk vakje we moeten ophalen
  const binUrl = b => location.origin + location.pathname + '#plek=' + at(b);
  async function send(text, url) {
    if (navigator.share) { try { return await navigator.share({ text, url }); } catch (e) { if (e.name === 'AbortError') return; } }
    return copy(`${text} ${url}`, 'Gekopieerd. Plak het in een bericht.');
  }
  const share = b => send(`${naam(b)}:`, binUrl(b));
  const noteUrl = p => `https://www.openstreetmap.org/note/new#map=19/${p.lat.toFixed(5)}/${p.lon.toFixed(5)}`;
  function problem(b) {
    $('card').replaceChildren(el('div', { className: 'kaartje' },
      el('div', { className: 'kop' }, el('div', {}, el('h2', { textContent: 'Wat is er mis?' })), round('Terug', 'terug', () => choose(b, true))),
      window.PBCheck?.meld(b, () => { if (chosen?.id === b.id) choose(chosen, true); }),
      kaartdelen.keuzes(kaartdelen.keuze('kruis', 'Is weg of klopt niet', 'Laat een notitie achter op OpenStreetMap. Iedereen kan die zien.', noteUrl(b)))));
    land($('card').querySelector('h2'));
  }

  // ---------- locatie ----------
  const GEO = { 1: 'Geen toestemming voor je locatie. Zet die aan bij Instellingen op je telefoon.', 2: 'Je locatie is nu niet te vinden. Probeer het buiten nog eens.', 3: 'Je locatie zoeken duurt te lang. Probeer het nog eens.' };
  // Een website die opent in bijvoorbeeld Instagram: iPhone, maar geen echte browser en geen app op het beginscherm.
  const inApp = /iPhone|iPad/.test(navigator.userAgent) && !/Safari\//.test(navigator.userAgent) && !navigator.standalone;
  function locate() {
    if (me && Date.now() - me.at < 60000) return Promise.resolve(me);
    if (!navigator.geolocation) return Promise.reject(new Error('Je browser kan je locatie niet bepalen.'));
    return new Promise((ok, no) => navigator.geolocation.getCurrentPosition(p => { place(p); watch(); ok(me); }, e => no(Object.assign(new Error(e.code === 1 && inApp ? 'Hier werkt je locatie niet. Open deze website in Safari.' : GEO[e.code] || GEO[2]), { code: e.code })), { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 }));
  }
  function watch() { if (watchId == null) watchId = navigator.geolocation.watchPosition(place, e => { if (guiding && (e.code === 1 || Date.now() - me.at > 15000)) toast(GEO[e.code] || GEO[2]); }, { enableHighAccuracy: true, maximumAge: 2000 }); }
  // Bespaart batterij: stopt met meten als je de website niet ziet.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; } } else { if (me) watch(); if (guiding) stayAwake(); }
  });
  let buurt = 0;
  function place(p) {
    me = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
    if (heading == null || heading.gps) heading = p.coords.speed > .7 && p.coords.heading != null && !isNaN(p.coords.heading) ? { deg: p.coords.heading, gps: true } : null;
    if (!store.gps) { store.gps = true; save(); }
    dispatchEvent(new Event('binloo-plek'));
    drawMe(me);
    if (chosen && !guiding) freshen();
    if (guiding) updateGuide();
    PBLijst.need(PBLijst.within(me, 1200));
    if (!buurt) buurt = setTimeout(() => PBLijst.need(PBLijst.within(me, 3000)), 8000);   // de hele buurt klaarzetten, ook voor als je straks geen internet hebt
    emit('place', me);
  }
  // De afstand in het kaartje verandert alleen als er iets anders staat. Tijdens de route ligt de wijzer erover: dan hoeft het niet.
  let met = '';
  function freshen() { drawLine(); const now = meet(chosen), old = $('card').querySelector('.meet'), text = chosen.id + now.textContent; if (old && (text !== met || !old.fresh)) { met = text; now.fresh = true; old.replaceWith(now); } }
  function clearSpot() { spot = null; spotMark?.remove(); spotMark = null; $('q').value = ''; $('clear').hidden = true; hideResults(); }

  // Geen locatie? Dan blijft de uitleg staan, met een andere weg.
  function noPlace(text) {
    $('card').replaceChildren(el('div', { className: 'kaartje', role: 'alert' },
      el('div', { className: 'kop' }, el('div', {}, el('h2', { textContent: 'We weten niet waar je bent' })), round('Sluiten', 'kruis', home)),
      el('p', { className: 'uitlegje', textContent: text }),
      btn('Zoek een straat', 'zoek', () => { home(); $('q').focus(); }, 'hoofd'), el('div', { className: 'los' }, btn('Probeer opnieuw', 'plek', () => { home(); find(); }))));
  }
  let busy = false;
  async function find(f) {
    if (busy) return; busy = true; $('toast').classList.remove('aan');
    if (f && f !== filter) { zetSoort(f); }
    if (tab !== 'kaart') go('kaart');
    const b = $('card').querySelector('.start-wc span:last-child, .hoofd span:last-child'), old = b?.textContent;
    if (b) b.textContent = from() ? 'Even zoeken…' : 'Je locatie zoeken…'; if (!from()) say('Je locatie zoeken');
    try {
      const p = spot || await locate(); await ready;
      if (tab !== 'kaart') return;   // je keek intussen al ergens anders
      if (!inArea(p)) return toast('Pinloo werkt in Nederland, België, Duitsland, het VK en op Madeira. Zoek bovenin een straat of plaats.');
      if (!PBLijst.index) { await PBLijst.start(); await load(); if (!PBLijst.index) return toast(loadState); }
      const got = await PBLijst.near(p, filter === 'wc' ? 'wcvrij' : filter, 12, b => fits(b)); if (tab !== 'kaart') return;
      if (!got && !nearest(p, filter, 1).length) return toast('Laden lukt nu niet. Controleer je internet.');
      order = liever(nearest(p, filter, 12)).map(x => x.b);
      if (!order.length) return toast(aantalF() ? 'Niets gevonden met dit filter.' : 'Niets gevonden.');
      choose(order[0], true); show([p, order[0]]);
    } catch (e) { noPlace(e.message); }
    finally { busy = false; if (b?.isConnected) b.textContent = old; }
  }

  // ---------- wijzer ----------
  let frame = 0, lock = null, compassOn = false, arrived = false, turn = 0, steer = null, told = { at: 0 };
  const SIDES = ['recht voor je', 'schuin rechts voor je', 'rechts van je', 'schuin rechts achter je', 'achter je', 'schuin links achter je', 'links van je', 'schuin links voor je'];
  let starting = false;
  async function stayAwake() { if (store.wakker === 'uit') return; try { const l = await navigator.wakeLock?.request('screen'); if (guiding || starting) lock = l; else await l?.release(); } catch { /* mag niet */ } }
  function letSleep() { lock?.release?.().catch(() => {}); lock = null; }
  // De richting waar je heen kijkt. We tellen de bovenkant en de achterkant van je telefoon bij elkaar op: plat in je hand telt de bovenkant, rechtop de achterkant.
  // Zo springt hij niet om als je je telefoon rechtop houdt. Geeft graden vanaf het nulpunt van de draaisensor, met de klok mee.
  function kijkrichting(e, hoek) {
    const r = Math.PI / 180, a = e.alpha * r, b = (e.beta || 0) * r, g = (e.gamma || 0) * r, h = hoek * r, { sin, cos } = Math;
    const boven = [-sin(a) * cos(b), cos(a) * cos(b)], rechts = [cos(a) * cos(g) - sin(a) * sin(b) * sin(g), sin(a) * cos(g) + cos(a) * sin(b) * sin(g)], achter = [-cos(a) * sin(g) - sin(a) * sin(b) * cos(g), -sin(a) * sin(g) + cos(a) * sin(b) * cos(g)];
    const x = boven[0] * cos(h) + rechts[0] * sin(h) + achter[0], y = boven[1] * cos(h) + rechts[1] * sin(h) + achter[1];
    return Math.hypot(x, y) < .15 ? null : Math.atan2(x, y) / r;   // recht naar beneden of boven: geen richting
  }
  // iPhone: de draaisensor is snel maar weet niet waar het noorden is, het kompas weet dat wel maar loopt achter. noord is het verschil; dat stellen we rustig bij.
  let noord = null, noordVast = false, vorige = 0; const om = d => ((d % 360) + 540) % 360 - 180;
  function onCompass(e) {
    const hoek = screen.orientation?.angle ?? window.orientation ?? 0, ios = e.webkitCompassHeading != null, zeker = ios && e.webkitCompassHeading >= 0 && !(e.webkitCompassAccuracy < 0);
    let deg = null;
    if (ios && e.alpha != null && e.beta != null && e.gamma != null) {
      const plat = Math.abs(e.beta) < 65 && Math.abs(e.gamma) < 45, stil = Math.abs(om(e.alpha - vorige)) < .5; vorige = e.alpha;   // alleen bijstellen als je niet draait, want dan loopt het kompas niet achter
      if (zeker && (plat || noord == null)) { const nu = om(e.webkitCompassHeading + e.alpha); if (noord == null || plat && !noordVast) { noord = nu; noordVast = plat; } else if (stil) noord = om(noord + om(nu - noord) * .01); }
      const k = noord == null ? null : kijkrichting(e, hoek); if (k == null) return; deg = k + noord;
    } else if (ios) deg = zeker ? e.webkitCompassHeading + hoek : null;
    else if (e.absolute && e.alpha != null) deg = kijkrichting(e, hoek);
    if (deg == null || isNaN(deg)) return; const now = (deg % 360 + 360) % 360;
    if (heading && !heading.gps && Math.abs(om(now - heading.deg)) < .7) return;   // trilling
    heading = { deg: now };
    if (guiding && !frame) frame = requestAnimationFrame(() => { frame = 0; if (guiding) updateGuide(); });
  }
  document.addEventListener('visibilitychange', () => { noord = null; noordVast = false; });   // na een pauze kan de draaisensor een ander nulpunt hebben
  // Een iPhone vraagt hier toestemming voor, en dat mag alleen direct na een tik.
  async function compass() {
    if (compassOn || typeof DeviceOrientationEvent === 'undefined') return;
    try {
      if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') { store.kompas = 'nee'; save(); return 'nee'; }
      if (compassOn) return; addEventListener('ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation', onCompass); compassOn = true; if (DeviceOrientationEvent.requestPermission) { store.kompas = 'ja'; save(); }
    } catch { /* geen kompas */ }
  }
  // Android heeft geen vraag nodig. Zei je op je iPhone al ja, dan gaat het kompas bij je eerste tik weer aan.
  if (typeof DeviceOrientationEvent !== 'undefined') { if (!DeviceOrientationEvent.requestPermission) compass(); else if (store.kompas === 'ja') addEventListener('click', () => compass(), { once: true, capture: true }); }
  // bij een plek: { naam, nog: () => staat hij nog open?, host: het kaartje }
  let opKaart = false, volg = true, vanaf = null;   // opKaart: de route op de kaart in plaats van de grote pijl. volg: de kaart loopt met je mee
  function volgMij(nu) {
    if (!guiding || !opKaart || !me || !volg) return; if (!nu && (!vanaf || PB.distance(vanaf, me) < 5)) return; vanaf = me;
    const z = Math.max(17, Math.min(18, map.getZoom())), h = $('guide').offsetHeight; map.setView(map.unproject(map.project([me.lat, me.lon], z).add([0, h / 2]), z), z);
  }
  // Wisselen tussen de pijl en de kaart, ook onderweg.
  function zetVorm(kaart) {
    opKaart = kaart; volg = true; vanaf = me; const g = $('guide'); g.classList.toggle('kaart', kaart); document.body.classList.toggle('gids-kaart', kaart); g.querySelector('.gids-volg').hidden = true;
    const w = g.querySelector('.gids-wissel'); w.replaceChildren(ic(kaart ? 'gaan' : 'kaart'), el('span', { textContent: kaart ? 'Volg de pijl' : 'Volg de kaart' }));
    layers(); map.invalidateSize({ pan: false }); drawLine(); updateGuide(); if (kaart) { drawMe(me); show([me, target], 17); emit('gidskaart', target); }
  }
  map.on('dragstart', () => { if (guiding && opKaart) { volg = false; $('guide').querySelector('.gids-volg').hidden = false; } });
  async function startGuide(b, place = null, kaart = false) {
    if (starting) return; starting = true; const host = place?.host || $('card');
    // iPhone staat kompas en 'scherm blijft aan' alleen toe direct na een tik. Dus allebei voor het wachten.
    const c = compass(); stayAwake(); let asked, wrong;
    if (spot) clearSpot();
    const t = host.querySelector('.hoofd span:last-child'); const label = t?.textContent; if (t && !me) t.textContent = 'Je locatie zoeken…';
    try { asked = await c; await locate(); } catch (e) { wrong = e; }
    starting = false; if (t) t.textContent = label;
    if (wrong || !(place ? place.nog() : chosen === b) || tab !== 'kaart') { letSleep(); return wrong && toast(wrong.message); }
    guiding = true; target = b; plek = place; arrived = false; told = { at: 0 }; $('toast').classList.remove('aan');
    const arrow = PARSER.parseFromString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 1.500 20.500 21a.7.7 0 0 1-1 .9L12 18l-7.500 3.900a.7.7 0 0 1-1-.9z"/></svg>', 'image/svg+xml').documentElement;
    $('guide').className = heading ? '' : 'zonder'; $('guide').setAttribute('aria-label', plek ? 'Route naar de plek' : 'Route naar het toilet');
    $('guide').replaceChildren(
      el('div', { className: 'boven' }, el('h2', { textContent: plek ? plek.naam : naam(b) }), round('Stop de route', 'kruis', stopGuide)),
      el('div', { className: 'pijl', role: 'img' }, document.importNode(arrow, true)),
      el('div', {}, el('div', { className: 'ver' }), el('p', { className: 'zeg' })),
      el('div', { className: 'knoppen' }, btn('Ik ben er', 'check', stopGuide, 'hoofd'), el('div', { className: 'rij' }, link(mapsName(), 'uit', mapsUrl(b)), btn('Volg de kaart', 'kaart', () => zetVorm(!opKaart), 'gids-wissel'))),
      Object.assign(btn('Volg mij weer', 'plek', () => { volg = true; $('guide').querySelector('.gids-volg').hidden = true; volgMij(true); }, 'gids-volg'), { hidden: true }));
    $('guide').hidden = false; $('tabs').hidden = true; emit('guide', b); layers(); updateGuide(); zetVorm(kaart); land($('guide').querySelector('h2'));
    if (asked === 'nee') toast('Je kompas staat uit. De pijl draait dan niet met je mee.');
  }
  const kaartZin = via => via?.say?.startsWith('Je bent van de route') ? 'Je bent van de route af. Loop naar de speld.' : via?.say && !via.say.startsWith('Volg de pijl') ? via.say : 'Volg de lijn op de kaart.';
  function updateGuide() {
    const g = $('guide'), b = target; if (!b || !me) return;
    const d = PB.distance(me, b), here = d < (arrived ? 25 : Math.min(15, Math.max(8, me.acc)));   // eenmaal aangekomen telt een beetje gps-ruis niet
    let via = null; if (!here && steer) try { via = steer(me, b); } catch (e) { console.error(e); }   // uitbreiding mag een ander richtpunt geven
    const dir = PB.bearing(me, via?.to || b);
    const rel = heading && (((dir - heading.deg) % 360) + 360) % 360, way = heading ? SIDES[Math.round(rel / 45) % 8] : 'naar het ' + PB.wind(dir);
    if (here && !arrived) { navigator.vibrate?.(200); say('Je bent er. Kijk om je heen.'); }
    // Voor de voorleesfunctie: hooguit elke 8 seconden, en alleen als er echt iets verandert.
    else if (!here && Date.now() - told.at > 8000 && (Math.abs(told.d - d) >= 10 || told.way !== way)) { told = { at: Date.now(), d, way }; say(`${spoken(d)}, ${way}`); }
    g.querySelector('.pijl').setAttribute('aria-label', here ? 'Je bent er' : 'De plek is ' + way);
    arrived = here; g.classList.toggle('er', here); g.classList.toggle('zonder', !heading && !here);
    const goal = (heading ? dir - heading.deg : dir); turn += ((goal - turn) % 360 + 540) % 360 - 180;   // draait altijd de korte kant op
    g.querySelector('.pijl svg').style.transform = `rotate(${turn}deg)`;
    g.querySelector('.ver').textContent = here ? 'Je bent er' : PB.formatDistance(via?.left ?? d);
    const words = here ? 'Kijk om je heen.' : opKaart ? kaartZin(via) : !heading ? 'Loop een stukje. Dan wijst de pijl de goede kant op.' : via?.say || 'Volg de pijl. Let op het verkeer.', z = g.querySelector('.zeg');
    if (z.said !== words) { z.said = words; z.textContent = words; }   // niet vergelijken met de tekst: die kan vertaald zijn
    if (opKaart) { drawLine(); volgMij(); }
  }
  function stopGuide() { const host = plek?.host || $('card'); guiding = false; target = plek = null; if (opKaart) { opKaart = false; document.body.classList.remove('gids-kaart'); $('guide').classList.remove('kaart'); map.invalidateSize({ pan: false }); drawLine(); } if (chosen && me) freshen(); drawCone(); emit('guide', null); $('guide').hidden = true; $('tabs').hidden = false; layers(); host.querySelector('.hoofd')?.focus({ preventScroll: true }); letSleep(); }
  // ---------- zoeken op adres ----------
  const WORDS = { wc: /^(toilet|wc|w\.c\.|plee|urinoir)(ten|s|’s|'s|en)?$/i, water: /^(water|drinkwater|watertap|waterpunt)(pen|punten|en)?$/i };
  let searchTimer, searchNo = 0;
  const hideResults = () => { searchNo++; clearTimeout(searchTimer); $('results').hidden = true; $('kiesrij').hidden = false; };
  async function search(go1st) {
    const q = $('q').value.trim(), no = ++searchNo; clearTimeout(searchTimer);
    if (q.length < 3) { hideResults(); if (go1st && q) toast('Typ minstens 3 letters.'); return; }
    const kind = Object.keys(WORDS).find(k => WORDS[k].test(q));
    if (kind && go1st) { clearSpot(); $('q').blur(); return find(kind); }
    if ($('results').hidden) { $('results').replaceChildren(el('li', { className: 'leeg', textContent: 'Even zoeken…' })); $('results').hidden = false; $('kiesrij').hidden = true; }
    const c = me && inArea(me) ? me : far() ? null : { lat: map.getCenter().lat, lon: map.getCenter().lng };   // dichtbij eerst
    const { rows, fout } = await PBZoek.typ(q, c), error = fout ? 'Zoeken lukt nu niet. Controleer je internet.' : '';
    if (no !== searchNo) return;
    if (go1st && rows.length) return pick(rows[0]);
    if (go1st && !error) return buitenland(q, c);
    const first = kind ? [el('li', {}, el('button', { type: 'button', onclick: () => { clearSpot(); $('q').blur(); find(kind); } }, tile(kind), el('b', { textContent: `Dichtstbijzijnde ${NEAR[kind]}` })))] : [];
    toonGevonden(first, rows, kind && !rows.length ? '' : error || 'Niets gevonden.', !kind && !error && el('li', {}, el('button', { type: 'button', onclick: () => buitenland(q, c) }, ic('zoek'), el('span', { textContent: 'Zoek deze straat in België, Duitsland, het VK of op Madeira' }))));
  }
  function toonGevonden(first, rows, leeg, laatst) {
    $('results').replaceChildren(...first, ...(rows.length ? rows.map(p => el('li', {}, el('button', { type: 'button', onclick: () => pick(p) }, ic('lijst'), el('span', { textContent: p.name })))) : leeg ? [el('li', { className: 'leeg', textContent: leeg })] : []), ...(laatst ? [laatst] : []));
    $('results').hidden = false; $('kiesrij').hidden = true; say(rows.length || first.length ? `${rows.length + first.length} gevonden, zie de lijst` : leeg);
  }
  async function buitenland(q, c) {
    const no = ++searchNo; clearTimeout(searchTimer); toonGevonden([], [], 'Even zoeken…'); let rows = [], leeg = 'Niets gevonden in België, Duitsland, het VK of op Madeira.';
    try { rows = await PBZoek.straat(q, c); } catch { leeg = 'Zoeken lukt nu niet. Controleer je internet.'; }
    if (no === searchNo) toonGevonden([], rows, leeg);
  }
  function pick(p) {
    spot = { ...p, name: p.name.split(',')[0] }; $('q').value = p.name; $('q').blur(); $('clear').hidden = false; hideResults();
    spotMark?.remove(); spotMark = L.marker([p.lat, p.lon], { icon: L.divIcon({ className: 'spot', iconSize: [24, 24] }), interactive: false, keyboard: false, zIndexOffset: 400 }).addTo(map);
    find();
  }
  $('search').onsubmit = e => { e.preventDefault(); search(true); };
  $('q').onfocus = () => $('toast').classList.remove('aan');
  $('q').oninput = () => { $('clear').hidden = !$('q').value; clearTimeout(searchTimer); searchTimer = setTimeout(search, 350); };
  $('clear').onclick = () => { clearSpot(); home(); $('q').focus(); };

  // ---------- schermen ----------
  function zetSoort(t) { filter = store.soort = t; save(); nearDone = {}; chips(); }
  const zetF = (k, v) => { if (v) F[k] = v; else delete F[k]; save(); nearDone = {}; chips(); };
  // Boven de kaart en bij Toiletten: het filter, en de drie die je het vaakst wilt.
  function chipRij(na) {
    const n = aantalF(), chip = (t, icoon, aan, doe, meer) => el('button', { type: 'button', className: 'chip', 'aria-pressed': String(aan), onclick: doe, ...meer }, ic(icoon), t);
    return [chip(filter === 'wc' ? 'Filter' : 'Drinkwater', filter === 'wc' ? 'filter' : 'druppel', n > 0 || filter !== 'wc', filterPage, { 'aria-label': n ? `Filter, ${n} aan` : 'Filter' }), ...(filter === 'wc' ? ['nu', 'gratis', 'schoon'].map(k => chip(FILTERS[k][0], FILTERS[k][1], !!F[k], () => { zetF(k, !F[k]); na(); })) : [chip('Toiletten', 'wc', false, () => { zetSoort('wc'); na(); })])];
  }
  function chips() { stay($('chips'), () => $('chips').replaceChildren(...chipRij(home))); }
  function filterPage() {
    openPage('Wat zoek je?', v => {
      const weer = () => { const y = v.scrollTop; render(); v.scrollTop = y; }, wc = filter === 'wc';
      v.append(el('div', { className: 'plek-keuze', role: 'group', 'aria-label': 'Wat zoek je?' }, Object.keys(TYPES).map(t => el('button', { type: 'button', 'aria-pressed': String(filter === t), onclick: () => { zetSoort(t); weer(); } }, tile(t), el('span', { textContent: TYPES[t].plural })))));
      if (wc) v.append(el('h3', { textContent: 'Voor wie?' }), el('div', { className: 'keuze', role: 'group', 'aria-label': 'Voor wie?' }, Object.entries(VOOR).map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String((F.voor || '') === k), textContent: t, onclick: () => { zetF('voor', k); weer(); } }))),
        el('h3', { textContent: 'Het toilet is…' }), el('div', { className: 'in-groep' }, [['nu', 'Nu open'], ['gratis', 'Gratis'], ['schoon', 'Schoon', 'Minstens 3,5 van de 5 sterren'], ['rolstoel', 'Geschikt voor een rolstoel'], ['luier', 'Met verschoontafel']].map(([k, t, u]) => schakelrij(t, u, !!F[k], x => zetF(k, x)))),
        el('h3', { textContent: 'Ook laten zien' }), el('div', { className: 'in-groep' }, schakelrij('Toiletten voor klanten', 'Zoals in winkels en tankstations', klanten(), x => { if (x) delete F.klanten; else F.klanten = false; save(); nearDone = {}; chips(); weer(); })),
        el('p', { className: 'uitleg onder', textContent: 'We weten niet alles van elk toilet. Zet je een filter aan, dan zie je alleen toiletten waarvan we het zeker weten.' }));
      v.append(el('div', { className: 'xl-vast' }, btn('Laat zien', 'check', () => { go('kaart'); home(); }, 'hoofd')));
    });
  }
  const kant = p => from() && PB.wind(PB.bearing(from(), p));
  const binSub = (b, d) => [d == null ? 'Bekijk op de kaart' : walk(d).replace(' lopen', ''), d != null && kant(b), b.meld ? 'kapot of dicht gemeld' : openNu(b).toLowerCase(), prijs(b.i).toLowerCase(), b.i.x && b.i.x !== 'b' && { m: 'heren', v: 'dames' }[b.i.x], b.restricted && 'voor klanten'].filter(Boolean).join(', ');
  const binItem = (b, d) => Object.assign(el('li', {}, el('button', { type: 'button', className: 'item', onclick: () => { choose(b); show(from() ? [from(), b] : [b], 17); } }, tile(b.types.includes('wc') ? b.restricted ? 'wc-klant' : 'wc' : 'water'), el('span', { className: 't' }, el('b', { textContent: naam(b), translate: eigenNaam(b) ? false : null }), el('small', { textContent: binSub(b, d) })), el('span', { className: 'm' }, d != null && el('span', { className: 'mt', textContent: PB.formatDistance(d) }), cijfer(b) && el('small', { className: 'mster' }, ic('ster'), cijfer(b))))), { bak: b });
  // Grijze regels zolang de lijst nog komt. Zo springt er straks niets.
  const skelet = (n = 5) => el('div', { className: 'lijst xl-skelet' }, el('span', { className: 'weg', textContent: 'Even zoeken…' }), Array.from({ length: n }, () => el('div', { className: 'item', 'aria-hidden': 'true' }, el('i'), el('span', { className: 't' }, el('b'), el('small')))));

  function shareApp(v) {
    v.append(el('div', { className: 'qr' }, el('img', { src: 'icons/qr.svg', alt: 'QR-code naar Pinloo', width: 240, height: 240 }), el('p', { textContent: 'Laat iemand deze code scannen met de camera. Dan opent Pinloo meteen.' })),
      btn('Stuur de link', 'deel', () => send('Vind een toilet in de buurt en vind je fiets en je vrienden terug:', location.origin + location.pathname), 'hoofd'));
  }
  let nearDone = {}, nearBusy = '', nearLive = null, savedDone = false, savedBusy = false;
  const opnieuw = () => { if (tab !== 'toiletten' || page) return; const y = $('view').scrollTop; render(); $('view').scrollTop = y; };
  function viewNear(v) {
    const p = from(), there = p && inArea(p), wc = filter === 'wc';
    nearLive = { at: p && { lat: p.lat, lon: p.lon } };
    v.append(el('div', { className: 'terug' }, round('Terug naar de kaart', 'terug', () => go('kaart')), el('h2', { textContent: TYPES[filter].plural })), el('p', { className: 'uitleg', textContent: spot ? `Bij ${spot.name}` : 'Het dichtst bij jou' }), el('div', { className: 'chipsrij' }, chipRij(render)));
    if (spot) v.append(btn('Zoek bij mijn locatie', 'plek', () => { clearSpot(); home(); render(); }));
    const vak = (text, ...knop) => el('div', { className: 'leegvak' }, el('p', { textContent: text }), ...knop);
    const mislukt = doe => vak('Laden lukt nu niet. Controleer je internet.', btn('Probeer opnieuw', 'volgende', doe, 'hoofd'));
    const ask = () => !PBLijst.index && loadState ? (loadState === 'Toiletten laden…' ? skelet() : mislukt(() => { loadState = 'Toiletten laden…'; render(); PBLijst.start(); load().then(() => { draw(); opnieuw(); }); }))
      : p ? vak('Pinloo werkt in Nederland, België, Duitsland, het VK en op Madeira. Zoek op de kaart een straat of plaats.') : vak('Zet je locatie aan om te zien wat dichtbij is.', btn('Gebruik mijn locatie', 'plek', () => locate().then(() => { render(); land($('view').querySelector('h2')); }, e => toast(e.message)), 'hoofd'));
    // Eerst ophalen wat hier dichtbij ligt, dan pas de lijst. Loop je een stukje, dan blijft de oude lijst staan tot de nieuwe er is.
    const kind = telSoort(), key = there && `${p.lat.toFixed(3)} ${p.lon.toFixed(3)} ${listName()}`, klaar = nearDone.key === key && (nearDone.ok || Date.now() - nearDone.at < 10000), wait = there && !loadState && !klaar;
    if (wait && nearBusy !== key) {
      const hier = { lat: p.lat, lon: p.lon }; nearBusy = key;
      PBLijst.near(hier, kind, 15, b => fits(b)).catch(() => false).then(ok => { if (nearBusy === key) nearBusy = ''; nearDone = { key, ok, kind, p: hier, at: Date.now() }; opnieuw(); });
    }
    const nogGoed = nearDone.ok && nearDone.kind === kind && p && PB.distance(nearDone.p, p) < 1500, zoekt = wait && !nogGoed, weer = () => { nearDone = {}; render(); };
    if (!savedDone && store.saved.length && !loadState) { savedDone = savedBusy = true; loadSaved().catch(() => {}).then(() => { savedBusy = false; opnieuw(); }); }
    const saved = store.saved.map(id => bins.find(b => b.id === id)).filter(Boolean);
    if (saved.length || store.saved.length && (savedBusy || loadState)) v.append(el('h3', { textContent: 'Bewaard' }), saved.length ? nearLive.saved = el('ul', { className: 'lijst' }, saved.map(b => binItem(b, p ? PB.distance(p, b) : null))) : skelet(Math.min(3, store.saved.length)), el('h3', { textContent: 'In de buurt' }));
    if (!there || loadState) return v.append(ask());
    const l = zoekt ? [] : nearest(p, filter, 15, true);
    v.append(l.length ? nearLive.list = el('ul', { className: 'lijst' }, l.map(x => binItem(x.b, x.d))) : zoekt ? skelet() : nearDone.ok ? vak(aantalF() ? 'Niets gevonden met dit filter.' : 'Niets gevonden.', aantalF() && btn('Filter weghalen', 'kruis', () => { for (const k in F) delete F[k]; save(); weer(); chips(); }, 'hoofd')) : mislukt(weer));
    if (wc) v.append(el('ul', { className: 'lijst pijlen xl-los' }, action('plus', 'Mis je een toilet?', 'Zet het zelf op de kaart', () => window.PBApp.addBin?.())));
  }
  // Loop je met de lijst open, dan lopen de afstanden mee. Alleen de tekst verandert, dus scrollen en tikken gaat gewoon door.
  (hooks.place ||= []).push(() => {
    if (tab !== 'toiletten' || page || spot || guiding || !nearLive) return;
    if (!nearLive.at) return opnieuw();
    const ver = PB.distance(nearLive.at, me); if (ver < 5) return;
    if (!nearLive.list || ver > 250) return opnieuw();
    nearLive.at = { lat: me.lat, lon: me.lon };
    const vers = (ul, l) => {
      if (!ul) return; const oud = [...ul.children];
      if (oud.length !== l.length || l.some((x, i) => oud[i].bak !== x.b)) return stay(ul, () => ul.replaceChildren(...l.map(x => binItem(x.b, x.d))));
      l.forEach((x, i) => { oud[i].querySelector('small').textContent = binSub(x.b, x.d); oud[i].querySelector('.mt').textContent = PB.formatDistance(x.d); });
    };
    vers(nearLive.list, nearest(me, filter, 15, true)); vers(nearLive.saved, nearLive.saved ? [...nearLive.saved.children].map(li => ({ b: li.bak, d: PB.distance(me, li.bak) })) : []);
  });
  addEventListener('online', () => { if (nearDone.ok === false) { nearDone = {}; opnieuw(); } });

  // Een rij bij Instellingen: links de naam, rechts de keuze. Je telefoon laat zelf zijn eigen keuzemenu zien.
  function keuzerij(label, value, options, pick, sub) {
    const name = v => (options.find(o => o[0] === v) || options[0])[1], now = el('span', { className: 'in-nu', 'aria-hidden': 'true', textContent: name(value) });
    const s = el('select', { 'aria-label': label, onchange: () => { if (pick(s.value) === false) s.value = value; else value = s.value; now.textContent = name(value); } }, options.map(([v, t]) => el('option', { value: v, textContent: t })));
    s.value = options.some(o => o[0] === value) ? value : options[0][0];
    return el('label', { className: 'in-rij in-keuze' }, el('span', { className: 'in-t' }, el('b', { textContent: label }), sub && el('small', { textContent: sub })), now, ic('kies'), s);
  }
  // Aan of uit. set(aan) mag false teruggeven (dan blijft hij staan) of een belofte die zegt of het lukte.
  function schakelrij(label, sub, on, set) {
    const show = v => { on = v; k.setAttribute('aria-checked', String(v)); };
    const k = el('button', { type: 'button', className: 'in-rij in-wissel', role: 'switch', 'aria-checked': String(on), onclick: () => { const v = !on, r = set(v); if (r?.then) r.then(ok => ok && show(v)); else if (r !== false) show(v); } },
      el('span', { className: 'in-t' }, el('b', { textContent: label }), sub && el('small', { textContent: sub })), el('i', { 'aria-hidden': 'true' }));
    return k;
  }
  const setting = (label, key, options, after, sub) => keuzerij(label, store[key] || options[0][0], options, v => { store[key] = v; save(); after?.(); }, sub);
  const wissel = (label, sub, key, after, off = 'uit', on = 'aan') => schakelrij(label, sub, store[key] !== off, v => { store[key] = v ? on : off; save(); after?.(); });
  const action = (icon, title, sub, x) => el('li', {}, el(typeof x === 'string' ? 'a' : 'button', typeof x === 'string' ? { className: 'item', href: x } : { className: 'item', type: 'button', onclick: x }, el('span', { className: 'bol' }, ic(icon)), el('span', { className: 't' }, el('b', { textContent: title }), el('small', { textContent: sub }))));
  const moreRange = (v, a, b) => parts(moreParts.filter(p => p.order >= a && p.order < b), v).flat().filter(Boolean);
  const groep = (title, ...x) => [title && el('h3', { className: 'groepkop', textContent: title }), el('div', { className: 'in-groep' }, x)];
  const moreRows = (v, a, b) => moreRange(v, a, b).flatMap(n => n.matches?.('ul.lijst') ? [...n.children] : []);   // alleen de regels, zonder hun kopje
  function viewSettings(v) {
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    v.append(...[
      ...moreRange(v, 1, 3),
      ...groep('Kaart',
        setting('Startplek', 'opent', [['mij', 'Waar ik ben'], ['laatst', 'Waar ik was']]),
        setting('Straatnamen', 'namen', [['gewoon', 'Normaal'], ['groot', 'Groot']], () => map.namen(store.namen)),
        wissel('Toiletten samenvoegen', 'Dicht bij elkaar wordt één rondje', 'groepjes', groepjes),
        wissel('Kapot of dicht overslaan', 'Als er in de buurt een betere is', 'liever')),
      ...groep('Onderweg',
        setting('Route-app', 'maps', ios ? [['apple', 'Apple Kaarten'], ['google', 'Google Maps']] : [['google', 'Google Maps'], ['apple', 'Apple Kaarten']]),
        setting('Loopsnelheid', 'tempo', [['rustig', 'Rustig'], ['gewoon', 'Normaal'], ['snel', 'Snel']], () => emit('tempo')),
        wissel('Scherm blijft aan', 'Zolang je een route loopt', 'wakker'),
        ...moreRange(v, 80, 82), ...moreRange(v, 83, 87)),
      ...groep('Weergave',
        setting('Thema', 'theme', [['auto', 'Automatisch'], ['light', 'Licht'], ['dark', 'Donker']], theme),
        ...moreRange(v, 87, 90),
        wissel('Minder beweging', 'Schermen schuiven dan niet', 'beweging', rustiger, 'gewoon', 'minder'),
        ...moreRange(v, 90, 95)),
      el('h3', { className: 'groepkop', textContent: 'Gegevens en app' }), el('ul', { className: 'lijst pijlen' }, moreRows(v, 95, Infinity)),
      el('ul', { className: 'lijst in-terug' }, el('li', {}, el('button', { type: 'button', className: 'item', onclick: () => openPage('Instellingen terugzetten', viewReset) }, el('b', { textContent: 'Instellingen terugzetten' }))))].filter(Boolean));
  }
  function viewReset(v) {
    v.append(el('div', { className: 'in-vak' }, el('p', { textContent: 'Alle instellingen worden weer zoals bij een nieuwe app.' }), el('p', { textContent: 'Je account, je plekken, bewaarde toiletten en taal blijven zoals ze zijn.' }),
      btn('Zet terug', null, () => {
        for (const k of ['theme', 'maps', 'opent', 'namen', 'wakker', 'tempo', 'soort', 'liever', 'groepjes', 'beweging']) store[k] = NIEUW[k];
        for (const k in F) delete F[k]; save(); filter = store.soort; nearDone = {}; draw(); emit('tempo'); emit('reset'); rustiger(); map.namen(store.namen); groepjes(); chips(); theme(); closePage(); toast('Je instellingen zijn teruggezet.');
      }, 'in-rood'), btn('Annuleer', null, closePage)));
  }
  const rustiger = () => document.documentElement.toggleAttribute('data-rustig', store.beweging === 'minder');
  const groepjes = () => { map.groepjes?.(store.groepjes); draw(); };
  // Rijen van uitbreidingen komen in onze eigen groepen: 5 bij Doe mee, 65 en 70 bij Over Pinloo. De rest staat ertussen zoals hij is.
  function viewMore(v) {
    const list = (title, ...r) => [title && el('h3', { className: 'groepkop', textContent: title }), el('ul', { className: 'lijst pijlen' }, r)];
    v.append(...[el('h2', { textContent: 'Meer' }),
      ...moreRange(v, 1, 3), ...moreRange(v, 15, 16),
      ...list('', action('regels', 'Lijst met toiletten', 'Het dichtst bij jou bovenaan', () => go('toiletten')), action('tandwiel', 'Instellingen', 'Kaart, route, letters en taal', () => openPage('Instellingen', viewSettings))),
      ...moreRange(v, 3, 4),
      ...list('Doe mee',
        action('plus', 'Toilet toevoegen', 'Zet het zelf op de kaart', () => window.PBApp.addBin()),
        ...moreRows(v, 5, 6),
        action('deel', 'Deel deze app', 'Via een link of QR-code', () => openPage('Deel Pinloo', shareApp))),
      ...moreRange(v, 4, 5), ...moreRange(v, 6, 15), ...moreRange(v, 16, 65), ...moreRange(v, 66, 70), ...moreRange(v, 71, 80),
      ...list('Over Pinloo', ...moreRows(v, 65, 66), ...moreRows(v, 70, 71),
        action('slot', 'Privacy en contact', 'Wat er met je locatie gebeurt', 'privacy.html')),
      el('p', { className: 'uitleg meer-voet', textContent: `${count(PBLijst.total('wc'))} toiletten en ${count(PBLijst.total('water'))} watertappen in Nederland, België, Duitsland, het VK en op Madeira${dataDate ? ', bijgewerkt op ' + dataDate : ''}. Er kunnen er ontbreken of weg zijn.` })].filter(Boolean));
  }
  const TABS = [['kaart', 'Kaart', 'kaart'], ['toiletten', 'Toiletten', 'wc', viewNear, true], ['meer', 'Meer', 'meer', viewMore]];   // uitbreidingen zetten er met addTab een bij. true: geen eigen knop onderin, hoort bij de kaart
  function render() { stay($('view'), paint); layers(); }
  function paint() { const t = TABS.find(x => x[0] === tab), v = $('view'); v.hidden = !t[3]; v.replaceChildren(); if (page) { v.hidden = false; v.append(el('div', { className: 'terug' }, round('Terug', 'terug', closePage), el('h2', { textContent: page.title }))); page.make(v); } else if (t[3]) t[3](v); }
  function openPage(title, make) { const a = mine($('view')); page = page?.title === title ? { ...page, make } : { title, make, y: $('view').scrollTop, back: a ? nameOf(a) : '', prev: page }; render(); $('view').scrollTop = 0; land($('view').querySelector('h2')); }
  function closePage() { const back = page?.back, y = page?.y || 0; page = page?.prev || null; render(); $('view').scrollTop = y; if (!refocus($('view'), back)) land($('view').querySelector('h2')); }
  function tabs() { stay($('tabs'), () => $('tabs').replaceChildren(...TABS.filter(t => !t[4]).map(([id, name, icon]) => el('button', { type: 'button', 'aria-current': tab === id || id === 'kaart' && TABS.find(t => t[0] === tab)?.[4] ? 'page' : null, onclick: () => go(id) }, ic(icon), name)))); }
  // Elke tab onthoudt hoe ver je was. Tik je nog eens op de tab waar je al bent, dan ga je naar boven.
  const rol = {};
  function go(id) {
    const same = tab === id && !page, y = $('view').scrollTop; let eerste = page; while (eerste?.prev) eerste = eerste.prev;
    if (tab !== 'kaart') rol[tab] = eerste ? eerste.y : y;
    page = null; if (!same) $('toast').classList.remove('aan'); if (id !== 'kaart' && tab === 'kaart') { hideResults(); $('q').blur(); }
    tab = id; if (!same) tabs(); render(); $('view').scrollTop = rol[id] || 0;
    if (id === 'kaart') map.invalidateSize({ pan: false }); else if (!same) land($('view').querySelector('h2')); else if (y) $('view').scrollTo({ top: 0, behavior: PBKaart.rustig() ? 'auto' : 'smooth' });
  }
  function theme() { emit('theme');
    const r = document.documentElement; if (store.theme === 'auto') delete r.dataset.theme; else r.dataset.theme = store.theme;
    document.querySelector('meta[name=theme-color]').content = css('--grond'); if (bins.length) { drawLine(); draw(); }
  }

  // ---------- gegevens ----------
  let sources = null;
  const count = n => n.toLocaleString('nl-NL');
  async function load() {
    if (!await PBLijst.ready) { loadState = 'Toiletten laden lukt nu niet'; say(loadState); return; }
    const d = PBLijst.index, t = new Date(d.date); loadState = ''; sources = Array.isArray(d.sources) ? d.sources : null;
    if (!isNaN(t)) dataDate = t.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' });
  }
  async function loadSaved() {
    await PBLijst.need([...new Set(store.saved.map(id => store.where[id]).filter(w => Array.isArray(w) && w.every(Number.isFinite)).map(([lat, lon]) => PBLijst.cellOf({ lat, lon })))]);
  }
  function setHash(id) { history.replaceState(null, '', id ? '#plek=' + id : location.pathname + location.search); }
  async function fromHash() {
    let h = ''; try { h = decodeURIComponent(location.hash); } catch { /* kapotte link */ }
    const m = /^#plek=(?:[a-z]+\/(?=\w+\/))?(\w+\/\d+)(?:@(-?\d+\.\d+),(-?\d+\.\d+))?$/.exec(h); if (!m) return false;
    if (m[2]) { const p = { lat: +m[2], lon: +m[3] }; await PBLijst.need(PBLijst.within(p, 200)); if (/^mens/.test(m[1])) await window.PBMens?.load(PBLijst.within(p, 200)); }
    const b = bins.find(x => x.id === m[1]); if (b && chosen !== b) { choose(b, false, true); show([b], 17); } if (!b) toast('Deze plek staat niet meer in de lijst.'); return !!b;
  }

  // ---------- start ----------
  document.querySelectorAll('[data-i]').forEach(e => e.replaceWith(ic(e.dataset.i)));
  $('locate').onclick = () => { if (store.kompas !== 'nee') compass(); clearSpot(); const b = $('locate'); b.classList.add('bezig'); locate().finally(() => b.classList.remove('bezig')).then(p => { if (chosen) { drawLine(); choose(chosen, true, true); } if (inArea(p)) map.setView([p.lat, p.lon], 17); else toast('Hier hebben we nog geen toiletten'); }, e => toast(e.message)); };
  map.on('moveend', () => { draw(); loadView(); const c = map.getCenter(); store.view = [+c.lat.toFixed(4), +c.lng.toFixed(4), +map.getZoom().toFixed(1)]; clearTimeout(viewTimer); viewTimer = setTimeout(save, 600); }); map.on('click', () => { const lijst = !$('results').hidden || document.activeElement === $('q'); hideResults(); $('q').blur(); if (!lijst) tikNaast(); });
  // Tik naast de plek: het kaartje gaat dicht. Even wachten, want dubbel tikken is inzoomen.
  let naastTimer; const naastWeg = () => clearTimeout(naastTimer); for (const n of ['dblclick', 'zoomstart', 'dragstart']) map.on(n, naastWeg);
  function tikNaast() { naastWeg(); const b = chosen; naastTimer = setTimeout(() => { if (tab === 'kaart' && !guiding && !page) { if (b && b === chosen && $('card').querySelector('.meet')) home(); emit('naast'); } }, 240); }
  new ResizeObserver(() => { if (map.getSize().y !== $('map').clientHeight || map.getSize().x !== $('map').clientWidth) map.invalidateSize({ pan: false }); }).observe($('map'));
  addEventListener('hashchange', fromHash);
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', theme);
  // iPhone maakt de pagina niet kleiner als het toetsenbord opengaat. Dit geeft de vrije hoogte door aan style.css.
  const vv = window.visualViewport, typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName);
  function keyboard() {
    const k = innerHeight - vv.height * vv.scale, s = document.documentElement.style;
    if (typing() && k > 100) { s.setProperty('--toets', Math.round(k) + 'px'); s.setProperty('--zicht', Math.round(vv.height * vv.scale) + 'px'); } else { s.removeProperty('--toets'); s.removeProperty('--zicht'); }
  }
  vv?.addEventListener('resize', keyboard);
  addEventListener('focusout', () => setTimeout(() => { if (!typing()) { scrollTo(0, 0); if (vv) keyboard(); } }, 80));
  let viewTimer;
  let late = false; map.on('moveend', () => { late = false; });
  // Komen er plekken binnen terwijl je schuift, dan wacht het tekenen tot je stilstaat (of hooguit een halve seconde).
  PBLijst.on(() => { bins = PBLijst.bins; if (!map.bezig()) draw(); else if (!late) { late = true; setTimeout(() => { if (late) { late = false; draw(); } }, 500); } if (chosen && !bins.includes(chosen)) { const b = bins.find(x => x.id === chosen.id); if (b) chosen = b; } });
  const startHash = location.hash;
  chips(); tabs(); home(); theme();
  const ready = load().then(() => { chips(); loadView(); draw(); if (startHash) { history.replaceState(null, '', startHash); return fromHash().then(() => { if (tab !== 'kaart') render(); }); } if (tab !== 'kaart') render(); });
  // Alleen als je je locatie al eens gebruikte, laten we meteen zien waar je bent. Een iPhone onthoudt je toestemming niet altijd en vraagt het dan nog eens.
  let geschoven = false; for (const n of ['pointerdown', 'wheel']) $('map').addEventListener(n, () => { geschoven = true; }, { once: true, capture: true, passive: true });   // schoof je zelf al, dan blijft de kaart waar jij kijkt
  const opJouPlek = () => locate().then(p => { if (store.opent !== 'laatst' && !chosen && !spot && !geschoven && !/^#(plek|samen|groep)=/.test(startHash) && inArea(p)) map.setView([p.lat, p.lon], 17); }, e => { if (e.code === 1) { store.gps = false; save(); } });
  if (navigator.permissions?.query) navigator.permissions.query({ name: 'geolocation' }).then(s => { if (s.state === 'granted') opJouPlek(); }, () => {});   // nooit uit onszelf vragen: een iPhone vraagt anders bij elke start opnieuw toestemming
  window.PBApp = {
    far, count, at, past, prijs, openNu, cijfer, naam, zetSoort, filterPage,
    startGuide, kaartdelen, openSettings: () => { go('meer'); openPage('Instellingen', viewSettings); },
    el, ic, tile, btn, link, round, toast, action, skelet, emit, css, openPage, closePage, render, go, home, choose, show, find, locate, nearest, liever, typeName, walk, mapsUrl, binUrl, noteUrl, send, copy, inArea, ready, map, mapLayer, hideLine,
    get sources() { return sources; }, get bins() { return bins; }, get me() { return me; }, get from() { return from(); }, get chosen() { return chosen; }, get order() { return [...order]; }, get target() { return target; }, get filter() { return filter; }, get tab() { return tab; }, get guiding() { return guiding; }, get gidsKaart() { return guiding && opKaart; }, get heading() { return heading; },
    tikGuide() { if (guiding) updateGuide(); }, steer(f) { steer = f; if (guiding) updateGuide(); },   // f(me, bak) => null | { to: {lat, lon}, left: meters, say: tekst }
    on(name, f) { (hooks[name] ||= []).push(f); },
    pref: k => store[k], keuzerij, schakelrij, get tempo() { return tempo(); },   // rijen voor Instellingen, zie UITBREIDEN.md
    get depth() { let n = 0; for (let p = page; p; p = p.prev) n++; return n; },   // zoveel pagina's liggen op elkaar
    get own() { return { saved: [...store.saved], where: { ...store.where } }; },
    setOwn(o) { store.saved = o.saved; store.where = o.where; savedDone = false; save(); if (chosen) choose(chosen, true, true); if (tab === 'toiletten') render(); },   // na bijwerken uit je account
    addIcon(name, svg) { P[name] ??= svg; },
    addMore(order, make) { moreParts.push({ order, make }); if (tab === 'meer') render(); },
    addCard(order, make) { cardParts.push({ order, make }); }, addInfo(order, make) { infoParts.push({ order, make }); }, info,   // op het kaartje, en bij Meer info
    addStart(order, make) { startParts.push({ order, make }); this.freshStart(); }, freshStart() { if (!busy && !chosen && $('card').querySelector('.start')) stay($('card'), tekenStart); },   // grote knop op de kaart
    addTab(i, id, name, icon, make) { TABS.splice(i, 0, [id, name, icon, make]); tabs(); }, get tabs() { return TABS.map(t => t[0]); },
    data(name, start) {   // eigen opslag per uitbreiding
      const key = 'pb_x_' + name; let v = { ...start };
      try { const o = JSON.parse(localStorage.getItem(key)); if (o && typeof o === 'object') v = { ...v, ...o }; } catch { /* geen opslag */ }
      return { v, save() { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* vol of uit */ } } };
    }
  };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
