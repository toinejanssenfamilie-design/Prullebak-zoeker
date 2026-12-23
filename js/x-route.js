// Looproute via straten. Vraagt de route op bij routing.openstreetmap.de (OSRM, van FOSSGIS).
// Regels van die dienst: hooguit 1 aanvraag per seconde, geen zwaar gebruik, bron noemen en een link naar "fix the map".
// Daarom: alleen na een tik, bewaren in het geheugen, nooit vanzelf opnieuw vragen. Lukt het niet, dan blijft de rechte lijn.
(function () {
  'use strict';
  const A = window.PBApp; if (!A) return;
  const AAN = true;   // zet op false om de looproute helemaal uit te zetten
  if (!AAN) return;
  const { el, btn, round, map } = A;
  const SERVER = 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/';
  const FAR = 10000, OFF = 40, GAP = 1100, PAUSE = 60000, PAUSE_BUSY = 300000;
  const mem = A.data('route', { ok: false });
  A.addIcon('route', '<circle cx="6" cy="18.500" r="2.500"/><circle cx="18" cy="5.500" r="2.500"/><path d="M8.500 18.500H15a3.250 3.250 0 0 0 0-6.500H9a3.250 3.250 0 0 1 0-6.500h6.500"/>');

  // ---------- rekenen ----------
  const M = 111195;
  // Bouwt uit de lijn: afstand tot elk punt en de bochten (punten die overblijven als je de lijn versimpelt).
  function build(points, steps, duration) {
    const k = Math.cos(points[0].lat * Math.PI / 180), pts = points.map(p => ({ lat: p.lat, lon: p.lon, x: p.lon * M * k, y: p.lat * M, s: 0 }));
    for (let i = 1; i < pts.length; i++) pts[i].s = pts[i - 1].s + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    const r = { k, pts, total: pts[pts.length - 1].s, duration, at: 0 }, keep = new Set([0, pts.length - 1]), todo = [[0, pts.length - 1]];
    while (todo.length) {
      const [a, b] = todo.pop(); let best = 6, n = -1;
      for (let i = a + 1; i < b; i++) { const d = toSegment(pts[i], pts[a], pts[b]).d; if (d > best) { best = d; n = i; } }
      if (n > 0) { keep.add(n); todo.push([a, n], [n, b]); }
    }
    r.bends = [...keep].sort((a, b) => a - b).slice(1).map(i => {
      const p = pts[i]; if (i === pts.length - 1) return { p, end: true };
      const turn = (PB.bearing(p, along(r, p.s + 15)) - PB.bearing(along(r, p.s - 15), p) + 540) % 360 - 180;
      const step = steps.find(x => PB.distance(x, p) < 15);
      return { p, side: Math.abs(turn) < 35 ? '' : turn < 0 ? 'linksaf' : 'rechtsaf', name: step ? step.name : '' };
    });
    return r;
  }
  function toSegment(q, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l)) : 0;
    return { t, d: Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy) };
  }
  function along(r, s) {
    let i = 1; while (i < r.pts.length - 1 && r.pts[i].s < s) i++;
    const a = r.pts[i - 1], b = r.pts[i], t = b.s > a.s ? Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s))) : 0;
    return { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
  }
  // Waar op de route ben je? Kijkt eerst vlak voor je, zodat een lus in de route je niet laat verspringen.
  function progress(r, p) {
    const q = { x: p.lon * M * r.k, y: p.lat * M }; let near = null, any = null;
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1], b = r.pts[i], h = toSegment(q, a, b), x = { d: h.d, s: a.s + h.t * (b.s - a.s) };
      if (!any || x.d < any.d) any = x;
      if (x.s > r.at - 30 && x.s < r.at + 120 && (!near || x.d < near.d)) near = x;
    }
    return near && near.d < 25 ? near : any;
  }
  function where(p) {   // null = van de route af
    const r = active.r, b = active.bin, h = progress(r, p);
    if (h.d > Math.max(OFF, Math.min(80, (p.acc || 0) * 1.5))) return null;
    r.at = h.s; return { s: h.s, left: r.total - h.s + PB.distance(r.pts[r.pts.length - 1], b) };
  }

  // ---------- aanvragen ----------
  const cache = new Map(); let lastAt = 0, quietUntil = 0, job = 0, stop = null;
  function read(d) {
    const x = d && d.code === 'Ok' && d.routes && d.routes[0], c = x && x.geometry && x.geometry.coordinates;
    if (!Array.isArray(c) || c.length < 2 || c.length > 20000 || !(x.duration >= 0)) throw new Error('leeg');
    const points = c.map(p => ({ lat: p[1], lon: p[0] }));
    if (!points.every(p => Number.isFinite(p.lat) && Number.isFinite(p.lon) && A.inArea(p))) throw new Error('vreemd');
    const steps = (x.legs || []).flatMap(l => l.steps || []).filter(s => s.name && s.maneuver && Array.isArray(s.maneuver.location) && !/^(depart|arrive)$/.test(s.maneuver.type))
      .map(s => ({ name: String(s.name).slice(0, 40), lat: s.maneuver.location[1], lon: s.maneuver.location[0] }));
    const r = build(points, steps, x.duration); if (!(r.total > 0)) throw new Error('leeg');
    return r;
  }
  async function request(p, b, signal) {
    const key = `${p.lat.toFixed(4)},${p.lon.toFixed(4)},${b.id}`;
    if (cache.has(key)) { const r = cache.get(key); r.at = 0; return r; }
    if (Date.now() < quietUntil) throw new Error('rust');
    const wait = lastAt + GAP - Date.now(); if (wait > 0) await new Promise(f => setTimeout(f, wait));
    if (signal.aborted) throw new Error('gestopt');
    lastAt = Date.now();
    const at = x => `${x.lon.toFixed(5)},${x.lat.toFixed(5)}`, timer = setTimeout(() => stop && stop.signal === signal && stop.abort(), 9000);
    try {
      const res = await fetch(`${SERVER}${at(p)};${at(b)}?overview=full&geometries=geojson&steps=true`, { signal, credentials: 'omit' });
      if (res.status === 429 || res.status === 403) { quietUntil = Date.now() + PAUSE_BUSY; throw new Error('druk'); }
      if (res.status >= 500) throw new Error('storing');
      const r = read(await res.json());
      if (cache.size > 20) cache.delete(cache.keys().next().value);
      cache.set(key, r); return r;
    } catch (e) { if (!signal.dropped) quietUntil = Math.max(quietUntil, e.message === 'leeg' ? 0 : Date.now() + PAUSE); throw e; }
    finally { clearTimeout(timer); }
  }

  // ---------- eenmalige uitleg ----------
  function consent() {
    if (mem.v.ok) return Promise.resolve(true);
    return new Promise(done => {
      const d = el('dialog', { className: 'x-route-vraag', 'aria-labelledby': 'x-route-kop' },
        el('h2', { id: 'x-route-kop', textContent: 'Mag je plek naar de routedienst?' }),
        el('p', { textContent: 'Voor een route via straten sturen we je plek en de plek van de bak naar FOSSGIS, een Duitse vereniging achter OpenStreetMap.' }),
        el('p', { textContent: 'Die ziet ook je IP-adres en bewaart aanvragen in een logboek. Dit gebeurt alleen als je zelf een route vraagt of op Start tikt. Uitzetten kan bij Meer.' }),
        btn('Ja, maak de route', 'route', () => d.close('ja'), 'hoofd'), btn('Nee, liever niet', null, () => d.close('')));
      d.addEventListener('click', e => { if (e.target === d) d.close(''); });
      d.addEventListener('close', () => { const yes = d.returnValue === 'ja'; if (yes) { mem.v.ok = true; mem.save(); } d.remove(); done(yes); }, { once: true });
      document.body.append(d); d.showModal();
    });
  }

  // ---------- toestand en tekenen ----------
  let active = null, state = '', group = null, asking = false;   // state: '' | bezig | aan | af | mis
  const LABEL = { '': 'Route via straten', bezig: 'Route zoeken…', af: 'Nieuwe route', mis: 'Route opnieuw proberen' };
  function clear() {
    if (stop) { stop.signal.dropped = true; stop.abort(); stop = null; }
    job++; active = null; state = ''; group?.remove(); group = null; document.body.classList.remove('x-route-aan');
  }
  function drawRoute(p) {
    group?.remove(); group = L.layerGroup().addTo(map);
    const { r, bin } = active, first = r.pts[0], last = r.pts[r.pts.length - 1], add = (pts, cls, weight, dash) => L.polyline(pts.map(q => [q.lat, q.lon]), { className: cls, weight, dashArray: dash, interactive: false, smoothFactor: .5 }).addTo(group);
    add(r.pts, 'x-route-rand', 11); add(r.pts, 'x-route-lijn', 6);
    if (PB.distance(p, first) > 6) add([p, first], 'x-route-lijn', 5, '1 10');
    if (PB.distance(last, bin) > 6) add([last, bin], 'x-route-lijn', 5, '1 10');
    document.body.classList.add('x-route-aan');
  }
  const mins = w => Math.max(1, Math.round(active.r.duration * w.left / active.r.total / 60));
  function refresh() {   // kaartje en wijzer bijwerken
    const p = A.from, b = A.chosen;
    if (active && b && p && (state === 'aan' || state === 'af')) {
      const w = where(p); state = w ? 'aan' : 'af'; document.body.classList.toggle('x-route-aan', !!w);
      if (w) document.querySelector('#card .meet')?.replaceChildren(el('b', { textContent: PB.formatDistance(w.left) }), el('span', { textContent: `± ${mins(w)} min via straten` }));
    }
    document.querySelectorAll('.x-route').forEach(host => { if (host.dataset.state !== state) fill(host); });
  }
  function fill(host) {
    host.dataset.state = state;
    const inGuide = host.classList.contains('in-wijzer');
    if (inGuide && state === 'aan') return host.replaceChildren();
    if (state === 'aan') return host.replaceChildren(
      el('p', {}, 'Route: OSRM van FOSSGIS, © OpenStreetMap. ', el('a', { href: 'https://www.openstreetmap.org/fixthemap', target: '_blank', rel: 'noopener', textContent: 'Fout melden' })),
      round('Route verbergen', 'kruis', () => { clear(); A.choose(A.chosen, true); }));
    const b = btn(LABEL[state], 'route', () => start(A.chosen)); b.disabled = state === 'bezig';
    host.replaceChildren(b);
  }
  async function start(b) {
    if (!b || state === 'bezig' || asking) return;
    asking = true; let yes; try { yes = await consent(); } finally { asking = false; }
    if (!yes || A.chosen !== b) return;
    const before = active; clear(); const no = job; state = 'bezig'; refresh();
    let msg = 'De route lukt nu niet. Je ziet de rechte lijn.';
    try {
      const p = A.from || await A.locate().catch(e => { msg = e.message; throw e; });
      if (no !== job) return;
      if (!A.inArea(p)) { msg = 'Je bent buiten het gebied. Zoek bovenin een straat.'; throw 0; }
      if (PB.distance(p, b) > FAR) { msg = 'Dit is te ver om te lopen.'; throw 0; }
      if (navigator.onLine === false) { msg = 'Geen internet. Je ziet de rechte lijn.'; throw 0; }
      stop = new AbortController();
      const r = await request(p, b, stop.signal);
      if (no !== job) return;
      active = { r, bin: b }; r.at = 0; state = 'aan'; drawRoute(p); refresh();
      if (A.guiding) A.steer?.(steer); else if (A.tab === 'kaart') A.show([p, ...r.pts, b]);
    } catch (e) {
      if (no !== job) return;
      if (e?.message === 'rust') msg = 'De routedienst is even niet bereikbaar. Probeer het over een minuut.';
      state = 'mis'; refresh(); A.toast(msg);
    } finally { if (no === job) stop = null; }
  }

  // ---------- wijzer: naar de volgende bocht in plaats van recht naar de bak ----------
  function steer(me, b) {
    if (!active || active.bin !== b) return null;
    const w = where(me);
    if (!w) return { to: b, say: 'Je bent van de route af. De pijl wijst recht naar de bak.' };
    const next = active.r.bends.find(x => x.p.s > w.s + 8);
    if (!next || next.end) return next && next.p.s - w.s > 20 ? { to: next.p, left: w.left, say: 'Volg de pijl. Je bent er bijna.' } : { to: b, left: w.left, say: 'Volg de pijl. De bak is vlakbij.' };
    const name = next.name ? ': ' + next.name : '', near = next.p.s - w.s < 25;
    return { to: next.p, left: w.left, say: next.side ? (near ? `Nu ${next.side}${name}.` : `Loop tot de bocht. Dan ${next.side}${name}.`) : 'Volg de pijl. Let op het verkeer.' };
  }
  if (A.steer) {
    A.steer(steer);
    A.on('guide', b => {
      if (!b) return;
      const host = el('div', { className: 'x-route in-wijzer' }); document.querySelector('#guide .knoppen')?.before(host);
      const usable = active && active.bin === b && where(A.me);
      if (!usable && state !== 'bezig') { if (active) clear(); if (mem.v.ok && PB.distance(A.me, b) > OFF) start(b); }
      refresh(); if (!host.childNodes.length) fill(host);
    });
  }

  // ---------- aansluiten op de app ----------
  A.addCard(20, b => { const host = el('div', { className: 'x-route' }); if ((active && active.bin !== b) || (!active && state && last !== b)) clear(); last = b; fill(host); return host; });
  let last = null;
  A.on('choose', refresh); A.on('place', refresh);
  new MutationObserver(() => { if (!A.chosen && (active || state)) clear(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  A.addMore(40, () => mem.v.ok && [el('h3', { textContent: 'Looproute' }), el('ul', { className: 'lijst' }, A.action('route', 'Route via straten staat aan', 'Je plek gaat dan naar FOSSGIS. Tik om uit te zetten.', () => { mem.v.ok = false; mem.save(); cache.clear(); clear(); A.render(); A.toast('Uitgezet. We vragen het eerst opnieuw.'); }))]);
})();
