(function () {
  'use strict';
  const { TYPES, TYPE_IDS, AREA } = PB;
  const $ = id => document.getElementById(id);
  const HAARLEM = [52.3813, 4.6368], DETAIL = 16, STORE = 'pb_bakken_v1';
  let bins = [], filter = 'straat', me = null, meMark = null, meRing = null, chosen = null, line = null, watching = false, loadState = 'Bakken laden…', notice = '';

  const area = L.latLngBounds([AREA.south, AREA.west], [AREA.north, AREA.east]);
  const map = L.map('map', { zoomControl: false, minZoom: 11, maxZoom: 19, maxBounds: area.pad(.25) }).setView(HAARLEM, 16);
  map.attributionControl.setPrefix('');
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-bijdragers' }).addTo(map);
  const layer = L.layerGroup().addTo(map), dots = L.canvas({ padding: .3 });
  const cssColor = t => getComputedStyle(document.documentElement).getPropertyValue('--' + t).trim();

  // Bouwt HTML-elementen zonder tekst als code te lezen.
  function el(tag, props = {}, ...kids) {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...kids); return e;
  }
  const icon = t => el('img', { src: `icons/tile-${t}.svg`, alt: '' });
  const say = t => { $('status').textContent = t; };
  // Een melding blijft staan tot je iets anders doet.
  const warn = t => { notice = t; say(t); };
  const name = b => b.dog ? 'Hondenpoepbak' : b.types.map(t => TYPES[t].name).join(' en ');
  // Een hondenpoepbak is geen gewone straatbak: alleen zichtbaar bij Alles.
  const fits = b => filter === 'alles' || (b.types.includes(filter) && !(filter === 'straat' && b.dog));

  function draw() {
    layer.clearLayers();
    const view = map.getBounds().pad(.1), near = map.getZoom() >= DETAIL;
    let count = 0;
    for (const b of bins) {
      if (!fits(b) && b !== chosen) continue;
      const p = [b.lat, b.lon];
      if (!view.contains(p)) continue;
      if (map.getBounds().contains(p)) count++;
      const isChosen = b === chosen;
      let mark;
      if (near || isChosen) {
        const n = b.types.length, w = 38 * n + 10;
        const box = el('div', { className: 'pin' + (isChosen ? ' gekozen' : '') }, ...b.types.map(t => el('img', { src: `icons/${t}.svg`, alt: '' })));
        mark = L.marker(p, { icon: L.divIcon({ html: box, className: '', iconSize: [w, 48], iconAnchor: [w / 2, 46] }), title: name(b), alt: name(b), zIndexOffset: isChosen ? 1000 : 0 });
      } else mark = L.circleMarker(p, { renderer: dots, radius: 5, color: '#fff', weight: 1.5, fillColor: cssColor(b.types[0]), fillOpacity: 1 });
      mark.on('click', () => choose(b)).addTo(layer);
    }
    if (notice) say(notice);
    else if (loadState) say(loadState);
    else if (!area.contains(map.getCenter())) say('Hier hebben we nog geen bakken. De kaart is voor Haarlem en omstreken.');
    else say(count === 1 ? '1 bak in beeld' : count ? `${count} bakken in beeld` : 'Geen bakken in beeld. Zoom uit of kies een andere soort.');
  }

  function drawLine() {
    if (line) { line.remove(); line = null; }
    if (chosen && me) line = L.polyline([[me.lat, me.lon], [chosen.lat, chosen.lon]], { color: cssColor('actie'), weight: 5, dashArray: '2 10', interactive: false }).addTo(map);
  }

  function home() {
    chosen = null; notice = ''; drawLine();
    const what = filter === 'alles' ? 'bak' : { straat: 'prullenbak', container: 'container', glas: 'glasbak', papier: 'papierbak', plastic: 'plasticbak', onbekend: 'onbekende bak' }[filter];
    $('content').replaceChildren(el('button', { className: 'knop', type: 'button', id: 'nearest', textContent: `Dichtstbijzijnde ${what}`, onclick: nearest }));
    draw();
  }
  const distanceText = b => {
    const p = el('p', { className: 'afstand' });
    if (me) p.append(el('b', { textContent: PB.formatDistance(PB.distance(me, b)) }), ` in rechte lijn, naar het ${PB.wind(PB.bearing(me, b))}`);
    else p.append('Tik op het rondje op de kaart om de afstand te zien.');
    return p;
  };
  function choose(b) {
    chosen = b; notice = ''; drawLine();
    const parts = [
      el('div', { className: 'kop' }, icon(b.types[0]), el('h2', { textContent: name(b) }), el('button', { className: 'dicht', type: 'button', ariaLabel: 'Sluiten', textContent: '×', onclick: home })),
      distanceText(b)];
    if (b.restricted) parts.push(el('p', { textContent: 'Let op: deze bak is misschien alleen voor bewoners.' }));
    parts.push(el('div', { className: 'rij' },
      el('a', { className: 'knop', href: `https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lon}&travelmode=walking`, target: '_blank', rel: 'noopener', textContent: 'Route lopen' }),
      el('button', { className: 'knop licht', type: 'button', textContent: 'Andere bak', onclick: home })));
    $('content').replaceChildren(...parts);
    draw();
  }

  const GEO = { 1: 'Geen toestemming voor je locatie. Zet locatie aan voor je browser in de instellingen van je telefoon.', 2: 'Je locatie is nu niet te vinden. Probeer het buiten nog eens.', 3: 'Je locatie zoeken duurt te lang. Probeer het nog eens.' };
  // Vraagt pas om je locatie na een tik. De locatie blijft op je telefoon.
  function locate() {
    if (me) return Promise.resolve(me);
    if (!navigator.geolocation) return Promise.reject(new Error('Je browser kan je locatie niet bepalen.'));
    warn('Je locatie zoeken…');
    return new Promise((ok, no) => navigator.geolocation.getCurrentPosition(p => { notice = ''; place(p); watch(); ok(me); }, e => no(new Error(GEO[e.code] || GEO[2])), { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 }));
  }
  function watch() {
    if (watching) return; watching = true;
    navigator.geolocation.watchPosition(place, () => {}, { enableHighAccuracy: true, maximumAge: 5000 });
  }
  function place(p) {
    me = { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy };
    const at = [me.lat, me.lon];
    if (!meMark) {
      meRing = L.circle(at, { radius: me.accuracy, color: '#1769e0', weight: 1, fillOpacity: .1, interactive: false }).addTo(map);
      meMark = L.marker(at, { icon: L.divIcon({ className: 'ik', iconSize: [24, 24] }), interactive: false, keyboard: false, zIndexOffset: 500 }).addTo(map);
    } else { meMark.setLatLng(at); meRing.setLatLng(at).setRadius(me.accuracy); }
    if (chosen) { drawLine(); $('content').querySelector('.afstand')?.replaceWith(distanceText(chosen)); }
  }
  async function nearest() {
    const button = $('nearest'); button.disabled = true;
    try {
      await locate(); await ready;
      if (!bins.length) return warn(loadState || 'Er zijn geen bakken geladen.');
      const inArea = area.contains([me.lat, me.lon]);
      if (!inArea) return warn('Je bent buiten het gebied. De kaart is voor Haarlem en omstreken.');
      let best = null, d = Infinity;
      for (const b of bins) if (fits(b) && !b.restricted && !b.dog) { const x = PB.distance(me, b); if (x < d) { d = x; best = b; } }
      if (!best) return warn('Geen bak van deze soort gevonden.');
      choose(best);
      map.fitBounds([[me.lat, me.lon], [best.lat, best.lon]], { paddingTopLeft: [50, 110], paddingBottomRight: [50, 50], maxZoom: 18 });
    } catch (e) { warn(e.message); }
    finally { button.disabled = false; }
  }

  function help() {
    chosen = null; drawLine(); draw();
    $('content').replaceChildren(
      el('div', { className: 'kop' }, el('h2', { textContent: 'Uitleg' }), el('button', { className: 'dicht', type: 'button', ariaLabel: 'Sluiten', textContent: '×', onclick: home })),
      el('ul', { className: 'lijst' }, ...TYPE_IDS.map(t => el('li', {}, icon(t), el('span', {}, el('b', { textContent: TYPES[t].name }), t === 'onbekend' ? ': soort niet bekend' : ': ' + TYPES[t].hint.toLowerCase())))),
      el('p', {}, 'De bakken komen uit OpenStreetMap. Er kunnen bakken ontbreken of weg zijn.' + (dataDate ? ` Gegevens van ${dataDate}.` : '')),
      el('p', {}, el('a', { href: 'privacy.html', textContent: 'Privacy' })));
  }

  let dataDate = '';
  function use(data) {
    bins = data.bins.map(PB.unpack); loadState = '';
    const d = new Date(data.date); if (!isNaN(d)) dataDate = d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  const good = d => d && Array.isArray(d.bins) && d.bins.length;
  async function load() {
    try { const r = await fetch('data/bakken.json', { cache: 'no-cache' }); if (r.ok) { const d = await r.json(); if (good(d)) return use(d); } } catch { /* nog geen eigen lijst */ }
    let old; try { old = JSON.parse(localStorage.getItem(STORE)); } catch { /* geen opslag */ }
    if (good(old) && Date.now() - old.saved < 7 * 864e5) return use(old);
    try { const d = await PB.download(1); use(d); try { localStorage.setItem(STORE, JSON.stringify({ ...d, saved: Date.now() })); } catch { /* vol */ } }
    catch { if (good(old)) use(old); else loadState = 'De bakken laden nu niet. Probeer het later nog eens.'; }
  }

  function filters() {
    $('filters').replaceChildren(...['straat', 'alles', ...TYPE_IDS.slice(1)].map(t => {
      const b = el('button', { type: 'button', onclick: () => { filter = t; filters(); home(); } }, ...(t === 'alles' ? [] : [icon(t)]), t === 'alles' ? ' Alles' : TYPES[t].plural);
      b.setAttribute('aria-pressed', filter === t); return b;
    }));
  }

  $('help').onclick = help;
  $('locate').onclick = () => locate().then(p => { map.setView([p.lat, p.lon], 17); draw(); }, e => warn(e.message));
  map.on('moveend', draw);
  map.on('dragstart', () => { notice = ''; });
  new ResizeObserver(() => map.invalidateSize({ pan: false })).observe($('map'));
  filters(); home();
  const ready = load().then(draw);
})();
