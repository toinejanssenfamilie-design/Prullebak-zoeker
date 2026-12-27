// De toiletten en watertappunten. Er zijn meer dan honderdduizend, dus de app haalt alleen op wat je nodig hebt:
// data/gebied.json  per hok van 5 bij 5 vakjes hoeveel er zijn, en in welke vakjes (25 bits). Dit is klein en laadt altijd.
// data/t/<blok>.json  het aantal per vakje, alleen voor het stuk kaart dat je van ver bekijkt.
// data/v/<vakje>.json  de plekken zelf, pas als je daar kijkt.
(function (root) {
  'use strict';
  const { TEL, vakRand, vakVan, hokVan, blokVan, bitVan, distance } = PB, NR = Object.fromEntries(TEL.map((t, i) => [t, i])), MAX = 60;
  const cells = new Map(), busy = new Map(), hooks = [];   // vakje -> { bins }
  let deel = { spots: [], votes: new Map(), reports: new Map(), sterren: new Map(), infos: new Map(), dicht: new Map() }, marked = [], shareKey = '', shareTurn = 0;
  let index = null, bins = [], turn = 0, hokken = [];
  const get = url => fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(20000) }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });

  // Per vakje een vaste lijst per soort. Zolang er niets verandert, blijft het dezelfde lijst en hoeft de kaart niets te doen.
  function parts(keys, name, test) {
    const out = []; let ownPart = ownParts.get(name);
    for (const k of keys) { const c = cells.get(k); if (!c) continue; let l = c.f.get(name); if (!l) { l = c.bins.filter(x => !x.gone && test(x)); if (c.f.size > 12) c.f.clear(); c.f.set(name, l); } if (l.length) out.push(l); }
    if (!ownPart) { ownPart = bins.filter(x => x.mens && !x.gone && test(x)); ownParts.set(name, ownPart); }
    if (ownPart.length) out.push(ownPart); return out;
  }
  const countCache = new Map(), ownParts = new Map(), blokken = new Map(), blokBezig = new Set();
  // Wat bezoekers invulden, gebruiken we alleen waar de officiële lijst niets zegt.
  function vulAan(x, m) {
    const i = { ...x.basis }, van = [];
    const mag = k => m.baas === true || !k, bij = k => { if (!m.baas) van.push(k); };   // de baas mag ook verbeteren wat onze bronnen zeggen
    if (m.voor && mag(i.x)) { i.x = m.voor; bij('x'); }
    if (Number.isInteger(m.prijs) && mag(i.f || i.c)) { i.f = m.prijs ? 'yes' : 'no'; delete i.c; if (m.prijs) i.c = (m.prijs / 100).toFixed(2); bij('f'); }
    if (m.open && mag(i.h)) { i.h = m.open; bij('h'); }
    x.i = i; x.van = van; x.aanvul = { n: +m.n || 0, mijn: m.mijn || null, rij: m };
  }
  function rebuild() {
    ownParts.clear(); bins = []; for (const c of cells.values()) bins.push(...c.bins);
    for (const s of deel.spots) bins.push({ lat: s.lat, lon: s.lon, types: [s.type], id: 'mens/' + s.id, mens: { pending: !s.ok, mine: !!s.mine }, i: {}, restricted: false, source: 'mens', old: false, year: 0 });
    for (const x of marked) { delete x.seen; delete x.gone; delete x.verborgen; delete x.meld; delete x.ster; delete x.van; delete x.aanvul; x.i = x.basis; } marked = [];
    // Zeggen twee mensen meer "weg" dan "is er nog", of zei jij het zelf, dan verdwijnt hij van de kaart.
    const { votes, reports, sterren, infos, dicht } = deel;
    if (votes.size || reports.size || sterren.size || infos.size || dicht.size) for (const x of bins) {
      const v = votes.get(x.id), r = reports.get(x.id), s = sterren.get(x.id), m = infos.get(x.id), h = dicht.has(x.id); if (!v && !r && !s && !m && !h) continue;
      x.basis ??= x.i; marked.push(x);
      if (v) { x.seen = { er: +v.er || 0, weg: +v.weg || 0, on: v.on, mine: v.mine }; x.gone = v.mine === 'weg' || v.mine !== 'er' && x.seen.weg - x.seen.er >= (x.mens?.pending ? 1 : 2); }
      if (r) x.meld = { kapot: (+r.kapot || 0) + (+r.vol || 0), on: r.on, mine: r.mine };
      if (s) x.ster = { g: +s.g || 0, n: +s.n || 0, mijn: +s.mijn || 0 };
      if (m) vulAan(x, m);
      if (h) x.gone = x.verborgen = true;   // de eigenaar heeft hem voor iedereen verborgen
    }
    hooks.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  }
  function one(k) {
    if (cells.has(k)) { cells.get(k).at = ++turn; return true; }
    if (!busy.has(k)) busy.set(k, get(`data/v/${k}.json`).then(d => { cells.set(k, { bins: PB.clean(d.p).map(PB.open), f: new Map(), at: ++turn }); return true; }, () => false).finally(() => busy.delete(k)));
    return busy.get(k);
  }
  // Haalt vakjes op die er nog niet zijn. Geeft false als er een niet lukte (geen internet).
  async function need(keys) {
    if (!index) return false;
    root.PBMens?.load(keys); keys = keys.filter(k => heeft(k)); const fresh = keys.some(k => !cells.has(k)); if (!fresh) { keys.forEach(one); return true; }
    const done = await Promise.all(keys.map(one));
    if (cells.size > MAX) for (const [k] of [...cells].sort((a, b) => a[1].at - b[1].at).slice(0, cells.size - MAX)) if (!keys.includes(k)) cells.delete(k);
    rebuild(); return done.every(Boolean);
  }
  const gap = (p, r) => distance(p, { lat: Math.min(Math.max(p.lat, r.south), r.north), lon: Math.min(Math.max(p.lon, r.west), r.east) });
  const heeft = (k, water) => { const h = index.hok[hokVan(k)]; return !!h && !!((water === undefined ? h[3] | h[4] : h[water ? 4 : 3]) >> bitVan(k) & 1); };
  const vakjes = (hk, bits) => { const [y, x] = hk.split('_').map(n => n * 5), uit = []; for (let i = 0; i < 25; i++) if (bits >> i & 1) uit.push(`${y + (i / 5 | 0)}_${x + i % 5}`); return uit; };
  // Van ver bekeken kijken we alleen naar wat al geladen is, want dan staan er aantallen op de kaart.
  // Alle vakjes in een gebied, ook waar onze lijst leeg is: daar kan iemand zelf iets hebben toegevoegd.
  function inView(b) {
    const [y0, x0] = vakVan({ lat: b.south, lon: b.west }).split('_').map(Number), [y1, x1] = vakVan({ lat: b.north, lon: b.east }).split('_').map(Number), uit = [];
    if ((y1 - y0 + 1) * (x1 - x0 + 1) > 150) return [...cells.keys()].filter(k => { const [y, x] = k.split('_').map(Number); return y >= y0 && y <= y1 && x >= x0 && x <= x1; });
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) uit.push(`${y}_${x}`); return uit;
  }
  const within = (p, m) => { const y = m / 111195, x = y / Math.cos(p.lat * Math.PI / 180); return inView({ south: p.lat - y, north: p.lat + y, west: p.lon - x, east: p.lon + x }).filter(k => gap(p, vakRand(k)) <= m); };
  // Zorgt dat de n dichtstbijzijnde van een soort geladen zijn. Stopt pas als niets in een ander vakje nog dichterbij kan zijn.
  async function near(p, kind, n = 12, test) {
    if (!index) return false;
    // Even wachten op nieuwe plekken van gebruikers, maar nooit lang.
    if (root.PBMens) await Promise.race([PBMens.load(within(p, 3000)), new Promise(ok => setTimeout(ok, 400))]);
    const i = NR[kind], t = kind === 'wcvrij' ? 'wc' : kind, far = [];
    // Eerst de hokken op afstand, dan pas de vakjes daarin: zo kijken we nooit naar alle vakjes van alle landen.
    const om = hokken.filter(h => h.n[i]).map(h => [h, gap(p, h.r)]).sort((a, b) => a[1] - b[1]);
    for (let j = 0, zeker = 0; j < om.length && zeker < 60; j++) {
      for (const k of vakjes(om[j][0].k, om[j][0].n[t === 'water' ? 4 : 3])) far.push([k, gap(p, vakRand(k))]);
      const grens = om[j + 1]?.[1] ?? Infinity; if (far.length >= 60) zeker = far.filter(x => x[1] <= grens).length;
    }
    far.sort((a, b) => a[1] - b[1]);
    const good = x => !x.gone && x.types.includes(t) && (kind !== 'wcvrij' || !x.restricted) && (!test || test(x));
    let ok = true;
    for (let from = 0; from < Math.min(far.length, 60);) {
      let to = from + 1; while (to < far.length && to - from < 4 && (to - from < 2 || far[to][1] < 2000)) to++;
      if (!await need(far.slice(from, to).map(x => x[0]))) ok = false;
      from = to;
      const d = bins.filter(good).map(x => distance(p, x)).sort((a, b) => a - b);
      if (d.length && !ok || from >= far.length || d.length >= n && d[n - 1] <= far[from][1] || d.length && far[from][1] > 40000) break;
    }
    return ok;
  }
  // Mislukt het overzicht, dan mag de app het later nog eens vragen.
  let ready; const start = () => ready = (root.PBIndex || get('data/gebied.json')).then(d => {
    if (!d || !d.hok || typeof d.hok !== 'object' || !Array.isArray(d.total) || d.tel?.join() !== TEL.join()) throw new Error('lege lijst');
    const goed = Object.entries(d.hok).filter(([k, n]) => /^\d+_-?\d+$/.test(k) && Array.isArray(n) && n.length === 5 && n.every(x => Number.isInteger(x) && x >= 0)); if (!goed.length) throw new Error('lege lijst');
    index = { ...d, hok: Object.fromEntries(goed) }; hokken = goed.map(([k, n]) => { const [y, x] = k.split('_').map(Number); return { k, n, r: { south: y / 4, north: (y + 1) / 4, west: x / 2.5, east: (x + 1) / 2.5 } }; }); countCache.clear(); return true;
  }).catch(() => false).finally(() => { root.PBIndex = null; });
  start();
  root.PBLijst = {
    get turn() { return shareTurn; },
    get ready() { return ready; }, start, need, near, inView, within, cellOf: vakVan, on: f => hooks.push(f),
    get bins() { return bins; }, get index() { return index; },
    total: t => index?.total[NR[t]] || 0,
    // Aantallen voor het overzicht als je ver uitzoomt: per hok, of per vakje waar je dichterbij hebt gekeken. Blijft dezelfde lijst zolang er niets bij komt.
    counts(t) {
      if (!index) return []; const i = NR[t];
      if (!countCache.has(t)) countCache.set(t, hokken.flatMap(({ k, n }) => {
        if (!n[i]) return []; const b = blokken.get(blokVan(k.split('_').map(x => x * 5).join('_')));
        if (b) return (b[k] || []).map(([vak, c]) => { const r = vakRand(vak); return { lat: (r.south + r.north) / 2, lon: (r.west + r.east) / 2, n: c[i] }; }).filter(x => x.n);
        const v = vakjes(k, n[i === 2 ? 4 : 3]).map(vakRand), g = f => v.reduce((a, r) => a + f(r), 0) / v.length / 2;   // het midden van de vakjes waar iets staat
        return [{ lat: g(r => r.south + r.north), lon: g(r => r.west + r.east), n: n[i] }];
      })); return countCache.get(t);
    },
    // Haalt voor een gebied de aantallen per vakje op. Lukt het niet, dan blijven de aantallen per hok staan.
    async fijner(b) {
      if (!index) return; const [y0, x0] = blokVan(vakVan({ lat: b.south, lon: b.west })).split('_').map(Number), [y1, x1] = blokVan(vakVan({ lat: b.north, lon: b.east })).split('_').map(Number), er = new Set(hokken.map(h => blokVan(h.k.split('_').map(x => x * 5).join('_')))), uit = [];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = `${y}_${x}`; if (er.has(k) && !blokken.has(k) && !blokBezig.has(k)) uit.push(k); }
      if (!uit.length || uit.length > 40) return; uit.forEach(k => blokBezig.add(k));
      const klaar = await Promise.all(uit.map(k => get(`data/t/${k}.json`).then(d => {
        const per = {}; for (const [vak, c] of Object.entries(d.cells)) if (/^\d+_-?\d+$/.test(vak) && Array.isArray(c) && c.every(Number.isInteger)) (per[hokVan(vak)] ||= []).push([vak, c]); blokken.set(k, per); return true;
      }, () => false).finally(() => blokBezig.delete(k))));
      if (klaar.some(Boolean)) { countCache.clear(); hooks.forEach(f => { try { f(); } catch (e) { console.error(e); } }); }
    },
    share(d) { const k = JSON.stringify([d.spots, ...['votes', 'reports', 'sterren', 'infos', 'dicht'].map(n => [...d[n].values()])]); if (k === shareKey) return; shareKey = k; shareTurn++; deel = d; for (const c of cells.values()) c.f.clear(); rebuild(); },
    parts, has: k => cells.has(k)
  };
})(globalThis);
