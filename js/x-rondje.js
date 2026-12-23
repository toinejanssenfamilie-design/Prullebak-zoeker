// Opruimrondje: een rondje van 15, 30 of 60 minuten langs prullenbakken, om zwerfafval te rapen.
// Alles wordt op het toestel berekend: rechte lijnen x straatfactor. Tijden zijn dus schattingen.
(function (root) {
  'use strict';
  const STREET = 1.3, SPEED = 70, STOP = 1;               // straatfactor; rustig lopen in m/min; minuten per bak
  const COUNT = { 15: [3, 5], 30: [5, 8], 60: [9, 13] };  // aantal bakken per rondje
  const NEAR = 60;                                        // bakken dichter bij elkaar tellen als dezelfde plek

  // ---------- rekenen (los van het scherm, zodat het te testen is) ----------
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), O = { x: 0, y: 0 };
  function legs(s) { const p = [O, ...s, O]; return p.slice(1).map((q, i) => gap(p[i], q)); }
  const metres = s => legs(s).reduce((a, b) => a + b, 0) * STREET;
  const minutes = s => metres(s) / SPEED + s.length * STOP;
  // Kortste volgorde met vast begin en eind: draait stukken om zolang dat korter is.
  function untangle(s) {
    s = [...s]; let better = true;
    const at = i => i < 0 || i >= s.length ? O : s[i];
    while (better) {
      better = false;
      for (let i = 0; i < s.length - 1; i++) for (let j = i + 1; j < s.length; j++) {
        if (gap(at(i - 1), s[j]) + gap(s[i], at(j + 1)) < gap(at(i - 1), s[i]) + gap(s[j], at(j + 1)) - .01) { s = [...s.slice(0, i), ...s.slice(i, j + 1).reverse(), ...s.slice(j + 1)]; better = true; }
      }
    }
    return s;
  }
  // 1 = perfecte cirkel, 0 = heen en weer over dezelfde lijn.
  function roundness(s) {
    const p = [O, ...s], len = legs(s).reduce((a, b) => a + b, 0); let area = 0;
    p.forEach((a, i) => { const b = p[(i + 1) % p.length]; area += a.x * b.y - b.x * a.y; });
    return len ? 2 * Math.PI * Math.abs(area) / (len * len) : 0;
  }
  // Laag is goed: tijd klopt, rond, gelijke stukken, geen scherpe keerpunten.
  function cost(s, goal, [low, high]) {
    if (s.length < 2) return 99;
    const l = legs(s), mean = l.reduce((a, b) => a + b, 0) / l.length, off = minutes(s) / goal - 1;
    const uneven = Math.sqrt(l.reduce((a, d) => a + (d - mean) ** 2, 0) / l.length) / mean, p = [O, ...s, O];
    let sharp = 0; for (let i = 1; i < p.length - 1; i++) { const a = p[i - 1], b = p[i], c = p[i + 1], cos = ((a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y)) / (gap(a, b) * gap(c, b) || 1); if (cos > .7) sharp += cos - .7; }
    return 5 * Math.abs(off) + 12 * Math.max(0, off - .08) + 2.5 * Math.max(0, .7 - roundness(s)) + uneven + 2 * sharp +
      l.filter(d => d < NEAR).length + .4 * Math.max(0, low - s.length, s.length - high);
  }
  function plan(start, bins, goal, many = 4) {
    const range = COUNT[goal], kx = 111195 * Math.cos(start.lat * Math.PI / 180), far = goal * SPEED / STREET / 2;
    const all = bins.map(b => ({ b, x: (b.lon - start.lon) * kx, y: (b.lat - start.lat) * 111195 })).filter(q => { const d = gap(q, O); return d > 40 && d < far; });
    if (all.length < 2) return [];
    const memo = new Map(), around = q => { if (!memo.has(q)) memo.set(q, all.filter(r => r !== q).map(r => [gap(r, q), r]).sort((a, b) => a[0] - b[0]).slice(0, 10).map(r => r[1])); return memo.get(q); };
    const value = s => cost(s, goal, range), first = [];
    // Leg cirkels door het beginpunt, in 16 richtingen, en pak steeds de bak het dichtst bij de cirkel.
    for (let n = range[0]; n <= range[1]; n++) for (let k = 0; k < 16; k++) for (const size of [.75, .9, 1.05]) {
      const r = (goal - n * STOP) * SPEED / STREET / (2 * Math.PI) * size, turn = k * Math.PI / 8, cx = r * Math.cos(turn), cy = r * Math.sin(turn), s = [];
      for (let i = 1; i <= n; i++) {
        const w = turn + Math.PI + i * 2 * Math.PI / (n + 1), q = { x: cx + r * Math.cos(w), y: cy + r * Math.sin(w) };
        let best = null, d = r * .9;
        for (const c of all) { const e = gap(c, q); if (e < d && !s.some(o => gap(o, c) < NEAR)) { d = e; best = c; } }
        if (best) s.push(best);
      }
      if (s.length > 1) { const u = untangle(s); first.push({ s: u, c: value(u), k }); }
    }
    first.sort((a, b) => a.c - b.c);
    const perSide = {}, chosen = first.filter(f => (perSide[f.k] = (perSide[f.k] || 0) + 1) <= 2).slice(0, 14);
    // Verbeter: ruil een bak voor een buur, laat er een weg of voeg er een toe.
    for (const f of chosen) for (let pass = 0; pass < 6; pass++) {
      const was = f.c, attempt = s => { const u = untangle(s), c = value(u); if (c < f.c - .001) { f.s = u; f.c = c; } };
      for (const q of [...f.s]) {
        if (!f.s.includes(q)) continue;
        for (const r of around(q)) if (f.s.includes(q) && !f.s.includes(r)) { attempt(f.s.map(o => o === q ? r : o)); if (f.s.length < range[1] && f.s.includes(q)) attempt([...f.s, r]); }
        if (f.s.length > 2 && f.s.includes(q)) attempt(f.s.filter(o => o !== q));
      }
      if (f.c > was - .001) break;
    }
    chosen.sort((a, b) => a.c - b.c);
    const out = [];
    for (const f of chosen) {
      if (out.length >= many || (out.length && f.c > out[0].c + 1.5)) break;
      if (out.every(o => f.s.filter(q => o.s.includes(q)).length <= Math.min(o.s.length, f.s.length) / 2)) out.push(f);
    }
    return out.map(f => ({ stops: f.s.map(q => q.b), minutes: minutes(f.s), metres: metres(f.s), round: roundness(f.s), legs: legs(f.s) }));
  }
  root.PBRondje = { plan, STREET, SPEED, STOP };

  // ---------- scherm ----------
  const A = root.PBApp; if (!A) return;
  const { el, btn, round, ic } = A, $ = id => document.getElementById(id);
  A.addIcon('rondje', '<path d="M19.500 9A8 8 0 1 0 20 13M20 4v5h-5"/>'); A.addIcon('min', '<path d="M5 12h14"/>');
  A.addIcon('hand', '<path d="M7.500 12V6.500a1.500 1.500 0 0 1 3 0V11 4.500a1.500 1.500 0 0 1 3 0V11 6a1.500 1.500 0 0 1 3 0v8.500a6 6 0 0 1-6 6c-2.500 0-3.800-1.200-5-3.200L3.600 13.800a1.500 1.500 0 0 1 2.600-1.500l1.300 1.700"/>');
  A.addIcon('verkeer', '<rect x="7.500" y="2.500" width="9" height="19" rx="4.500"/><path d="M12 7v.1M12 12v.1M12 17v.1"/>');
  const mem = A.data('rondje', { goal: 30, now: null, rounds: 0, pieces: 0 }), v = mem.v;
  if (!COUNT[v.goal]) v.goal = 30;
  for (const k of ['rounds', 'pieces']) if (!Number.isFinite(v[k])) v[k] = 0;
  // now = { goal, start:{lat,lon,name?}, stops:[id], done:[id], skip:[id], n, at } ; at = 0 zolang je nog niet loopt
  let run = null, options = [], pickNo = 0, summary = null, busy = false;
  const layer = L.layerGroup().addTo(A.map);
  const text = (tag, t, cls) => el(tag, { textContent: t, className: cls || '' });
  const pieces = n => n === 1 ? '1 stuk' : `${n} stuks`, about = m => `± ${Math.max(1, Math.round(m))} min`;
  const save = () => { v.now = run && { ...run, start: run.start?.name ? run.start : null, stops: run.stops.map(b => b.id) }; mem.save(); };
  // Je eigen plek slaan we niet op (zie privacy.html). Na opnieuw laden is het beginpunt dus onbekend.
  const path = () => run.start ? [run.start, ...run.stops, run.start] : run.stops;
  const left = () => run.stops.filter(b => !run.done.includes(b.id) && !run.skip.includes(b.id));
  const number = b => run.stops.indexOf(b) + 1, handled = () => run.stops.length - left().length;
  const leg = (a, b) => PB.distance(a, b) * STREET;
  function total() { const p = path(); let m = 0; for (let i = 1; i < p.length; i++) m += leg(p[i - 1], p[i]); return { m, min: m / SPEED + run.stops.length * STOP }; }

  function draw() {
    layer.clearLayers(); bar(); if (!run) return;
    const line = path().map(p => [p.lat, p.lon]), next = left()[0];
    L.polyline(line, { color: '#fff', weight: 9, opacity: .85, interactive: false }).addTo(layer);
    L.polyline(line, { color: '#c2185b', weight: 5, interactive: false }).addTo(layer);
    if (run.start) L.marker(line[0], { icon: L.divIcon({ html: el('span', { textContent: 'Start' }), className: 'rondje-start', iconSize: [58, 28], iconAnchor: [29, -14] }), interactive: false, keyboard: false, zIndexOffset: 1900 }).addTo(layer);
    run.stops.forEach((b, i) => {
      const done = run.done.includes(b.id), skip = run.skip.includes(b.id), name = `Stop ${i + 1}${done ? ', klaar' : skip ? ', overgeslagen' : ''}`;
      L.marker([b.lat, b.lon], { icon: L.divIcon({ html: el('span', {}, done ? ic('check') : String(i + 1)), className: 'rondje-stop' + (done || skip ? ' klaar' : b === next ? ' nu' : ''), iconSize: [44, 44] }), title: name, alt: name, zIndexOffset: 2000 - i }).on('click', () => A.choose(b)).addTo(layer);
    });
  }
  // Balk op de kaart, zodat je altijd terug kunt naar je lijst.
  const strip = el('div', { id: 'rondjebalk', hidden: true }); $('bottom').insertBefore(strip, $('card'));
  function plusButton() { return el('button', { type: 'button', className: 'rondje-plus', 'aria-label': `Stuk opgeraapt, nu ${run.n}`, onclick: () => count(1) }, ic('plus'), el('b', { className: 'rondje-n', textContent: run.n })); }
  function bar() {
    strip.hidden = !run; document.body.classList.toggle('met-rondje', !!run); if (!run) return strip.replaceChildren();
    const l = left();
    strip.replaceChildren(el('button', { type: 'button', className: 'rondje-open', onclick: open }, ic('rondje'), el('span', {}, text('b', 'Je opruimrondje'), text('small', !run.at ? `${run.stops.length} stops, tik voor de lijst` : l.length ? `Stop ${number(l[0])} van ${run.stops.length}, tik voor de lijst` : 'Alle stops gehad, tik om af te ronden'))), run.at ? plusButton() : '');
  }
  function count(d) {
    if (!run) return; begin(); run.n = Math.max(0, Math.min(9999, run.n + d)); save();
    document.querySelectorAll('.rondje-n').forEach(e => { e.textContent = run.n; });
    document.querySelectorAll('.rondje-plus').forEach(e => e.setAttribute('aria-label', `Stuk opgeraapt, nu ${run.n}`));
  }
  function begin() { if (run && !run.at) { run.at = Date.now(); save(); draw(); } }

  const isOpen = () => !!document.querySelector('#view .rondje');
  function again() { const y = $('view').scrollTop; A.render(); $('view').scrollTop = y; }
  function open() { A.openPage('Opruimrondje', make); }
  function make(host) { const box = el('div', { className: 'rondje' }); host.append(box); summary ? finished(box) : run ? route(box) : setup(box); }

  const tips = () => el('ul', { className: 'lijst rondje-tips' }, [
    ['hand', 'Draag handschoenen', 'Of gebruik een grijper. Was daarna je handen.'],
    ['verkeer', 'Let op het verkeer', 'Blijf op de stoep. Raap niets op van de weg.'],
    ['fout', 'Laat naalden en glas liggen', 'Meld het bij je gemeente.']
  ].map(([i, a, b]) => el('li', { className: 'item' }, el('span', { className: 'bol' }, ic(i)), el('span', { className: 't' }, text('b', a), text('small', b)))));

  function setup(box) {
    const go = btn('Maak mijn rondje', 'rondje', () => create(go), 'hoofd');
    box.append(text('p', 'Loop een rondje langs prullenbakken en raap onderweg afval op. Je eindigt waar je begint.', 'uitleg'), text('h3', 'Hoeveel tijd heb je?'),
      el('div', { className: 'keuze', role: 'group', 'aria-label': 'Hoeveel tijd heb je?' }, [15, 30, 60].map(m => el('button', { type: 'button', textContent: `${m} min`, 'aria-pressed': String(v.goal === m), onclick: e => { v.goal = m; mem.save(); [...e.currentTarget.parentNode.children].forEach(x => x.setAttribute('aria-pressed', String(x === e.currentTarget))); } }))),
      go, text('h3', 'Veilig rapen'), tips());
    if (v.rounds) box.append(text('p', `Al gedaan: ${v.rounds === 1 ? '1 rondje' : v.rounds + ' rondjes'} en ${pieces(v.pieces)} opgeraapt.`, 'uitleg na'));
  }
  async function create(b) {
    if (busy) return; busy = true;
    const label = b.querySelector('span:last-child'); label.textContent = 'Rondje maken…'; b.disabled = true;
    try {
      // Heb je bovenin een straat gezocht, dan begint het rondje daar. Anders op je eigen plek.
      const p = A.from?.name ? A.from : await A.locate(); await A.ready;
      if (!A.bins.length) return A.toast('Er zijn geen bakken geladen. Heb je internet?');
      if (!A.inArea(p)) return A.toast('Je bent buiten het gebied. Zoek op de kaart eerst een straat in Haarlem of omstreken.');
      await new Promise(ok => setTimeout(ok, 30));   // laat eerst de knoptekst zien
      options = plan(p, A.nearest(p, 'straat', 1e9).map(x => x.b), v.goal); pickNo = 0;
      if (!options.length) return A.toast('Hier staan te weinig prullenbakken voor een rondje. Kies meer tijd of een andere plek.');
      use(p, v.goal); if (isOpen()) { A.render(); $('view').scrollTop = 0; }
    } catch (e) { A.toast(e.message); }
    finally { busy = false; if (b.isConnected) { b.disabled = false; label.textContent = 'Maak mijn rondje'; } }
  }
  function use(p, goal) { run = { goal, start: { lat: p.lat, lon: p.lon, ...(p.name ? { name: p.name } : {}) }, stops: options[pickNo].stops, done: [], skip: [], n: 0, at: 0 }; save(); draw(); }
  function toMap() { A.go('kaart'); A.home(); A.show(path(), 17); }
  // Gebruikt de gewone wijzer van de app. De tik moet direct doorgaan, anders vraagt een iPhone niet om het kompas.
  function walkTo(b) {
    begin(); A.go('kaart'); A.choose(b);
    if (A.startGuide) A.startGuide(b); else $('card').querySelector('.kaartje .hoofd')?.click();
  }
  function mark(b, list) { begin(); if (!run.done.includes(b.id) && !run.skip.includes(b.id)) run[list].push(b.id); save(); draw(); }
  function counter() {
    return el('div', { className: 'rondje-teller' }, round('Eén stuk minder', 'min', () => count(-1)),
      el('div', { 'aria-live': 'polite' }, el('b', { className: 'rondje-n', textContent: run.n }), text('span', 'opgeraapt')), round('Eén stuk erbij', 'plus', () => count(1)));
  }
  function route(box) {
    const t = total(), l = left(), next = l[0], h = handled();
    if (!run.at) {
      box.append(el('div', { className: 'cijfers' }, [[about(t.min), 'schatting'], [`± ${PB.formatDistance(t.m)}`, 'lopen'], [run.stops.length, 'bakken']].map(([a, b]) => el('div', {}, text('b', String(a)), text('span', b)))));
      if (t.min < run.goal * .8) box.append(text('p', `Hier staan weinig bakken. Dit rondje is korter dan ${run.goal} minuten.`, 'let'));
      else if (t.min > run.goal * 1.2) box.append(text('p', `De bakken staan hier ver uit elkaar. Dit rondje duurt langer dan ${run.goal} minuten.`, 'let'));
      box.append(btn('Start rondje', 'gaan', () => { begin(); A.render(); $('view').scrollTop = 0; }, 'hoofd'),
        el('div', { className: 'rij' }, btn('Bekijk kaart', 'kaart', toMap), options.length > 1 ? btn('Ander rondje', 'rondje', () => { pickNo = (pickNo + 1) % options.length; use(run.start, run.goal); again(); }) : btn('Andere tijd', 'terug', drop)));
    } else {
      box.append(text('p', `${h} van ${run.stops.length} stops gehad`, 'rondje-stand'), el('progress', { max: run.stops.length, value: h, 'aria-label': 'Voortgang' }), counter());
      if (next) box.append(el('div', { className: 'rondje-nu' }, text('h3', `Nu: stop ${number(next)}`), btn(`Loop naar stop ${number(next)}`, 'gaan', () => walkTo(next), 'hoofd'),
        el('div', { className: 'rij' }, btn('Klaar', 'check', () => { mark(next, 'done'); again(); }), btn('Overslaan', 'volgende', () => { mark(next, 'skip'); again(); }))));
      else box.append(el('div', { className: 'rondje-nu' }, text('h3', 'Alle stops gehad!'), btn('Rondje afronden', 'check', finish, 'hoofd'), run.start ? el('div', { className: 'rij een' }, A.link('Loop terug naar start', 'kaart', A.mapsUrl(run.start))) : text('p', 'Loop nu terug naar waar je begon.', 'uitleg na')));
      box.append(el('div', { className: 'rij een' }, btn('Bekijk op de kaart', 'kaart', toMap)));
    }
    let from = run.start;
    box.append(text('h3', 'Je stops'), el('ol', { className: 'lijst' }, run.stops.map((b, i) => {
      const m = from && leg(from, b), way = from && PB.wind(PB.bearing(from, b)), done = run.done.includes(b.id), skip = run.skip.includes(b.id); from = b;
      return el('li', { className: 'item' + (done || skip ? ' klaar' : '') }, el('span', { className: 'nr' }, done ? ic('check') : String(i + 1)),
        el('span', { className: 't' }, text('b', `Stop ${i + 1}`), text('small', done ? 'Klaar' : skip ? 'Overgeslagen' : way ? `${about(m / SPEED)} naar het ${way}` : 'De eerste bak')),
        el('button', { type: 'button', className: 'rondje-loop', 'aria-label': `Loop naar stop ${i + 1}`, onclick: () => walkTo(b) }, 'Loop'));
    }), el('li', { className: 'item' }, el('span', { className: 'nr' }, ic('plek')), el('span', { className: 't' }, text('b', 'Terug bij start'), text('small', run.start ? `${about(leg(from, run.start) / SPEED)}${run.start.name ? ', ' + run.start.name : ''}` : 'Waar je begon')))));
    box.append(text('p', 'Tijden zijn schattingen. We rekenen met rechte lijnen, dus water of een hek kan het langer maken. Volg altijd de straat.', 'uitleg na'));
    if (run.at) box.append(btn('Stop rondje', 'kruis', finish)); else box.append(options.length > 1 ? btn('Andere tijd', 'terug', drop) : '', text('h3', 'Veilig rapen'), tips());
  }
  function drop() { run = null; save(); draw(); if (isOpen()) { A.render(); $('view').scrollTop = 0; } }
  function finish() {
    summary = { n: run.n, bins: run.done.length, min: Math.max(1, Math.round((Date.now() - run.at) / 60000)) };
    if (summary.n || summary.bins) { v.rounds++; v.pieces += summary.n; } else summary = null;
    run = null; save(); draw(); A.render(); $('view').scrollTop = 0;
    if (!summary) A.toast('Rondje gestopt.');
  }
  function finished(box) {
    const s = summary, bakken = s.bins === 1 ? '1 prullenbak' : `${s.bins} prullenbakken`;
    box.append(el('div', { className: 'rondje-klaar' }, ic('check'), text('h3', 'Goed gedaan!'), text('p', s.n ? 'De buurt is weer wat schoner.' : 'Lekker gelopen.')),
      el('div', { className: 'cijfers' }, [[s.n, 'opgeraapt'], [s.bins, 'bakken'], [s.min, s.min === 1 ? 'minuut' : 'minuten']].map(([a, b]) => el('div', {}, text('b', String(a)), text('span', b)))),
      btn('Deel je rondje', 'deel', () => A.send(`Ik liep een opruimrondje: ${pieces(s.n)} afval opgeraapt, ${bakken} in ${s.min} min. Loop jij ook een rondje?`, location.origin + location.pathname), 'hoofd'),
      el('div', { className: 'rij een' }, btn('Nieuw rondje', 'rondje', () => { summary = null; A.render(); $('view').scrollTop = 0; })), text('p', 'Was nu je handen.', 'uitleg na'));
  }

  // ---------- aansluiten op de app ----------
  A.addMore(5, () => [text('h3', 'Opruimen'), el('ul', { className: 'lijst' }, A.action('rondje', 'Opruimrondje', run ? 'Ga verder met je rondje' : 'Loop een rondje en raap afval op', open))]);
  A.addCard(1, b => run && run.stops.includes(b) ? el('button', { type: 'button', className: 'rondje-terug', onclick: open }, ic('rondje'), text('span', `Stop ${number(b)} van je rondje`), text('b', 'Lijst')) : null);
  A.on('thrown', b => { if (!run || !run.stops.includes(b)) return; run.skip = run.skip.filter(x => x !== b.id); mark(b, 'done'); open(); });
  A.on('theme', draw);
  // Teller ook in de wijzer, zodat je onderweg kunt tellen.
  new MutationObserver(() => {
    const top = $('guide').querySelector('.boven');
    if (run && top && run.stops.includes(A.chosen) && !top.querySelector('.rondje-plus')) { top.firstChild.textContent = `Stop ${number(A.chosen)}`; top.insertBefore(plusButton(), top.lastChild); }
  }).observe($('guide'), { childList: true });
  // Pagina opnieuw geopend? Ga verder met het rondje van vandaag.
  A.ready.then(() => {
    const o = v.now; if (!o || run) return;
    const ids = x => Array.isArray(x) ? x : [], stops = ids(o.stops).map(id => A.bins.find(b => b.id === id)).filter(Boolean);
    if (!o.at || Date.now() - o.at > 6 * 3600e3 || stops.length < 1) { v.now = null; return mem.save(); }
    run = { goal: o.goal, start: Number.isFinite(o.start?.lat) && Number.isFinite(o.start?.lon) ? o.start : null, stops, done: ids(o.done).filter(id => stops.some(b => b.id === id)), skip: ids(o.skip).filter(id => stops.some(b => b.id === id)), n: Number.isFinite(o.n) ? o.n : 0, at: o.at };
    draw(); if (A.tab === 'meer') A.render();
  });
})(globalThis);
