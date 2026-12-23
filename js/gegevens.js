// De gegevens voor heel Nederland. data/index.json zegt hoeveel er in elk vakje staat; data/v/<vakje>.json halen we pas op als je daar kijkt.
(function (root) {
  'use strict';
  const { TEL, vakRand, vakVan, distance } = PB, NR = Object.fromEntries(TEL.map((t, i) => [t, i])), KEY = 'pb_x_eigen', MAX = 60;
  const cells = new Map(), busy = new Map(), hooks = [];   // vakje -> { bins, places }
  let spots = [], votes = new Map(), reports = new Map(), marked = [], shareKey = '', shareTurn = 0;
  let index = null, bins = [], places = [], own = [], turn = 0, rects = [];
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(o)) own = o.filter(x => x && Number.isFinite(x.lat) && Number.isFinite(x.lon) && /^eigen\/\d+$/.test(x.id) && (x.type === 'wc' || PB.TYPES[x.type] || x.type === 'hond')); } catch { /* geen opslag */ }
  const get = url => fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(20000) }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  const okPlace = r => Array.isArray(r) && Number.isFinite(r[0]) && Number.isFinite(r[1]) && typeof r[2] === 'string' && typeof r[3] === 'string';
  const toPlace = r => ({ lat: r[0], lon: r[1], types: r[2].split(',').filter(t => t in NR), id: r[3], i: r[4] || {} });

  // Per vakje een vaste lijst per soort. Zolang er niets verandert, blijft het dezelfde lijst en hoeft de kaart niets te doen.
  function parts(keys, name, place, test) {
    const out = []; let ownPart = ownParts.get(name);
    for (const k of keys) { const c = cells.get(k); if (!c) continue; let l = c.f.get(name); if (!l) { l = (place ? c.places : c.bins).filter(x => !x.gone && test(x)); if (c.f.size > 12) c.f.clear(); c.f.set(name, l); } if (l.length) out.push(l); }
    if (!ownPart) { ownPart = (place ? places : bins).filter(x => (place ? x.i.eigen || x.mens : x.source === 'eigen' || x.mens) && !x.gone && test(x)); ownParts.set(name, ownPart); }
    if (ownPart.length) out.push(ownPart); return out;
  }
  const countCache = new Map(), ownParts = new Map();
  function rebuild() {
    ownParts.clear();
    bins = []; places = []; for (const c of cells.values()) { bins.push(...c.bins); places.push(...c.places); }
    // Wat je zelf toevoegde, zie je tot dezelfde bak of wc op de echte kaart staat.
    const free = (list, o, t) => !list.some(b => Math.abs(b.lat - o.lat) < .0003 && b.types.includes(t) && distance(b, o) < 25);
    for (const o of own) {
      const dog = o.type === 'hond', t = dog ? 'straat' : o.type;
      if (t === 'wc') { if (free(places, o, t)) places.push({ lat: o.lat, lon: o.lon, types: ['wc'], id: o.id, i: { eigen: 1 } }); }
      else if (free(bins, o, t)) bins.push({ lat: o.lat, lon: o.lon, types: [t], id: o.id, restricted: false, dog, source: 'eigen', old: false, year: 0 });
    }
    for (const s of spots) {
      const dog = s.type === 'hond', t = dog ? 'straat' : s.type, base = { lat: s.lat, lon: s.lon, types: [t], id: 'mens/' + s.id, mens: { pending: !s.ok, mine: !!s.mine } };
      if (t === 'wc') places.push({ ...base, i: {} }); else bins.push({ ...base, restricted: false, dog, source: 'mens', old: false, year: 0 });
    }
    // Zeggen twee mensen meer "weg" dan "staat er nog", of zei jij het zelf, dan verdwijnt hij van de kaart.
    for (const x of marked) { delete x.seen; delete x.gone; delete x.meld; } marked = [];
    if (votes.size) for (const l of [bins, places]) for (const x of l) { const v = votes.get(x.id); if (v) { x.seen = { er: +v.er || 0, weg: +v.weg || 0, on: v.on, mine: v.mine }; x.gone = v.mine === 'weg' || v.mine !== 'er' && x.seen.weg - x.seen.er >= (x.mens?.pending ? 1 : 2); marked.push(x); } }
    if (reports.size) for (const l of [bins, places]) for (const x of l) { const r = reports.get(x.id); if (r) { x.meld = { vol: +r.vol || 0, kapot: +r.kapot || 0, on: r.on, mine: r.mine }; marked.push(x); } }
    hooks.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  }
  function one(k) {
    if (cells.has(k)) { cells.get(k).at = ++turn; return true; }
    if (!busy.has(k)) busy.set(k, get(`data/v/${k}.json`).then(d => { cells.set(k, { bins: PB.clean(d.b).map(PB.unpack), places: (Array.isArray(d.p) ? d.p : []).filter(okPlace).map(toPlace), f: new Map(), at: ++turn }); return true; }, () => false).finally(() => busy.delete(k)));
    return busy.get(k);
  }
  // Haalt vakjes op die er nog niet zijn. Geeft false als er een niet lukte (geen internet).
  async function need(keys) {
    if (!index) return false;
    keys = keys.filter(k => index.cells[k]); root.PBMens?.load(keys); const fresh = keys.some(k => !cells.has(k)); if (!fresh) { keys.forEach(one); return true; }
    const done = await Promise.all(keys.map(one));
    if (cells.size > MAX) for (const [k] of [...cells].sort((a, b) => a[1].at - b[1].at).slice(0, cells.size - MAX)) if (!keys.includes(k)) cells.delete(k);
    rebuild(); return done.every(Boolean);
  }
  const gap = (p, r) => distance(p, { lat: Math.min(Math.max(p.lat, r.south), r.north), lon: Math.min(Math.max(p.lon, r.west), r.east) });
  const inView = b => rects.filter(([, r]) => r.south < b.north && r.north > b.south && r.west < b.east && r.east > b.west).map(x => x[0]);
  const within = (p, m) => rects.filter(([, r]) => gap(p, r) <= m).map(x => x[0]);
  const fitsBin = (b, t) => t === 'hond' ? b.dog : !b.dog && !b.restricted && (t === 'alles' || b.types.includes(t));
  // Zorgt dat de n dichtstbijzijnde van een soort geladen zijn. Stopt pas als niets in een ander vakje nog dichterbij kan zijn.
  async function near(p, kind, n = 12, test) {
    if (!index) return false;
    // Even wachten op nieuwe plekken van gebruikers, maar nooit lang.
    if (root.PBMens) await Promise.race([PBMens.load(within(p, 3000)), new Promise(ok => setTimeout(ok, 1500))]);
    const i = NR[kind], isPlace = i >= NR.wc, t = kind === 'wcvrij' ? 'wc' : kind, far = rects.filter(([k]) => index.cells[k][i]).map(([k, r]) => [k, gap(p, r)]).sort((a, b) => a[1] - b[1]);
    const good = x => !x.gone && (isPlace ? x.types.includes(t) && (kind !== 'wcvrij' || x.i.a !== 'customers') : fitsBin(x, t)) && (!test || test(x));
    let ok = true;
    for (let from = 0; from < Math.min(far.length, 60);) {
      let to = from + 1; while (to < far.length && to - from < 4 && (to - from < 2 || far[to][1] < 2000)) to++;
      if (!await need(far.slice(from, to).map(x => x[0]))) ok = false;
      from = to;
      const d = (isPlace ? places : bins).filter(good).map(x => distance(p, x)).sort((a, b) => a - b);
      if (d.length && !ok || from >= far.length || d.length >= n && d[n - 1] <= far[from][1] || d.length && far[from][1] > 40000) break;
    }
    return ok;
  }
  // Mislukt het overzicht, dan mag de app het later nog eens vragen.
  let ready; const start = () => ready = (root.PBIndex || get('data/index.json')).then(d => {
    if (!d || !d.cells || typeof d.cells !== 'object' || !Array.isArray(d.total) || !Object.keys(d.cells).length) throw new Error('lege lijst');
    index = d; rects = Object.keys(d.cells).filter(k => /^\d+_\d+$/.test(k)).map(k => [k, vakRand(k)]); if (own.length) rebuild(); return true;
  }).catch(() => false).finally(() => { root.PBIndex = null; });
  start();
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(own)); } catch { /* vol of uit */ } rebuild(); };
  root.PBLijst = {
    get turn() { return shareTurn; },
    get ready() { return ready; }, start, need, near, inView, within, cellOf: vakVan, on: f => hooks.push(f),
    get bins() { return bins; }, get places() { return places; }, get index() { return index; },
    total: t => index?.total[NR[t]] || 0,
    // Aantal per vakje, voor het overzicht als je ver uitzoomt.
    counts(t) {
      if (!index) return []; if (!countCache.has(t)) countCache.set(t, rects.map(([k, r]) => ({ lat: (r.south + r.north) / 2, lon: (r.west + r.east) / 2, n: index.cells[k][NR[t]] })).filter(x => x.n)); return countCache.get(t);
    },
    share(s, v, m = new Map()) { const k = JSON.stringify([s, [...v.values()], [...m.values()]]); if (k === shareKey) return; shareKey = k; shareTurn++; spots = s; votes = v; reports = m; for (const c of cells.values()) c.f.clear(); rebuild(); },
    parts, has: k => cells.has(k),
    add(o) { if (own.some(x => x.type === o.type && distance(x, o) < 10)) return false; own.push({ lat: +o.lat.toFixed(6), lon: +o.lon.toFixed(6), type: o.type, id: 'eigen/' + Date.now() }); store(); return true; },
    remove(id) { own = own.filter(x => x.id !== id); store(); }
  };
})(globalThis);
