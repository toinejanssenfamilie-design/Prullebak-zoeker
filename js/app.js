(function () {
  'use strict';
  const { TYPES, TYPE_IDS, AREA } = PB, $ = id => document.getElementById(id);

  // ---------- hulpjes ----------
  const P = {
    omlaag: '<path d="m6 9.500 6 6 6-6"/>', zoek: '<circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4 4"/>', kruis: '<path d="M6 6l12 12M18 6 6 18"/>', plek: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/>',
    terug: '<path d="M19 12H5M11 6l-6 6 6 6"/>', kaart: '<path d="M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7zM9 4v13M15 7v13"/>', lijst: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>', hulp: '<circle cx="12" cy="12" r="9"/><path d="M9.300 9.300a2.800 2.800 0 1 1 4 2.600c-.9.500-1.300 1-1.300 2M12 17.200v.1"/>', meer: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    hart: '<path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z"/>', deel: '<path d="M12 15V3.500M8 7l4-4 4 4M6 11H5v9.500h14V11h-1"/>', gaan: '<path d="M20.500 3.500 3.500 10.700l7 2.800 2.800 7z"/>', volgende: '<path d="M5 12h14M13 6l6 6-6 6"/>', fout: '<path d="M12 4 2.800 20h18.400zM12 10v4.500M12 17.300v.1"/>', plus: '<path d="M12 5v14M5 12h14"/>', min: '<path d="M5 12h14"/>', check: '<path d="m5 12.500 4.500 4.500L19.500 7"/>', telefoon: '<rect x="6.500" y="2.500" width="11" height="19" rx="2.500"/><path d="M10.500 18.500h3"/>', slot: '<rect x="5" y="10.500" width="14" height="10" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>', tandwiel: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>', uit: '<path d="M13 4h7v7M20 4l-9 9M10 5H4v15h15v-6"/>', winkel: '<path d="M4 9.500h16L18.500 4h-13zM5.500 9.500V20h13V9.500M10 20v-5h4v5"/>'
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
  function toast(text) { const t = $('toast'); clearTimeout(toastTimer); clearTimeout(sayTimer); t.textContent = text; t.classList.add('aan'); toastTimer = setTimeout(() => { t.classList.remove('aan'); toastTimer = setTimeout(() => { t.textContent = ''; }, 300); }, 2500 + text.length * 70); }

  // ---------- focus (VoiceOver en toetsenbord) ----------
  // Safari op iPhone geeft een aangetikte knop geen focus; daarom onthouden we de laatste tik.
  let tapped = null; document.addEventListener('click', e => { tapped = e.target.closest?.('button,a,[role=button]'); }, true);
  const mine = host => { const a = document.activeElement; return a && a !== document.body ? (host.contains(a) ? a : null) : tapped && host.contains(tapped) ? tapped : null; };
  const nameOf = e => e.getAttribute('aria-label') || e.textContent, stops = host => [...host.querySelectorAll('button,a[href],input')];
  const refocus = (host, name, i) => { const all = stops(host), e = (name && all.find(x => nameOf(x) === name)) || all[i]; e?.focus({ preventScroll: true }); return !!e; };
  function stay(host, draw) { const a = mine(host), name = a && nameOf(a), i = a ? stops(host).indexOf(a) : -1; draw(); if (a) refocus(host, name, i); }   // opnieuw tekenen zonder de plek te verliezen
  function land(e) { if (e) { e.tabIndex = -1; e.focus({ preventScroll: true }); } }
  // Wat achter een scherm of de wijzer ligt, is ook voor VoiceOver weg.
  function layers() { const over = !$('view').hidden; for (const id of ['map', 'top', 'bottom']) $(id).inert = over || guiding; $('view').inert = guiding; }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (guiding) stopGuide(); else if (!$('results').hidden) { hideResults(); $('q').focus(); } else if (page) closePage(); else if (tab === 'kaart' && chosen) home();
  });

  // ---------- opslag op dit toestel ----------
  const KEY = 'pb_v2', store = { saved: [], log: [], theme: 'auto', maps: '', hello: false, where: {}, view: [], begin: 'laatst', opent: 'mij', namen: 'gewoon', oud: 'aan', wakker: 'aan', gps: false };
  try { const o = JSON.parse(localStorage.getItem(KEY)); for (const k in store) if (o && typeof o[k] === typeof store[k] && Array.isArray(o[k]) === Array.isArray(store[k])) store[k] = o[k]; } catch { /* geen opslag */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* vol of uit */ } };

  // ---------- toestand ----------
  let bins = [], filter = 'straat', me = null, spot = null, chosen = null, order = [], tab = 'kaart', loadState = 'Bakken laden…', dataDate = '', heading = null, guiding = false, watchId = null;
  const from = () => spot || me;
  const typeName = b => b.dog ? 'Hondenbak' : b.types.map((t, i) => i ? TYPES[t].name.toLowerCase() : TYPES[t].name).join(' en ');
  const NEAR = { straat: 'prullenbak', alles: 'bak', container: 'restafvalbak', glas: 'glasbak', papier: 'papierbak', plastic: 'plasticbak', onbekend: 'onbekende bak', hond: 'hondenbak' };
  const notOld = b => store.oud !== 'uit' || !b.old, listName = () => filter + (store.oud === 'uit' ? ' zonder oud' : '');
  const fits = (b, f = filter) => notOld(b) && (f === 'hond' ? b.dog : f === 'alles' || (b.types.includes(f) && !(f === 'straat' && b.dog)));
  const walk = m => { const min = Math.max(1, Math.round(m * 1.3 / 80)); return `± ${min} min lopen`; };
  const inArea = p => p.lat > AREA.south && p.lat < AREA.north && p.lon > AREA.west && p.lon < AREA.east;
  // Houdt alleen de n dichtste bij. Vlak rekenen is binnen dit gebied precies genoeg om te vergelijken.
  function nearest(p, f, n) {
    const rad = Math.PI / 180, kx = Math.cos(p.lat * rad), ky = Math.sin(p.lat * rad) * rad / 2, best = [];
    for (const b of bins) {
      if (b.gone || b.restricted || (b.dog && f !== 'hond') || !fits(b, f)) continue;
      const y = b.lat - p.lat, x = (b.lon - p.lon) * (kx - ky * y), s = x * x + y * y;
      if (best.length === n && s >= best[n - 1].s) continue;
      let i = best.length; while (i && best[i - 1].s > s) i--;
      best.splice(i, 0, { b, s }); if (best.length > n) best.pop();
    }
    return best.map(({ b }) => ({ b, d: PB.distance(p, b) })).sort((x, y) => x.d - y.d);
  }

  // Is de dichtste gemeld als vol of kapot, en staat er vlakbij (300 meter verder) een goede? Dan gaat die voor.
  function liever(l, get = x => x.b) {
    const bad = x => { const m = get(x).meld; return m && (m.vol || m.kapot); }; if (!l.length || !bad(l[0])) return l;
    const i = l.findIndex(x => !bad(x)); if (i < 0 || l[i].d - l[0].d > 300) return l;
    toast(l[0].b && get(l[0]).meld.vol ? 'De dichtstbijzijnde is vol. Dit is de volgende.' : 'De dichtstbijzijnde is kapot. Dit is de volgende.');
    return [l[i], ...l.filter((_, j) => j !== i)];
  }

  // ---------- uitbreidingen (zie UITBREIDEN.md) ----------
  const hooks = {}, moreParts = [], cardParts = []; let page = null;
  const emit = (name, x) => (hooks[name] || []).forEach(f => { try { f(x); } catch (e) { console.error(name, e); } });
  const parts = (list, x) => [...list].sort((a, b) => a.order - b.order).map(p => { try { return p.make(x); } catch (e) { console.error(e); return null; } });

  // ---------- kaart ----------
  const area = L.latLngBounds([AREA.south, AREA.west], [AREA.north, AREA.east]);
  // kaart.js kiest zelf: vloeiend (MapLibre) of gewoon (Leaflet). map werkt in beide gevallen als een Leaflet-kaart.
  const begin = store.view.length === 3 && store.view.every(Number.isFinite) && area.contains(store.view.slice(0, 2)) ? [...store.view] : [52.2, 5.3, 7];
  if (store.opent !== 'laatst' && begin[2] >= 11 && begin[2] < 15) begin[2] = 15;   // zo zie je losse bakken en geen rondjes met een aantal
  const map = PBKaart.maak('map', { namen: store.namen, center: begin.slice(0, 2), zoom: begin[2], minZoom: 7, maxZoom: 19, maxBounds: area.pad(.4), icons: Object.fromEntries([...TYPE_IDS, 'hond', 'plek-wc', 'plek-wc-klant', 'plek-water', 'plek-textiel', 'plek-batterij', 'plek-milieustraat', 'plek-statiegeld'].map(t => [t, `icons/${t}.svg`])) });
  $('zoom').append(round('Inzoomen', 'plus', () => map.setZoom(map.getZoom() + 1)), round('Uitzoomen', 'min', () => map.setZoom(map.getZoom() - 1)));
  const layer = L.layerGroup().addTo(map);
  let meMark, meRing, spotMark, line, chosenMark, NONE = [], drawn = { name: '', lists: NONE }, shown = new Map(), glideNo = 0;
  const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  const groupColor = () => filter === 'alles' ? css('--groen') : css('--' + filter);
  const looks = b => b.dog ? ['hond'] : b.types;   // een hondenbak heeft een eigen, ronde speld
  // Uitbreidingen mogen de bakken (even) weghalen of vager maken, en het lijntje naar de bak verbergen.
  const hidden = new Map(), noLine = new Set();
  const binsGone = () => [...hidden.values()].includes(true), binsSoft = () => hidden.size > 0;
  function hideBins(name, on = true) { const was = hidden.get(name); if (on) hidden.set(name, on === 'zacht' ? on : true); else hidden.delete(name); if (was !== hidden.get(name)) { drawLine(); draw(); } }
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
  // Ver uitgezoomd tonen we per gebied hoeveel er staat. Dichterbij komen de echte bakken.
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
      const p = { lat: g.a / g.n, lon: g.o / g.n }, w = Math.round(Math.min(66, 40 + 6 * Math.log10(g.n))), box = el('div', { className: 'groep', textContent: short(g.n) }); box.style.background = color; box.style.color = ink;
      on.marker(p, box, { size: w, title: `${g.n} in dit gebied, tik om in te zoomen`, onclick: () => map.setView([p.lat, p.lon], Math.min(VER + 1, Math.floor(z) + 2)) });
    }
    return sum;
  }
  const farLayer = mapLayer(); let farDrawn = false;
  const loadView = () => { if (!far()) PBLijst.need(PBLijst.inView(edge(.1))); };
  const edge = pad => { const b = map.getBounds().pad(pad); return { south: b.getSouth(), north: b.getNorth(), west: b.getWest(), east: b.getEast() }; };
  let source = null;   // een uitbreiding toont iets anders, zoals toiletten: { kind, name, test, looks, color, pick, hide }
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
      const away = far() && !binsGone(); if (away) { count = overview(farLayer, filter, groupColor(), ink()); farDrawn = true; } else { if (farDrawn) { farLayer.clear(); farDrawn = false; } count = binsGone() ? 0 : inSight(filter, PBLijst.parts(PBLijst.inView(edge(0)), listName(), false, b => fits(b))); }
      drawPlain();
    }
    $('map').classList.toggle('bakken-zacht', binsSoft() && !binsGone());
    drawChosen(); if (source) return count;
    const c = map.getCenter(), text = loadState || (!inArea({ lat: c.lat, lon: c.lng }) ? 'Alleen Nederland' : count === 1 ? '1 bak in beeld' : count ? `${count} bakken in beeld` : 'Geen bakken hier. Zoom uit.');
    if ($('status').textContent !== text) { $('status').textContent = text; $('status').classList.toggle('stil', /in beeld$/.test(text)); }
    return count;
  }
  const ink = () => filter === 'glas' ? '#14261f' : '#ffffff';
  // Vloeiende kaart: de videochip doet het werk. Wij geven alleen iets door als er echt iets verandert.
  function drawFast() {
    const s = source || { kind: filter, name: listName(), test: b => fits(b), looks, color: groupColor(), ink: ink(), pick: tap, hide: chosen?.id }, gone = !source && binsGone(), place = !!source;
    if (farDrawn) { farLayer.clear(); farDrawn = false; }   // aantallen van de lichte startkaart, anders staan ze dubbel
    map.toonOverzicht(gone ? NONE : PBLijst.counts(s.kind), s.color, s.ink || '#ffffff');
    const seen = gone ? NONE : PBLijst.parts(PBLijst.inView(edge(.05)), s.name, place, s.test);
    // Staat alles al op de kaart, dan laten we het staan. Anders pakken we meteen een ruime rand mee.
    if (gone || !far() && (drawn.name !== s.name || !seen.every(l => drawn.lists.includes(l)) || drawn.turn !== PBLijst.turn)) drawn = { turn: PBLijst.turn, name: gone ? '' : s.name, lists: gone ? NONE : PBLijst.parts(PBLijst.inView(edge(.6)), s.name, place, s.test) };
    if (drawn.name === s.name || gone) map.toonPunten(drawn.lists, { zacht: !place && binsSoft(), beeld: s.looks, kleur: s.color, inkt: s.ink || '#ffffff', kies: s.pick, weg: s.hide });
    return gone ? 0 : inSight(s.kind, seen);
  }
  // Gewone kaart: bakken die blijven, blijven staan. Zo knippert er niets.
  function drawPlain() {
    const z = map.getZoom(), size = z >= 18 ? 0 : z === 17 ? 34 : 62, cells = new Map(), next = new Map();
    const r = edge(.15), color = groupColor();
    for (const l of binsGone() || far() ? [] : PBLijst.parts(PBLijst.inView(r), listName(), false, b => fits(b))) for (const b of l) {
      if (b === chosen || b.lat < r.south || b.lat > r.north || b.lon < r.west || b.lon > r.east) continue;
      const p = map.project([b.lat, b.lon], z), k = size ? Math.floor(p.x / size) + '_' + Math.floor(p.y / size) : b.id;
      if (cells.has(k)) cells.get(k).push(b); else cells.set(k, [b]);
    }
    for (const [k, g] of cells) { const id = g.length === 1 ? g[0].id : `${z} ${k} ${g.length} ${g[0].id} ${color}`; next.set(id, shown.get(id) || (g.length === 1 ? pin(g[0]) : cluster(g)).addTo(layer)); }
    for (const [id, m] of shown) if (!next.has(id)) layer.removeLayer(m);
    shown = next;
  }
  function pin(b, on) {
    const w = 38 * looks(b).length + 10, box = el('div', { className: 'pin' + (on ? ' gekozen' : '') }, looks(b).map(t => el('img', { src: `icons/${t}.svg`, alt: '' })));
    return L.marker([b.lat, b.lon], { icon: L.divIcon({ html: box, className: '', iconSize: [w, 48], iconAnchor: [w / 2, 46] }), title: typeName(b), alt: typeName(b), zIndexOffset: on ? 1000 : 0 }).on('click', () => tap(b));
  }
  function cluster(g) {
    const lat = g.reduce((s, b) => s + b.lat, 0) / g.length, lon = g.reduce((s, b) => s + b.lon, 0) / g.length, w = Math.min(60, 44 + g.length / 3);
    const box = el('div', { className: 'groep', textContent: g.length }); box.style.background = groupColor(); if (filter === 'glas') box.style.color = '#14261f';
    return L.marker([lat, lon], { icon: L.divIcon({ html: box, className: '', iconSize: [w, w] }), title: `${g.length} bakken`, alt: `${g.length} bakken, tik om in te zoomen` }).on('click', () => map.setView([lat, lon], Math.min(18, map.getZoom() + 2)));
  }
  // De gekozen bak groeit zacht op, en krimpt weer als je een andere kiest.
  function drawChosen() {
    const want = binsGone() ? null : chosen; if ((chosenMark?.bin || null) === want) return;
    const old = chosenMark; chosenMark = null;
    if (old) { old.getElement()?.querySelector('.pin')?.classList.add('klaar'); setTimeout(() => old.remove(), PBKaart.rustig() ? 0 : 200); }
    if (want) { chosenMark = pin(want, true); chosenMark.bin = want; chosenMark.addTo(map); }
  }
  // Tik op een bak: kies hem, en schuif de kaart als hij achter het kaartje of de zoekbalk zit.
  function tap(b) {
    choose(b);
    map.panInside([b.lat, b.lon], room());
  }
  function drawLine() {
    const p = from(); if (!chosen || !p || noLine.size || binsGone()) { line?.remove(); line = null; return; }
    const at = [[p.lat, p.lon], [chosen.lat, chosen.lon]];
    if (line) line.setLatLngs(at).setStyle({ color: css('--actie') }); else line = L.polyline(at, { color: css('--actie'), weight: 6, dashArray: '1 12', interactive: false }).addTo(map);
  }
  // Je eigen stip glijdt naar de nieuwe plek in plaats van te springen.
  function drawMe(p) {
    const at = L.latLng(p.lat, p.lon), no = ++glideNo;
    if (!meMark) {
      meRing = L.circle(at, { radius: p.acc, color: '#1769e0', weight: 1, fillOpacity: .12, interactive: false }).addTo(map);
      meMark = L.marker(at, { icon: L.divIcon({ html: el('i', { className: 'kijkt', hidden: true }), className: 'ik', iconSize: [24, 24] }), interactive: false, keyboard: false, zIndexOffset: 500 }).addTo(map);
      return drawCone();
    }
    meRing.setLatLng(at).setRadius(p.acc);
    const a = meMark.getLatLng(), t0 = performance.now(), far = a.distanceTo(at);
    if (far < .3 || far > 150 || guiding || tab !== 'kaart' || PBKaart.rustig() || document.hidden) meMark.setLatLng(at);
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
    if (coneFor === heading || guiding) return; coneFor = heading; c.hidden = !heading; if (!heading) return;
    coneTurn += ((heading.deg - coneTurn) % 360 + 540) % 360 - 180; c.style.transform = `rotate(${coneTurn}deg)`;
  }
  for (const n of ['deviceorientation', 'deviceorientationabsolute']) addEventListener(n, () => { if (!coneWait && meMark) { coneWait = true; requestAnimationFrame(drawCone); } });
  map.on('thema', () => { drawLine(); draw(); });
  map.on('engine', () => { shown = new Map(); layer.clearLayers(); drawn = { name: '', lists: NONE }; });
  // Houdt rekening met de zoekbalk boven en het kaartje onder (of rechts, als je telefoon ligt).
  function room() {
    const m = map.getSize(), b = $('bottom'), side = b.offsetLeft > m.x * .3;
    return { paddingTopLeft: [44, side ? 80 : $('top').offsetHeight + 60], paddingBottomRight: side ? [m.x - b.offsetLeft + 40, 40] : [44, Math.min(b.offsetHeight + 16, m.y * .6)] };
  }
  function show(points, maxZoom = 18) { map.fitBounds(L.latLngBounds(points.map(p => [p.lat, p.lon])), { ...room(), maxZoom }); }

  // ---------- kaartje onderin ----------
  function home() {
    const back = mine($('card')); chosen = null; order = []; drawLine(); setHash(''); document.body.classList.remove('gekozen-bak');
    $('card').replaceChildren(btn(`Dichtstbijzijnde ${NEAR[filter]}`, 'gaan', () => find(), 'hoofd zweef'));
    draw(); if (back) $('card').querySelector('.hoofd').focus({ preventScroll: true });
  }
  function meet(b) {
    const p = from(), d = p && PB.distance(p, b);
    return el('div', { className: 'meet' }, p ? [el('b', { textContent: PB.formatDistance(d) }), el('span', { textContent: spot ? `vanaf ${spot.name}` + (me && inArea(me) ? `, ${PB.formatDistance(PB.distance(me, b))} vanaf jou` : '') : walk(d) })] : el('span', { textContent: 'Zet je locatie aan om te zien hoe ver het is.' }));
  }
  const isApple = () => store.maps ? store.maps === 'apple' : /iPhone|iPad|Macintosh/.test(navigator.userAgent), mapsName = () => isApple() ? 'Apple Kaarten' : 'Google Maps';
  function mapsUrl(b) {
    return isApple() ? `https://maps.apple.com/?daddr=${b.lat},${b.lon}&dirflg=w` : `https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lon}&travelmode=walking`;
  }
  function choose(b, keep, quiet) {   // quiet: laat de focus waar hij is
    chosen = b; if (!keep) order = [];
    if (tab !== 'kaart') go('kaart');
    setHash(at(b)); drawLine();
    const isSaved = store.saved.includes(b.id);
    $('card').replaceChildren(el('div', { className: 'kaartje' },
      el('div', { className: 'kop' }, tile(b.types[0]), el('div', {}, el('h2', { textContent: typeName(b) }), el('p', { textContent: b.dog ? 'Alleen voor hondenpoep' : TYPES[b.types[0]].hint })),
        round(isSaved ? 'Niet meer bewaren' : 'Bewaren', 'hart', () => { toggleSaved(b); choose(b, true, true); clearTimeout(sayTimer); $('card').querySelector('.rond').focus({ preventScroll: true }); }), round('Sluiten', 'kruis', home)),
      meet(b),
      b.restricted && el('p', { className: 'let', textContent: 'Deze bak is misschien alleen voor bewoners.' }),
      btn('Loop hierheen', 'gaan', () => startGuide(b), 'hoofd'),
      el('div', { className: 'vier' }, link(mapsName(), 'uit', mapsUrl(b)), btn('Andere bak', 'volgende', () => next(b)), btn('Delen', 'deel', () => share(b)), btn('Melden', 'fout', () => problem(b))), parts(cardParts, b)));
    $('card').querySelector('.rond').classList.toggle('aan', isSaved);
    document.body.classList.add('gekozen-bak');
    draw(); emit('choose', b);
    if (!quiet) land($('card').querySelector('h2'));
    if (from() && (!quiet || order.length)) say(`${quiet ? typeName(b) + ', ' : ''}${spoken(PB.distance(from(), b))}`);
  }
  function toggleSaved(b) {
    const i = store.saved.indexOf(b.id);
    if (i < 0) { store.saved.push(b.id); store.where[b.id] = [b.lat, b.lon]; } else { store.saved.splice(i, 1); delete store.where[b.id]; }
    save(); if (i < 0) navigator.storage?.persist?.().catch(() => {}); emit('saved'); toast(i < 0 ? 'Bewaard. Je vindt hem bij Dichtbij.' : 'Niet meer bewaard.');
  }
  function next(b) {
    if (!order.length) order = nearest(from() || b, filter, 12).map(x => x.b);
    const i = order.indexOf(b), n = order[(i + 1) % order.length];
    if (!n || n === b) return toast('Er is geen andere bak dichtbij.');
    choose(n, true, true); refocus($('card'), 'Volgende'); show(from() ? [from(), n] : [n], 17);
  }
  async function copy(text, done) {
    try { await navigator.clipboard.writeText(text); toast(done); } catch { toast('Kopiëren lukt niet in deze browser.'); }
  }
  const at = b => `${b.id}@${b.lat.toFixed(4)},${b.lon.toFixed(4)}`;   // met de plek erbij, dan weten we welk vakje we moeten ophalen
  const binUrl = b => location.origin + location.pathname + '#bak=' + at(b);
  async function send(text, url) {
    if (navigator.share) { try { return await navigator.share({ text, url }); } catch (e) { if (e.name === 'AbortError') return; } }
    return copy(`${text} ${url}`, 'Gekopieerd. Plak het in een bericht.');
  }
  const share = b => send(`Hier staat een ${typeName(b).toLowerCase()}:`, binUrl(b));
  const noteUrl = p => `https://www.openstreetmap.org/note/new#map=19/${p.lat.toFixed(5)}/${p.lon.toFixed(5)}`;
  function problem(b) {
    const text = `Hallo, deze ${typeName(b).toLowerCase()} is vol of kapot. Kunt u ernaar kijken? De plek:`;
    $('card').replaceChildren(el('div', { className: 'kaartje' },
      el('div', { className: 'kop' }, el('div', {}, el('h2', { textContent: 'Wat is er mis?' })), round('Terug', 'terug', () => choose(b, true))),
      el('div', { className: 'rij' }, btn('Vol of kapot', 'fout', () => window.PBApp.report ? window.PBApp.report(b) : send(text, binUrl(b))), link('Bak is weg', 'kruis', noteUrl(b))),
      el('p', { className: 'uitleg', textContent: 'Vol of kapot: we maken een bericht dat je zelf naar je gemeente stuurt. Bak is weg: je laat een notitie achter op OpenStreetMap, voor iedereen zichtbaar.' })));
    $('card').querySelector('.uitleg').style.cssText = 'margin-top:12px;color:var(--grijs);font-size:.882rem'; land($('card').querySelector('h2'));
  }

  // ---------- locatie ----------
  const GEO = { 1: 'Geen toestemming voor je locatie. Zet locatie aan voor je browser, bij Instellingen van je telefoon.', 2: 'Je locatie is nu niet te vinden. Probeer het buiten nog eens.', 3: 'Je locatie zoeken duurt te lang. Probeer het nog eens.' };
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
  let busy = false, other = null;   // other: een uitbreiding zoekt nu iets anders dan bakken, zoals toiletten
  async function find(f) {
    if (!f && other) return other(); if (f) emit('bins');
    if (busy) return; busy = true; $('toast').classList.remove('aan');
    if (f) { filter = f; chips(); }
    if (tab !== 'kaart') go('kaart');
    const b = $('card').querySelector('.hoofd span:last-child'), old = b?.textContent;
    if (b && !from()) { b.textContent = 'Je locatie zoeken…'; say('Je locatie zoeken'); }
    try {
      const p = spot || await locate(); await ready;
      if (tab !== 'kaart') return;   // je keek intussen al ergens anders
      if (!inArea(p)) return toast('Je bent buiten Nederland. Zoek bovenin een straat of plaats.');
      if (!PBLijst.index) { await PBLijst.start(); await load(); if (!PBLijst.index) return toast(loadState); }
      const got = await PBLijst.near(p, filter, 12, notOld); if (tab !== 'kaart') return;
      if (!got && !nearest(p, filter, 1).length) return toast('Bakken laden lukt nu niet. Heb je internet?');
      order = liever(nearest(p, filter, 12)).map(x => x.b);
      if (!order.length) return toast('Geen bak van deze soort gevonden.');
      choose(order[0], true); show([p, order[0]]);
    } catch (e) { noPlace(e.message); }
    finally { busy = false; if (b?.isConnected) b.textContent = `Dichtstbijzijnde ${NEAR[filter]}` || old; }
  }

  // ---------- wijzer ----------
  let frame = 0, lock = null, compassOn = false, arrived = false, turn = 0, steer = null, told = { at: 0 };
  const SIDES = ['recht voor je', 'schuin rechts voor je', 'rechts van je', 'schuin rechts achter je', 'achter je', 'schuin links achter je', 'links van je', 'schuin links voor je'];
  let starting = false;
  async function stayAwake() { if (store.wakker === 'uit') return; try { const l = await navigator.wakeLock?.request('screen'); if (guiding || starting) lock = l; else await l?.release(); } catch { /* mag niet */ } }
  function letSleep() { lock?.release?.().catch(() => {}); lock = null; }
  function onCompass(e) {
    const deg = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? 360 - e.alpha : null);
    if (deg == null || isNaN(deg) || deg < 0 || e.webkitCompassAccuracy < 0) return;
    const now = (deg + (screen.orientation?.angle ?? window.orientation ?? 0)) % 360;
    if (heading && !heading.gps && Math.abs(((now - heading.deg) % 360 + 540) % 360 - 180) < 1) return;   // trilling van minder dan 1 graad
    heading = { deg: now };
    if (guiding && !frame) frame = requestAnimationFrame(() => { frame = 0; if (guiding) updateGuide(); });
  }
  async function compass() {
    if (compassOn || typeof DeviceOrientationEvent === 'undefined') return;
    try {
      if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return 'nee';
      addEventListener('ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation', onCompass); compassOn = true;
    } catch { /* geen kompas */ }
  }
  async function startGuide(b) {
    if (starting) return; starting = true;
    // iPhone staat kompas en 'scherm blijft aan' alleen toe direct na een tik. Dus allebei voor het wachten.
    const c = compass(); stayAwake(); let asked, wrong;
    if (spot) clearSpot();
    const t = $('card').querySelector('.hoofd span:last-child'); const label = t?.textContent; if (t && !me) t.textContent = 'Je locatie zoeken…';
    try { asked = await c; await locate(); } catch (e) { wrong = e; }
    starting = false; if (t) t.textContent = label;
    if (wrong || chosen !== b || tab !== 'kaart') { letSleep(); return wrong && toast(wrong.message); }
    guiding = true; arrived = false; told = { at: 0 }; $('toast').classList.remove('aan');
    const arrow = PARSER.parseFromString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 1.500 20.500 21a.7.7 0 0 1-1 .9L12 18l-7.500 3.900a.7.7 0 0 1-1-.9z"/></svg>', 'image/svg+xml').documentElement;
    $('guide').className = heading ? '' : 'zonder';
    $('guide').replaceChildren(
      el('div', { className: 'boven' }, el('h2', { textContent: typeName(b) }), round('Stop de route', 'kruis', stopGuide)),
      el('div', { className: 'pijl', role: 'img' }, document.importNode(arrow, true)),
      el('div', {}, el('div', { className: 'ver' }), el('p', { className: 'zeg' })),
      el('div', { className: 'knoppen' }, btn('Weggegooid!', 'check', thrown, 'hoofd'), el('div', { className: 'rij' }, link(mapsName(), 'uit', mapsUrl(b)), btn('Naar kaart', 'kaart', () => { stopGuide(); show([me, b]); }))));
    $('guide').querySelector('.rij').style.marginTop = 0;
    $('guide').hidden = false; $('tabs').hidden = true; emit('guide', b); layers(); updateGuide(); land($('guide').querySelector('h2'));
    if (asked === 'nee') toast('Je kompas staat uit. De pijl draait dan niet met je mee.');
  }
  function updateGuide() {
    const g = $('guide'), b = chosen; if (!b || !me) return;
    const d = PB.distance(me, b), here = d < Math.min(15, Math.max(8, me.acc));
    let via = null; if (!here && steer) try { via = steer(me, b); } catch (e) { console.error(e); }   // uitbreiding mag een ander richtpunt geven
    const dir = PB.bearing(me, via?.to || b);
    const rel = heading && (((dir - heading.deg) % 360) + 360) % 360, way = heading ? SIDES[Math.round(rel / 45) % 8] : 'naar het ' + PB.wind(dir);
    if (here && !arrived) { navigator.vibrate?.(200); say('Je bent er. Kijk om je heen.'); }
    // Voor de voorleesfunctie: hooguit elke 8 seconden, en alleen als er echt iets verandert.
    else if (!here && Date.now() - told.at > 8000 && (Math.abs(told.d - d) >= 10 || told.way !== way)) { told = { at: Date.now(), d, way }; say(`${spoken(d)}, ${way}`); }
    g.querySelector('.pijl').setAttribute('aria-label', here ? 'Je bent er' : 'De bak is ' + way);
    arrived = here; g.classList.toggle('er', here); g.classList.toggle('zonder', !heading && !here);
    const goal = (heading ? dir - heading.deg : dir); turn += ((goal - turn) % 360 + 540) % 360 - 180;   // draait altijd de korte kant op
    g.querySelector('.pijl svg').style.transform = `rotate(${turn}deg)`;
    g.querySelector('.ver').textContent = here ? 'Hier!' : PB.formatDistance(via?.left ?? d);
    const words = here ? 'Je bent er. Kijk om je heen.' : !heading ? 'Loop een stukje. Dan wijst de pijl de goede kant op.' : via?.say || 'Volg de pijl. Let op het verkeer.', z = g.querySelector('.zeg');
    if (z.said !== words) { z.said = words; z.textContent = words; }   // niet vergelijken met de tekst: die kan vertaald zijn
  }
  function stopGuide() { guiding = false; if (chosen && me) freshen(); drawCone(); emit('guide', null); $('guide').hidden = true; $('tabs').hidden = false; layers(); $('card').querySelector('.hoofd')?.focus({ preventScroll: true }); letSleep(); }
  function thrown() {
    const b = chosen; store.log.push(Date.now()); save(); stopGuide(); home(); emit('thrown', b);
    if (document.querySelector('#xb-feest .xb-kaart')) return;   // een nieuwe badge is al feest genoeg
    const n = store.log.length; toast(n === 1 ? 'Top, je eerste! 🎉' : `Goed bezig! Al ${n} keer weggegooid 🎉`);
  }

  // ---------- zoeken op adres ----------
  const WORDS = { straat: /^(prullenbak|prullebak|vuilnisbak|afvalbak|straatbak)(ken)?$/i, glas: /^glas(bak|bakken|container)?$/i, papier: /^(oud )?papier(bak|bakken|container)?$/i, plastic: /^(plastic|pmd|blik)(bak|bakken|container)?$/i, container: /^(restafval(bak|container)?|container)$/i };
  let searchTimer, searchNo = 0;
  const hideResults = () => { searchNo++; clearTimeout(searchTimer); $('results').hidden = true; $('kiesrij').hidden = false; };
  async function search(go1st) {
    const q = $('q').value.trim(), no = ++searchNo; clearTimeout(searchTimer);
    if (q.length < 3) { hideResults(); if (go1st && q) toast('Typ minstens 3 letters.'); return; }
    if (go1st && /^(toilet|wc|w\.c\.|plee|urinoir)(ten|s|’s|'s)?$/i.test(q) && window.PBPlekken) { clearSpot(); $('q').blur(); return PBPlekken.toiletten(true); }
    const kind = Object.keys(WORDS).find(k => WORDS[k].test(q));
    if (kind && go1st) { clearSpot(); $('q').blur(); return find(kind); }
    let rows = [], error = '';
    try {
      const c = me || (far() ? null : { lat: map.getCenter().lat, lon: map.getCenter().lng });   // dichtbij eerst
      const u = new URLSearchParams({ q, rows: 40, fl: 'weergavenaam,type,centroide_ll', fq: 'type:(weg OR adres OR postcode OR woonplaats)', ...(c && { lat: c.lat.toFixed(2), lon: c.lon.toFixed(2) }) });
      const r = await fetch('https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?' + u, { signal: AbortSignal.timeout(9000) });
      if (!r.ok) throw 0;
      for (const d of (await r.json()).response.docs) { const m = /POINT\(([\d.]+) ([\d.]+)\)/.exec(d.centroide_ll); const p = m && { lon: +m[1], lat: +m[2], name: String(d.weergavenaam) }; if (p && inArea(p)) rows.push(p); }
      rows = rows.slice(0, 6);
    } catch { error = 'Zoeken lukt nu niet. Heb je internet?'; }
    if (no !== searchNo) return;
    if (go1st && rows.length) return pick(rows[0]);
    const first = kind ? [el('li', {}, el('button', { type: 'button', onclick: () => { clearSpot(); $('q').blur(); find(kind); } }, tile(kind), el('b', { textContent: `Dichtstbijzijnde ${NEAR[kind]}` })))] : [];
    $('results').replaceChildren(...first, ...(kind && !rows.length ? [] : rows.length ? rows.map(p => el('li', {}, el('button', { type: 'button', onclick: () => pick(p) }, ic('lijst'), el('span', { textContent: p.name })))) : [el('li', { className: 'leeg', textContent: error || 'Niets gevonden in Nederland.' })]));
    $('results').hidden = false; $('kiesrij').hidden = true; say(rows.length || kind ? `${rows.length + (kind ? 1 : 0)} gevonden, zie de lijst` : error || 'Niets gevonden in Nederland.');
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
  const chipRow = (host, pickOne) => host.replaceChildren(...['straat', 'glas', 'papier', 'plastic', 'container', PBLijst.total('hond') && 'hond', 'alles'].filter(Boolean).map(t => el('button', { type: 'button', className: 'chip' + (TYPES[t] ? '' : ' tekst'), 'aria-pressed': String(filter === t), onclick: () => pickOne(t) }, TYPES[t] && tile(t), t === 'alles' ? 'Alles' : t === 'hond' ? 'Hondenpoep' : TYPES[t].plural)));
  const soortNaam = t => t === 'alles' ? 'Alle bakken' : t === 'hond' ? 'Hondenpoep' : TYPES[t].name, soortBeeld = t => TYPES[t] ? tile(t) : t === 'hond' ? el('img', { src: 'icons/hond.svg', alt: '' }) : ic('lijst');
  // Eén knop op de kaart met de gekozen soort; alle soorten staan op een eigen pagina.
  function chips() { stay($('chips'), () => $('chips').replaceChildren(el('button', { type: 'button', className: 'chip kies', title: 'Kies een soort bak', 'aria-label': `Soort bak: ${soortNaam(filter)}`, onclick: pickPage }, soortBeeld(filter), ic('omlaag')))); }
  function pickPage() {
    openPage('Welke bak zoek je?', v => v.append(el('div', { className: 'plek-keuze', role: 'group', 'aria-label': 'Kies een soort bak' }, ['straat', 'glas', 'papier', 'plastic', 'container', PBLijst.total('hond') && 'hond', 'alles'].filter(Boolean).map(t =>
      el('button', { type: 'button', 'aria-pressed': String(filter === t), onclick: () => { filter = t; chips(); go('kaart'); home(); say($('status').textContent); } }, soortBeeld(t), el('span', { textContent: soortNaam(t) })))), ...(window.PBPlekken?.tegels() || [])));
  }
  // De gekozen soort is altijd in beeld.
  function showChip(row) { const c = row.querySelector('[aria-pressed=true]'); if (!c) return; const r = row.getBoundingClientRect(), k = c.getBoundingClientRect(); if (k.left < r.left) row.scrollLeft += k.left - r.left - 12; else if (k.right > r.right) row.scrollLeft += k.right - r.right + 12; }
  const binItem = (b, d) => el('li', {}, el('button', { type: 'button', className: 'item', onclick: () => { choose(b); show(from() ? [from(), b] : [b], 17); } }, tile(b.types[0]), el('span', { className: 't' }, el('b', { textContent: typeName(b) }), el('small', { textContent: (d == null ? 'Bekijk op de kaart' : walk(d)) + (b.meld ? b.meld.vol ? ', vol gemeld' : ', kapot gemeld' : '') })), d != null && el('span', { className: 'm', textContent: PB.formatDistance(d) })));

  function shareApp(v) {
    v.append(el('div', { className: 'qr' }, el('img', { src: 'icons/qr.svg', alt: 'QR-code naar Binloo', width: 240, height: 240 }), el('p', { textContent: 'Laat iemand deze code scannen met de camera. Dan opent Binloo meteen.' })),
      btn('Stuur de link', 'deel', () => send('Vind snel een prullenbak of toilet in de buurt:', location.origin + location.pathname), 'hoofd'));
  }
  let nearDone = '', savedDone = false;
  function viewNear(v) {
    const p = from(), toilets = !!other, there = p && inArea(p);
    v.append(el('h2', { textContent: 'Dichtbij' }), el('p', { className: 'uitleg', textContent: toilets ? (spot ? `Toiletten bij ${spot.name}` : 'De toiletten het dichtst bij jou') : spot ? `Bakken bij ${spot.name}` : 'De bakken het dichtst bij jou' }));
    if (window.PBPlekken) v.append(el('div', { className: 'chipsrij' }, PBPlekken.schakel()));
    if (spot) v.append(btn('Zoek bij mijn plek', 'plek', () => { clearSpot(); if (!other) home(); render(); }));
    const ask = () => el('div', { className: 'leegvak' }, el('p', { textContent: loadState || (p ? 'Je bent buiten Nederland. Zoek op de kaart een straat of plaats.' : 'Zet je locatie aan om te zien wat dichtbij is.') }), !p && btn('Gebruik mijn locatie', 'plek', () => locate().then(() => { render(); land($('view').querySelector('h2')); }, e => toast(e.message)), 'hoofd'));
    // Eerst ophalen wat hier dichtbij ligt, dan pas de lijst.
    const kind = toilets ? 'wcvrij' : filter, key = there && `${p.lat.toFixed(3)} ${p.lon.toFixed(3)} ${kind}`, wait = there && !loadState && nearDone !== key;
    if (wait) PBLijst.near(p, kind, 12, notOld).then(() => { nearDone = key; if (tab === 'dichtbij' && !page) render(); });
    if (toilets) return v.append(...(!there || loadState ? [ask()] : wait ? [el('div', { className: 'leegvak', textContent: 'Even zoeken…' })] : PBPlekken.lijst(p)));
    if (!savedDone && store.saved.length && !loadState) { savedDone = true; loadSaved().then(() => { if (tab === 'dichtbij' && !page) render(); }); }
    const saved = store.saved.map(id => bins.find(b => b.id === id)).filter(Boolean);
    const row = el('div', { className: 'chipsrij', role: 'group', 'aria-label': 'Kies een soort bak' }); chipRow(row, t => { filter = t; chips(); home(); const x = row.scrollLeft; render(); [...$('view').querySelectorAll('.chipsrij')].pop().scrollLeft = x; });
    if (saved.length) v.append(el('h3', { textContent: 'Bewaard' }), el('ul', { className: 'lijst' }, saved.map(b => binItem(b, p ? PB.distance(p, b) : null))), el('h3', { textContent: 'In de buurt' }));
    v.append(row); showChip(row);
    if (there && !loadState) { const l = wait ? [] : nearest(p, filter, 10); v.append(l.length ? el('ul', { className: 'lijst' }, l.map(x => binItem(x.b, x.d))) : el('div', { className: 'leegvak', textContent: wait ? 'Even zoeken…' : 'Geen bakken van deze soort gevonden.' })); }
    else v.append(ask());
    if (!saved.length) v.append(el('h3', { textContent: 'Bewaard' }), el('div', { className: 'leegvak', textContent: 'Tik bij een bak op het hartje om hem te bewaren.' }));
  }
  function viewHelp(v) {
    const list = el('ul', { className: 'lijst' }), input = el('input', { type: 'search', placeholder: 'Bijvoorbeeld blikje of batterij', 'aria-label': 'Zoek afval', autocomplete: 'off' });
    let openItem = '';
    const fill = () => {
      const q = input.value.trim().toLowerCase(), hits = AFVAL.filter(a => (a[0] + ' ' + a[3] + ' ' + (a[1] ? TYPES[a[1]].name : 'inleveren')).toLowerCase().includes(q));
      list.replaceChildren(...(hits.length ? hits.map(([n, t, tip]) => {
        const on = openItem === n || hits.length === 1;
        return el('li', {}, el('button', { type: 'button', className: 'item', 'aria-expanded': String(on), onclick: () => { openItem = on ? '' : n; stay(list, fill); } }, t ? tile(t) : el('span', { className: 'bol' }, ic('winkel')), el('span', { className: 't' }, el('b', { textContent: n }), el('small', { textContent: t ? TYPES[t].name : 'Inleveren' }))),
          on && el('div', { className: 'open' }, el('p', { textContent: tip }), t && btn(`Zoek ${NEAR[t]}`, 'gaan', () => find(t), 'hoofd'), n === 'Hondenpoepzakje' && PBLijst.total('hond') > 0 && btn('Zoek hondenbak', 'gaan', () => find('hond'))));
      }) : [el('li', { className: 'niets' }, el('b', { textContent: 'Niet gevonden' }), el('p', { textContent: 'Probeer een ander woord. Zit er een batterij of gif in? Gooi het niet weg, maar breng het naar de milieustraat.' }), btn('Zoek gewone prullenbak', 'gaan', () => find('straat')))]));
    };
    input.oninput = () => { fill(); const n = list.querySelectorAll('button.item').length; say(n ? `${n} gevonden` : list.textContent); }; fill();
    v.append(el('h2', { textContent: 'Waar hoort het?' }), el('p', { className: 'uitleg', textContent: 'Zoek wat je wilt weggooien.' }), el('label', { className: 'veld' }, ic('zoek'), input), list, el('p', { className: 'uitleg onder', textContent: 'De regels kunnen per gemeente verschillen.' }),
      el('h3', { textContent: 'Welke bak is wat?' }), el('ul', { className: 'lijst' }, TYPE_IDS.map(t => el('li', { className: 'item' }, tile(t), el('span', { className: 't' }, el('b', { textContent: TYPES[t].name }), el('small', { textContent: TYPES[t].hint }))))));
  }
  const setting = (label, key, options, after) => [el('h3', { textContent: label }), el('div', { className: 'keuze' + (options.length === 2 ? ' twee' : ''), role: 'group', 'aria-label': label }, options.map(([v, t]) => el('button', { type: 'button', 'aria-pressed': String((store[key] || options[0][0]) === v), textContent: t, onclick: () => { store[key] = v; save(); after?.(); const y = $('view').scrollTop; render(); $('view').scrollTop = y; } })))];
  const action = (icon, title, sub, x) => el('li', {}, el(typeof x === 'string' ? 'a' : 'button', typeof x === 'string' ? { className: 'item', href: x } : { className: 'item', type: 'button', onclick: x }, el('span', { className: 'bol' }, ic(icon)), el('span', { className: 't' }, el('b', { textContent: title }), el('small', { textContent: sub }))));
  // Aan of uit, met uitleg erbij.
  const wissel = (label, sub, key) => el('button', { type: 'button', className: 'wissel', role: 'switch', 'aria-checked': String(store[key] !== 'uit'), onclick: () => { store[key] = store[key] === 'uit' ? 'aan' : 'uit'; save(); draw(); const y = $('view').scrollTop; render(); $('view').scrollTop = y; } },
    el('span', { className: 't' }, el('b', { textContent: label }), el('small', { textContent: sub })), el('i', { 'aria-hidden': 'true' }));
  const moreRange = (v, a, b) => parts(moreParts.filter(p => p.order >= a && p.order < b), v).flat().filter(Boolean);
  const block = (title, ...x) => [el('h3', { className: 'groepkop', textContent: title }), el('div', { className: 'blok' }, x)];
  const colors = () => setting('Kleuren', 'theme', [['auto', 'Automatisch'], ['light', 'Licht'], ['dark', 'Donker']], theme);
  function viewSettings(v) {
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    v.append(
      ...block('Kaart',
        ...setting('Begin met', 'begin', [['laatst', 'Laatste'], ['bakken', 'Bakken'], ['wc', 'Toiletten']]),
        ...setting('Kaart opent op', 'opent', [['mij', 'Mijn plek'], ['laatst', 'Laatste plek']]),
        ...setting('Straatnamen', 'namen', [['gewoon', 'Gewoon'], ['groot', 'Groot']], () => map.namen(store.namen)),
        wissel('Oude bakken tonen', 'Bakken die misschien al weg zijn', 'oud')),
      ...block('Onderweg',
        ...setting('Route openen in', 'maps', ios ? [['apple', 'Apple Kaarten'], ['google', 'Google Maps']] : [['google', 'Google Maps'], ['apple', 'Apple Kaarten']]),
        wissel('Scherm blijft aan', 'Zolang je naar een bak loopt', 'wakker'),
        ...moreRange(v, 80, 87)),
      ...block('Uiterlijk', ...colors(), ...moreRange(v, 87, 95)),
      ...moreRange(v, 95, Infinity));
  }
  // Rijen van uitbreidingen komen in onze eigen groepen: 5 bij Doe mee, 65 en 70 bij Over Binloo. De rest staat ertussen zoals hij is.
  function viewMore(v) {
    const rows = (a, b) => moreRange(v, a, b).flatMap(n => n.matches?.('ul.lijst') ? [...n.children] : []), list = (title, ...r) => [el('h3', { className: 'groepkop', textContent: title }), el('ul', { className: 'lijst pijlen' }, r)];
    v.append(el('h2', { textContent: 'Meer' }),
      ...moreRange(v, 15, 16), ...moreRange(v, 2, 3), ...moreRange(v, 1, 2),
      ...block('Instellingen', ...colors(), el('ul', { className: 'lijst pijlen' }, action('tandwiel', 'Alle instellingen', 'Kaart, route, letters en taal', () => openPage('Instellingen', viewSettings)))),
      ...list('Doe mee',
        action('plus', 'Bak of toilet toevoegen', 'Mis je er een? Zet hem op de kaart', () => window.PBApp.addBin()),
        ...rows(5, 6),
        action('deel', 'Deel deze app', 'Stuur de link of laat de QR-code scannen', () => openPage('Deel Binloo', shareApp))),
      ...moreRange(v, 3, 5), ...moreRange(v, 6, 15), ...moreRange(v, 16, 65), ...moreRange(v, 66, 70), ...moreRange(v, 71, 80),
      ...list('Over Binloo', ...rows(65, 66), ...rows(70, 71),
        action('slot', 'Privacy en contact', 'Wat er met je locatie gebeurt', 'privacy.html')),
      el('p', { className: 'uitleg meer-voet', textContent: `${count(PBLijst.total('alles'))} bakken en ${count(PBLijst.total('wc'))} toiletten in Nederland${dataDate ? ', bijgewerkt op ' + dataDate : ''}. Er kunnen er ontbreken of weg zijn.` }));
  }
  const TABS = [['kaart', 'Kaart', 'kaart'], ['dichtbij', 'Dichtbij', 'lijst', viewNear], ['hulp', 'Afvalhulp', 'hulp', viewHelp], ['meer', 'Meer', 'meer', viewMore]];
  function render() { stay($('view'), paint); layers(); }
  function paint() { const t = TABS.find(x => x[0] === tab), v = $('view'); v.hidden = !t[3]; v.replaceChildren(); if (page) { v.hidden = false; v.append(el('div', { className: 'terug' }, round('Terug', 'terug', closePage), el('h2', { textContent: page.title }))); page.make(v); } else if (t[3]) t[3](v); }
  function openPage(title, make) { const a = mine($('view')); page = { title, make, y: $('view').scrollTop, back: a ? nameOf(a) : page?.back }; render(); $('view').scrollTop = 0; land($('view').querySelector('h2')); }
  function closePage() { const back = page?.back, y = page?.y || 0; page = null; render(); $('view').scrollTop = y; if (!refocus($('view'), back)) land($('view').querySelector('h2')); }
  function tabs() { stay($('tabs'), () => $('tabs').replaceChildren(...TABS.map(([id, name, icon]) => el('button', { type: 'button', 'aria-current': tab === id ? 'page' : null, onclick: () => go(id) }, ic(icon), name)))); }
  function go(id) { const same = tab === id && !page; page = null; if (!same) $('toast').classList.remove('aan'); tab = id; if (!same) tabs(); render(); $('view').scrollTop = 0; if (id === 'kaart') { map.invalidateSize({ pan: false }); } else if (!same) land($('view').querySelector('h2')); }
  function theme() { emit('theme');
    const r = document.documentElement; if (store.theme === 'auto') delete r.dataset.theme; else r.dataset.theme = store.theme;
    document.querySelector('meta[name=theme-color]').content = css('--paneel'); if (bins.length) { drawLine(); draw(); }
  }

  // ---------- gegevens ----------
  let sources = null;
  const count = n => n.toLocaleString('nl-NL');
  async function load() {
    try { localStorage.removeItem('pb_bakken_v1'); } catch { /* geen opslag */ }
    if (!await PBLijst.ready) { loadState = 'Bakken laden lukt nu niet'; say(loadState); return; }
    const d = PBLijst.index, t = new Date(d.date); loadState = ''; sources = Array.isArray(d.sources) ? d.sources : null;
    if (!isNaN(t)) dataDate = t.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' });
  }
  // Bewaarde bakken en oude links van voor heel Nederland hebben geen plek; die lagen allemaal rond Haarlem.
  const OLD_AREA = { south: 52.30, west: 4.49, north: 52.46, east: 4.72 };
  async function loadSaved() {
    const known = store.saved.map(id => store.where[id]).filter(w => Array.isArray(w) && w.every(Number.isFinite)).map(([lat, lon]) => PBLijst.cellOf({ lat, lon })), missing = store.saved.some(id => !store.where[id]);
    await PBLijst.need([...new Set([...known, ...(missing ? PBLijst.inView(OLD_AREA) : [])])]);
    if (missing) { for (const id of store.saved) { const b = !store.where[id] && bins.find(x => x.id === id); if (b) store.where[id] = [b.lat, b.lon]; } save(); }
  }
  function setHash(id) { history.replaceState(null, '', id ? '#bak=' + id : location.pathname + location.search); }
  async function fromHash() {
    let h = ''; try { h = decodeURIComponent(location.hash); } catch { /* kapotte link */ }
    const m = /^#bak=(\w+\/\d+)(?:@(\d+\.\d+),(\d+\.\d+))?$/.exec(h); if (!m) return false;
    await PBLijst.need(m[2] ? PBLijst.within({ lat: +m[2], lon: +m[3] }, 200) : PBLijst.inView(OLD_AREA));
    const b = bins.find(x => x.id === m[1]); if (b && chosen !== b) { choose(b, false, true); show([b], 17); } return !!b;
  }

  // ---------- start ----------
  document.querySelectorAll('[data-i]').forEach(e => e.replaceWith(ic(e.dataset.i)));
  $('locate').onclick = () => { clearSpot(); const b = $('locate'); b.classList.add('bezig'); locate().finally(() => b.classList.remove('bezig')).then(p => { if (chosen) { drawLine(); choose(chosen, true, true); } if (inArea(p)) map.setView([p.lat, p.lon], 17); else toast('Je bent buiten Nederland.'); }, e => toast(e.message)); };
  map.on('moveend', () => { draw(); loadView(); const c = map.getCenter(); store.view = [+c.lat.toFixed(4), +c.lng.toFixed(4), +map.getZoom().toFixed(1)]; clearTimeout(viewTimer); viewTimer = setTimeout(save, 600); }); map.on('click', () => { hideResults(); $('q').blur(); });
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
  // Komen er bakken binnen terwijl je schuift, dan wacht het tekenen tot je stilstaat (of hooguit een halve seconde).
  PBLijst.on(() => { bins = PBLijst.bins; if (!map.bezig()) draw(); else if (!late) { late = true; setTimeout(() => { if (late) { late = false; draw(); } }, 500); } if (chosen && !bins.includes(chosen)) { const b = bins.find(x => x.id === chosen.id); if (b) chosen = b; } });
  const startHash = location.hash;
  chips(); tabs(); home(); theme();
  const ready = load().then(() => { chips(); loadView(); draw(); if (startHash) { history.replaceState(null, '', startHash); return fromHash().then(() => { if (tab !== 'kaart') render(); }); } if (tab !== 'kaart') render(); });
  // Alleen als je je locatie al eens gebruikte, laten we meteen zien waar je bent. Een iPhone onthoudt je toestemming niet altijd en vraagt het dan nog eens.
  const opJouPlek = () => locate().then(p => { if (store.opent !== 'laatst' && !chosen && !spot && inArea(p)) map.setView([p.lat, p.lon], 17); }, e => { if (e.code === 1) { store.gps = false; save(); } });
  if (navigator.permissions?.query) navigator.permissions.query({ name: 'geolocation' }).then(s => { if (s.state === 'granted' || s.state === 'prompt' && store.gps && store.opent !== 'laatst') opJouPlek(); }, () => {});
  else if (store.gps && store.opent !== 'laatst') opJouPlek();
  window.PBApp = {
    overview, far, only(s) { source = s; return draw(); }, instead(f) { other = f; }, count, at,
    startGuide, openSettings: () => { go('meer'); openPage('Instellingen', viewSettings); },
    el, ic, tile, btn, link, round, toast, action, emit, css, openPage, closePage, render, go, home, choose, show, find, locate, nearest, liever, typeName, walk, mapsUrl, binUrl, noteUrl, send, copy, inArea, ready, map, mapLayer, hideBins, hideLine,
    get sources() { return sources; }, get bins() { return bins; }, get me() { return me; }, get from() { return from(); }, get chosen() { return chosen; }, get filter() { return filter; }, get tab() { return tab; }, get guiding() { return guiding; }, get heading() { return heading; }, get log() { return [...store.log]; },
    steer(f) { steer = f; if (guiding) updateGuide(); },   // f(me, bak) => null | { to: {lat, lon}, left: meters, say: tekst }
    on(name, f) { (hooks[name] ||= []).push(f); },
    pref: k => store[k],
    setOwn(o) { store.log = o.log; store.saved = o.saved; store.where = o.where; savedDone = false; save(); if (chosen) choose(chosen, true, true); if ((tab === 'meer' && page?.title !== 'Account') || tab === 'dichtbij') render(); },   // na bijwerken uit je account
    addIcon(name, svg) { P[name] ??= svg; },
    addMore(order, make) { moreParts.push({ order, make }); if (tab === 'meer') render(); },
    addCard(order, make) { cardParts.push({ order, make }); },
    data(name, start) {   // eigen opslag per uitbreiding
      const key = 'pb_x_' + name; let v = { ...start };
      try { const o = JSON.parse(localStorage.getItem(key)); if (o && typeof o === 'object') v = { ...v, ...o }; } catch { /* geen opslag */ }
      return { v, save() { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* vol of uit */ } } };
    }
  };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
