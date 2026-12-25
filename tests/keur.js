// Algemene keuring van het scherm dat nu open is. Kent geen kaartbibliotheek en geen losse functies.
// Geeft een lijst fouten terug. Aangeroepen door hulp.py (keur).
(o) => {
  const W = o.w, H = o.h, uit = [], top = o.boven || 0, onder = o.onder || 0;
  const map = document.getElementById('map');
  const fout = (soort, e, extra = '') => { if (uit.filter(x => x.startsWith(soort)).length < 6) uit.push(`${soort}: "${naam(e)}" ${extra}`.trim()); };
  const naam = e => ((e.getAttribute('aria-label') || e.innerText || e.placeholder || e.id || (typeof e.className === 'string' && e.className) || '') + ` <${e.tagName.toLowerCase()}>`).trim().replace(/\s+/g, ' ').slice(0, 60);
  const cs = e => getComputedStyle(e);
  const zicht = e => { if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false; const r = e.getBoundingClientRect(); return r.width > 1.5 && r.height > 1.5; };
  const inMap = e => map && e !== map && map.contains(e);
  const ouders = function* (e) { for (let p = e.parentElement; p; p = p.parentElement) yield p; };
  const paginaScrolt = cs(document.body).position !== 'fixed' && document.scrollingElement.scrollHeight > innerHeight + 1;
  const scrolt = (e, as) => { for (const p of ouders(e)) { if (p === document.body || p === document.documentElement) break; const s = cs(p); if (as === 'y' ? /auto|scroll/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1 : /auto|scroll/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1) return p; } return null; };
  const rijtje = p => p.clientHeight < Math.max(170, H * .4) || / ?(x|inline|both)/.test(cs(p).scrollSnapType);   // zijwaarts schuiven mag alleen in een lage rij, zoals de soorten, of in kaartjes die vastklikken
  const alles = [...document.body.querySelectorAll('*')].filter(e => !e.closest('svg') && !inMap(e) && !/^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(e.tagName) && zicht(e));

  // 1. niets steekt opzij uit
  if (innerWidth > W + 1) uit.push(`opzij: pagina is ${innerWidth} breed op een scherm van ${W}`);
  for (const e of alles) {
    if (/auto|scroll/.test(cs(e).overflowX) && e.scrollWidth > e.clientWidth + 1 && !rijtje(e) && !/^(TEXTAREA|PRE)$/.test(e.tagName)) fout('opzij', e, `inhoud ${e.scrollWidth} in ${e.clientWidth}`);
    const r = e.getBoundingClientRect(), p = scrolt(e, 'x');
    if ((r.right > W + 1 || r.left < -1) && !(p && rijtje(p))) fout('opzij', e, `van ${Math.round(r.left)} tot ${Math.round(r.right)}`);
  }

  // op een breed scherm staat alles netjes in het midden
  if (W > 900) for (const e of document.querySelectorAll('.view:not([hidden])>*')) { const r = e.getBoundingClientRect(); if (zicht(e) && Math.abs(r.left + r.right - e.parentElement.clientWidth) > 24) fout('scheef', e, `van ${Math.round(r.left)} tot ${Math.round(r.right)}`); }

  // 2. alles waar je op tikt
  const DOEL = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=switch],[role=checkbox],[role=radio],[role=link],[role=menuitem]';
  const inTekst = e => e.tagName === 'A' && cs(e).display === 'inline' && [...e.parentElement.childNodes].some(n => n.nodeType === 3 && n.data.trim().length > 1);
  const doelen = alles.filter(e => e.matches(DOEL) && !e.closest('[inert]') && !(e.disabled && e.tagName === 'INPUT'));
  for (const e of doelen) {
    const vak = /^(checkbox|radio|file|range|color)$/.test(e.type || '') && e.closest('label') || e, r = vak.getBoundingClientRect();
    if (!inTekst(e) && (r.width < 43.5 || r.height < 43.5)) fout('te klein', e, `${Math.round(r.width)}x${Math.round(r.height)}`);
    if (!(e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.innerText?.trim() || e.title || e.placeholder || e.labels?.length || e.querySelector('img[alt]:not([alt=""])'))) fout('zonder naam', e);
    // tekst past in de knop
    if (!/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)) {
      const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n, af = false;
      while ((n = tw.nextNode()) && !af) {
        if (!n.data.trim() || !zicht(n.parentElement)) continue;
        const g = document.createRange(); g.selectNodeContents(n);
        for (const q of g.getClientRects()) if (q.left < r.left - 1 || q.right > r.right + 1 || q.top < r.top - 3 || q.bottom > r.bottom + 3) af = true;
        for (let p = n.parentElement; p && e.contains(p); p = p.parentElement) if (cs(p).display !== 'inline' && cs(p).overflowX !== 'visible' && (p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 3)) af = true;
      }
      if (af || (cs(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1)) fout('tekst afgekapt', e);
    }
    // bereikbaar: op het scherm, of je kunt erheen scrollen
    const sy = scrolt(e, 'y') || (paginaScrolt && document.body), sx = scrolt(e, 'x');
    // niet onder iets anders. Een groot scherm of venster eroverheen mag.
    let bedekt = 0, door = null, achter = 0;
    [[.5, .5], [.2, .2], [.8, .2], [.2, .8], [.8, .8]].forEach(([a, b], i) => {
      const x = r.left + r.width * a, y = r.top + r.height * b; if (x < 0 || y < 0 || x >= W || y >= H) return;
      const c = document.elementFromPoint(x, y); if (!c || c === e || e.contains(c) || c.contains(e) || vak.contains(c)) return;
      if (sy && sy !== document.body) { const s = sy.getBoundingClientRect(); if (y < s.top + 1 || y > s.bottom - 1) return; }
      if (sx) { const s = sx.getBoundingClientRect(); if (x < s.left + 1 || x > s.right - 1) return; }
      for (let p = c; p && !p.contains(e); p = p.parentElement) {
        const q = p.getBoundingClientRect(), s = cs(p).position;
        if (p.matches('dialog,[role=dialog],[role=alertdialog],[aria-modal=true]') || q.width * q.height > W * H * .5 || ((s === 'sticky' || s === 'fixed') && sy)) { achter++; return; }
      }
      bedekt += i ? 1 : 2; door = c;
    });
    if (!sy && !achter && (r.top < -1 || r.bottom > H + 1)) fout('buiten beeld', e, `van ${Math.round(r.top)} tot ${Math.round(r.bottom)} bij hoogte ${H}`);
    else if (!sy && !achter && (r.top < top - 1 || r.bottom > H - onder + 1)) fout('onder de schermrand van de iPhone', e, `van ${Math.round(r.top)} tot ${Math.round(r.bottom)}`);
    // een melding die je zelf kunt sluiten, mag even in de weg zitten: alleen een waarschuwing
    let melding = false; for (let p = door; p && !p.contains(e); p = p.parentElement) if (cs(p).position === 'fixed' && p.querySelector('button[aria-label^=Sluit]')) melding = true;
    if (bedekt >= 2) fout(melding ? 'LET OP melding ligt over' : 'bedekt', e, `door ${naam(door)}`);
  }

  // 3. inhoud
  const raar = /\bundefined\b|\bNaN\b|\[object |\bnull\b|Invalid Date|\$\{/.exec(document.body.innerText); if (raar) uit.push('rare tekst: ' + document.body.innerText.slice(Math.max(0, raar.index - 25), raar.index + 25).replace(/\s+/g, ' '));
  for (const s of document.querySelectorAll('svg')) if (!inMap(s) && s.checkVisibility() && (/undefined/.test(s.textContent) || !s.childElementCount)) { fout('leeg pictogram', s.closest('button,a,li,div') || s); }
  for (const i of alles) if (i.tagName === 'IMG' && i.complete && !i.naturalWidth && i.getAttribute('src')) fout('kapot plaatje', i, i.getAttribute('src').slice(0, 80));
  const ids = {}; for (const e of document.querySelectorAll('[id]')) if (!e.closest('svg') && !inMap(e)) ids[e.id] = (ids[e.id] || 0) + 1;
  for (const [k, n] of Object.entries(ids)) if (n > 1) uit.push(`dubbele id: ${k} (${n}x)`);

  // 4. leesbaar: tekst tegen de achtergrond. Onder 3:1 is fout.
  const rgb = s => { const m = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(s); return m && [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]]; };
  const lum = c => { const f = c.slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  for (const e of alles) {
    if (![...e.childNodes].some(n => n.nodeType === 3 && /[\p{L}\d]/u.test(n.data)) || e.closest(':disabled')) continue;
    const kl = rgb(cs(e).color); if (!kl || kl[3] < 1) continue;
    let lagen = [], ok = false;
    for (let p = e; p; p = p.parentElement) { const s = cs(p); if (s.backgroundImage !== 'none' || +s.opacity < 1) break; const c = rgb(s.backgroundColor); if (!c) break; if (c[3]) lagen.push(c); if (c[3] === 1) { ok = true; break; } }
    if (!ok) continue;
    const vlak = lagen.reverse().reduce((a, c) => a ? a.map((v, i) => i < 3 ? c[i] * c[3] + v * (1 - c[3]) : 1) : c, null), a = lum(kl), b = lum(vlak), v = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    if (v < 3) fout('slecht leesbaar', e, `contrast ${v.toFixed(1)}`);
  }
  return uit;
}
