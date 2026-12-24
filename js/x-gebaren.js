// Vegen, veren en teruggaan. Alles wat je kunt vegen, kan ook met een knop.
(function () {
  'use strict';
  const A = window.PBApp; if (!A) return;
  const $ = id => document.getElementById(id), { el } = A;
  const stage = $('stage'), bottom = $('bottom'), card = $('card'), view = $('view'), guide = $('guide');
  let plekKaart = el('div');   // het kaartje van een toilet; x-plekken.js maakt het straks
  const rustig = { get matches() { return PBKaart.rustig(); } };   // telefoon of eigen instelling
  const kaartje = () => card.querySelector('.kaartje');
  const melding = () => { const k = kaartje(); return k && A.chosen && !k.querySelector('.meet') ? k : null; };   // het scherm "Wat klopt er niet?"
  const pagina = () => view.hidden ? null : view.querySelector(':scope > .terug');
  const schuif = (as, n) => as === 'x' ? `translate3d(${n}px,0,0)` : `translate3d(0,${n}px,0)`;
  let stil = false;   // true: de browser toont zelf al een beweging

  // ---------- veer ----------
  // Rekent een gedempte veer uit, met de snelheid van je vinger (px per ms) als begin.
  function veer(e, as, van, naar, v = 0, demping = .82) {
    if (rustig.matches || stil || document.hidden || !e.animate) return null;
    const w = 21, wd = w * Math.sqrt(1 - demping * demping), a = van - naar, b = (v * 1000 + demping * w * a) / wd, frames = [];
    let t = 0;
    for (; t < .9; t += 1 / 60) {
      const kracht = Math.exp(-demping * w * t);
      frames.push({ transform: schuif(as, naar + kracht * (a * Math.cos(wd * t) + b * Math.sin(wd * t))) });
      if ((Math.abs(a) + Math.abs(b)) * kracht < .5) break;
    }
    frames.push({ transform: schuif(as, naar) });
    return e.animate(frames, { duration: Math.max(t * 1000, 16) });
  }
  // Laat iets dat al weg is nog netjes uit beeld schuiven. De app zelf is dan al verder.
  function spook(e, as, van, naar, v, daarna) {
    e.inert = true; e.setAttribute('aria-hidden', 'true'); e.style.transform = '';
    const klaar = () => { e.remove(); daarna?.(); }, anim = veer(e, as, van, naar, v, .96);
    if (!anim) return klaar();
    e.style.visibility = 'visible'; anim.onfinish = anim.oncancel = klaar;
  }

  // ---------- vorige en volgende ----------
  let rij = [], getoond = null, richting = 0, loslaten = null;
  function ga(stap) {
    const n = rij[rij.indexOf(A.chosen) + stap]; if (!n) return false;
    const p = A.from; richting = stap;
    A.choose(n, true); A.show(p ? [p, n] : [n], 17); return true;
  }
  A.blader = ga;   // de knoppen Vorige en Volgende op het kaartje
  A.on('choose', () => { rij = A.order; if (A.tab === 'kaart' && vorigeTab !== 'kaart') vandaan = vorigeTab; });

  // ---------- kaartje beweegt ----------
  const zwevers = [$('status'), $('locate')]; let hoogtes = [];
  const meetZwevers = () => zwevers.map(z => z.offsetParent ? z.offsetTop + bottom.offsetTop : null);
  function kaartVeranderd(weg) {
    const k = kaartje(), l = loslaten || { x: 0, y: 0, v: 0 }, nu = { k, bak: A.chosen, melding: !!melding() }, oud = getoond;
    if (k === oud?.k) return;
    if (!A.chosen) rij = [];
    if (A.tab === 'kaart' && guide.hidden) {
      const dicht = oud?.k && weg.includes(oud.k) && (!k || (oud.melding && !nu.melding)), blader = richting && k && oud?.k;
      if (dicht || blader) {
        const g = oud.k; g.classList.add('x-weg'); g.classList.remove('x-sleep');
        g.style.bottom = bottom.clientHeight - card.offsetTop - card.offsetHeight + 'px'; bottom.append(g);
        if (blader) spook(g, 'x', l.x, -richting * (innerWidth + 20), l.v); else spook(g, 'y', l.y, g.offsetHeight + 40, l.v);
      }
      if (blader) veer(k, 'x', richting * (innerWidth + 20) + l.x, 0, l.v);
      else if (!k) { if (oud?.k) veer(card, 'y', 90, 0); } else if (!oud?.k) veer(k, 'y', k.offsetHeight, 0); else if (nu.bak !== oud.bak || nu.melding !== oud.melding) veer(k, 'y', 26, 0);
      volgZwevers(l);
    }
    hoogtes = meetZwevers(); getoond = nu; richting = 0; loslaten = null;
  }
  // De losse knoppen schuiven mee als het kaartje hoger of lager wordt.
  function volgZwevers(l) {
    const h = meetZwevers();
    zwevers.forEach((z, i) => { z.style.transform = ''; if (h[i] != null && hoogtes[i] != null && (h[i] !== hoogtes[i] || l.y)) veer(z, 'y', hoogtes[i] + l.y - h[i], 0, l.y ? l.v : 0); });
  }
  // Het kaartje van een toilet beweegt net zo. Vorige en Volgende zitten daar in x-plekken.js; wij kijken welke knop het was.
  let plekRicht = 0, plekKlok, plekWas = null;
  const plekTik = e => { const b = e.target.closest('[data-blader]'); if (!b) return; plekRicht = +b.dataset.blader; clearTimeout(plekKlok); plekKlok = setTimeout(() => { plekRicht = 0; }, 2500); };
  function plekVeranderd(weg) {
    const oud = weg.find(n => n.matches('.kaartje')), k = plekKaart.querySelector('.kaartje'), l = loslaten || { x: 0, y: 0, v: 0 }, id = k && window.PBPlekken?.gekozen?.id, zelfde = k && id === plekWas;
    if (A.tab === 'kaart' && guide.hidden && !zelfde) {
      const blader = plekRicht && k && oud;
      if (oud && (!k || blader)) {
        oud.classList.add('x-weg'); oud.classList.remove('x-sleep'); oud.style.bottom = Math.max(12, bottom.clientHeight - plekKaart.offsetTop - plekKaart.offsetHeight) + 'px'; bottom.append(oud);
        if (blader) spook(oud, 'x', l.x, -plekRicht * (innerWidth + 20), l.v); else spook(oud, 'y', l.y, oud.offsetHeight + 40, l.v);
      }
      if (blader) veer(k, 'x', plekRicht * (innerWidth + 20) + l.x, 0, l.v); else if (k) veer(k, 'y', oud ? 26 : k.offsetHeight, 0);
      volgZwevers(l);
    }
    hoogtes = meetZwevers(); plekWas = id || null; loslaten = null; if (k) plekRicht = 0;
  }

  // ---------- schermen bewegen ----------
  const doek = el('div', { className: 'x-doek', 'aria-hidden': 'true' }); stage.append(doek);
  const rol = {}, volg = ['kaart', 'dichtbij', 'hulp', 'meer'];
  const plek = () => ({ tab: A.tab, titel: pagina()?.textContent || '', dicht: view.hidden });
  let hier = plek();
  view.addEventListener('scroll', () => { if (!view.hidden) rol[hier.tab + '|' + hier.titel] = view.scrollTop; }, { passive: true });
  function schermVeranderd(weg) {
    const oud = hier, nu = plek(), l = loslaten || { x: 0, v: 0 };
    if (oud.tab === nu.tab && oud.titel === nu.titel) return;
    hier = nu; loslaten = null; view.style.transform = ''; view.getAnimations?.().forEach(a => { a.onfinish = a.oncancel = null; a.cancel(); }); doek.classList.remove('aan');
    const oudeRol = rol[oud.tab + '|' + oud.titel] || 0; rol[oud.tab + '|' + oud.titel] = nu.titel ? oudeRol : 0;
    const opDoek = anim => { if (!anim) return; doek.classList.add('aan'); anim.onfinish = anim.oncancel = () => doek.classList.remove('aan'); };
    if (nu.titel && !oud.titel) {               // pagina open: van rechts
      const anim = veer(view, 'x', view.clientWidth, 0, 0, .96); if (!oud.dicht) opDoek(anim);
    } else if (oud.titel && !nu.titel && oud.tab === nu.tab) {   // pagina dicht: naar rechts
      if (!nu.dicht) view.scrollTop = rol[nu.tab + '|'] || 0;
      const g = el('div', { className: 'view x-weg-blad' }); g.append(...weg); stage.append(g); g.scrollTop = oudeRol;
      spook(g, 'x', l.x, stage.clientWidth + 30, l.v);
    } else if (rustig.matches || stil || !view.animate) return;
    else if (nu.dicht) doek.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out' });
    else {
      const kant = oud.dicht ? 'translate3d(0,22px,0)' : schuif('x', volg.indexOf(nu.tab) >= volg.indexOf(oud.tab) ? 30 : -30);
      const anim = view.animate([{ transform: kant }, { transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.2,.8,.2,1)' }); setTimeout(() => { if (anim.playState !== 'finished' && anim.playState !== 'idle') anim.finish(); }, 450);
      if (!oud.dicht) opDoek(anim);
    }
  }

  // ---------- vegen ----------
  const RAND = 36;   // zo ver van de linkerkant mag je beginnen om een pagina te sluiten
  const elastiek = n => Math.sign(n) * 60 * (1 - 1 / (Math.abs(n) / 110 + 1));
  const zelfVegen = (t, tot) => { for (; t && t !== tot; t = t.parentElement) if (t.matches('input,select,textarea,canvas,.leaflet-container') || (t.scrollWidth > t.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(t).overflowX))) return true; return false; };
  let sleep = null;

  function begin(e, soort, doel) {
    if (sleep) return eind(e, true);           // tweede vinger: stoppen
    if (e.touches.length !== 1 || zelfVegen(e.target, doel)) return;
    const t = e.touches[0], op = e.target;
    sleep = { soort, doel, op, id: t.identifier, x0: t.clientX, y0: t.clientY, as: '', basis: 0, n: 0, punten: [] };
    // Aan het aangeraakte deel zelf, want dat kan tijdens het vegen vervangen worden (nieuwe afstand).
    op.addEventListener('touchmove', beweeg, { passive: false }); op.addEventListener('touchend', eind); op.addEventListener('touchcancel', stop);
  }
  function beweeg(e) {
    const s = sleep; if (!s) return;
    const t = [...e.touches].find(x => x.identifier === s.id); if (!t) return;
    if (e.touches.length > 1) return eind(e, true);
    const dx = t.clientX - s.x0, dy = t.clientY - s.y0, ax = Math.abs(dx), ay = Math.abs(dy);
    if (!s.as) {
      if (Math.max(ax, ay) < 7) return;
      if (Math.max(ax, ay) < 16 && Math.max(ax, ay) < 1.3 * Math.min(ax, ay)) { if (e.cancelable && s.soort !== 'blad' && s.doel.scrollHeight <= s.doel.clientHeight + 1) e.preventDefault(); return; }   // schuin: nog even wachten
      s.as = ax > ay ? 'x' : 'y';
      const rolt = s.doel.scrollHeight > s.doel.clientHeight + 1;
      if (!e.cancelable || (s.soort === 'blad' ? s.as === 'y' || dx < 0 : s.as === 'y' && rolt && (dy < 0 || s.doel.scrollTop > 0))) return los();   // gewoon scrollen
      const m = new DOMMatrixReadOnly(getComputedStyle(s.doel).transform); s.basis = s.as === 'x' ? m.m41 : m.m42;
      [s.doel, ...zwevers].forEach(d => d.getAnimations?.().forEach(a => a.cancel()));
      s.x0 = t.clientX; s.y0 = t.clientY; s.doel.classList.add('x-sleep');
      if (s.soort === 'blad' && A.tab !== 'kaart') doek.classList.add('aan');
    }
    e.preventDefault();
    let n = s.basis + (s.as === 'x' ? t.clientX - s.x0 : t.clientY - s.y0);
    s.punten.push([e.timeStamp, n]); while (s.punten.length > 2 && e.timeStamp - s.punten[0][0] > 90) s.punten.shift();
    if (s.soort === 'blad') n = Math.max(0, n);
    else if (s.as === 'y') { if (n < 0) n = elastiek(n) / 3; } else if (!kan(s, n < 0 ? 1 : -1)) n = elastiek(n);
    s.n = n; s.doel.style.transform = schuif(s.as, n);
    if (s.soort !== 'blad' && s.as === 'y') zwevers.forEach(z => { z.style.transform = schuif('y', n); });
  }
  const plekKnop = stap => plekKaart.querySelector(`[data-blader="${stap}"]`);
  const kan = (s, stap) => s.soort === 'plek' ? !!plekKnop(stap) && !plekKnop(stap).disabled : !melding() && !!rij[rij.indexOf(A.chosen) + stap];
  function los() {
    const s = sleep; if (!s) return null; sleep = null;
    s.op.removeEventListener('touchmove', beweeg); s.op.removeEventListener('touchend', eind); s.op.removeEventListener('touchcancel', stop);
    s.doel.classList.remove('x-sleep'); return s;
  }
  const stop = e => eind(e, true);
  function eind(e, afgebroken) {
    const s = los(); if (!s || !s.as) return;
    if (!afgebroken && e.cancelable) e.preventDefault();   // geen tik op de knop onder je vinger
    const eerste = s.punten[0], laatste = s.punten[s.punten.length - 1], duur = laatste ? laatste[0] - eerste[0] : 0;
    const v = !afgebroken && duur > 0 && e.timeStamp - laatste[0] < 90 ? Math.max(-3, Math.min(3, (laatste[1] - eerste[1]) / duur)) : 0;
    const maat = s.as === 'x' ? s.doel.clientWidth : s.doel.clientHeight, ver = Math.abs(s.n), kant = Math.sign(s.n);
    const door = !afgebroken && s.doel.isConnected && ver > 24 && v * kant > -.15 && (ver > Math.min(maat * (s.soort === 'blad' ? .38 : .25), s.as === 'y' ? 110 : 999) || v * kant > .45);
    if (door) {
      loslaten = { x: s.as === 'x' ? s.n : 0, y: s.as === 'y' ? s.n : 0, v };
      if (s.soort === 'blad') return A.closePage();
      if (s.soort === 'plek') { if (s.as === 'y' && s.n > 0) return plek_()?.click(); if (s.as === 'x' && kan(s, -kant)) { s.doel.style.transform = ''; return plekKnop(-kant).click(); } }
      else if (s.as === 'y' && s.n > 0) return melding() ? sluitMelding() : A.home();
      else if (s.as === 'x' && !melding() && ga(-kant)) return;
      loslaten = null;
    }
    // Terugveren naar zijn plek.
    s.doel.style.transform = ''; const anim = veer(s.doel, s.as, s.n, 0, v);
    if (s.soort === 'blad') { if (anim) anim.onfinish = anim.oncancel = () => { if (!sleep) doek.classList.remove('aan'); }; else doek.classList.remove('aan'); }
    if (s.soort !== 'blad' && s.as === 'y') zwevers.forEach(z => { z.style.transform = ''; veer(z, 'y', s.n, 0, v); });
  }
  card.addEventListener('touchstart', e => { const k = kaartje(); if (k) begin(e, 'kaartje', k); }, { passive: true });
  view.addEventListener('touchstart', e => { if (sleep || (pagina() && e.touches[0].clientX - stage.getBoundingClientRect().left <= RAND)) begin(e, 'blad', view); }, { passive: true });
  document.addEventListener('touchstart', () => {}, { passive: true });   // hierdoor werkt :active op iPhone

  // ---------- terug met de browser ----------
  // Elke open laag heeft een eigen stap in de geschiedenis. Terug sluit steeds de bovenste laag.
  let pos = 0, klaar = false, wacht = 0, straks = 0, merk = 0, vandaan = '', vorigeTab = A.tab;
  const sluitMelding = () => card.querySelector('.kop .rond')?.click();
  const plek_ = () => document.body.classList.contains('plek-gekozen') && [...document.querySelectorAll('#plek-kaart .kop .rond')].pop();   // de laatste ronde knop is Sluiten
  A.on('naast', () => { if (document.querySelector('#plek-kaart .meet')) plek_()?.click(); });   // tik naast het toilet: kaartje dicht
  function lagen() {
    const l = [];
    if (A.chosen) { if (vandaan) l.push('lijst'); l.push('bak'); if (melding()) l.push('melding'); }
    if (plek_()) l.push('plek');
    if (A.tab !== 'kaart') l.push('tab');
    if (pagina()) for (let i = Math.max(1, A.depth || 0); i; i--) l.push('pagina');   // elke pagina op een pagina is een eigen stap
    if (!guide.hidden) l.push('wijzer');
    return l;
  }
  function sluitBovenste() {
    const laag = lagen().pop(), terugNaar = vandaan;
    if (laag === 'wijzer') guide.querySelector('.boven .rond')?.click();
    else if (laag === 'pagina') A.closePage();
    else if (laag === 'tab') A.go('kaart');
    else if (laag === 'melding') sluitMelding();
    else if (laag === 'plek') plek_().click();
    else if (laag === 'bak') { A.home(); vandaan = ''; if (terugNaar) A.go(terugNaar); }
  }
  const adresHash = () => { try { return decodeURIComponent(location.hash); } catch { return location.hash; } };   // een kapotte link mag niets stoppen
  const zet = (nieuw, url) => { try { history[nieuw ? 'pushState' : 'replaceState']({ pbg: pos }, '', url || location.href); return true; } catch { return false; } };   // Safari staat maar 100 keer per halve minuut toe
  function adres() {
    const wil = A.chosen ? '#bak=' + A.chosen.id : '', is = adresHash();
    if (is !== wil && (!is || is.startsWith('#bak=') || is.startsWith('#plek=') && !plek_())) zet(false, location.pathname + location.search + wil);
  }
  function bijwerken() {
    if (A.tab !== 'kaart' || !A.chosen) vandaan = '';
    vorigeTab = A.tab;
    if (!klaar || wacht) return;
    adres(); clearTimeout(straks); clearTimeout(merk);
    const diep = lagen().length;
    if (diep > pos && navigator.userActivation?.hasBeenActive !== false) {
      zet(false); while (pos < diep) { pos++; if (!zet(true)) { pos--; break; } }
    } else if (diep < pos) straks = setTimeout(() => {
      const n = lagen().length - pos; if (n >= 0 || wacht) return;
      wacht = setTimeout(() => { wacht = 0; bijwerken(); }, 1000); history.go(n);
    }, 60);
    merk = setTimeout(() => { if (!wacht && history.state?.pbg !== pos) zet(false); }, 400);
  }
  addEventListener('popstate', e => {
    if (!klaar) return;
    const n = e.state?.pbg, eigen = wacht, oud = pos; clearTimeout(wacht); wacht = 0;
    if (!Number.isInteger(n)) { pos++; straks = setTimeout(bijwerken, 60); return; }   // nieuwe link in de adresbalk: de app opent die zelf
    pos = n;
    if (!eigen) {
      if (n > oud) { clearTimeout(straks); straks = setTimeout(bijwerken, 60); return; }
      if (!oud && !n && !lagen().length) return history.back();   // oude stap van voor het herladen
      stil = !!e.hasUAVisualTransition; setTimeout(() => { stil = false; }, 0);
      for (let k = 6; k && lagen().length > pos; k--) sluitBovenste();
    }
    bijwerken();
  });
  // De juiste bak staat al open: dan niet opnieuw openen.
  addEventListener('hashchange', e => { if (A.chosen && adresHash() === '#bak=' + A.chosen.id) e.stopImmediatePropagation(); }, true);

  // ---------- alles volgen ----------
  const weggehaald = (l, doel) => l.filter(m => m.target === doel).flatMap(m => [...m.removedNodes]).filter(n => n.nodeType === 1 && !n.isConnected);
  const kijker = new MutationObserver(l => {
    const raakt = d => l.some(m => m.target === d);
    if (raakt(view)) schermVeranderd(weggehaald(l, view));
    if (raakt(card)) kaartVeranderd(weggehaald(l, card));
    if (raakt(plekKaart)) plekVeranderd(weggehaald(l, plekKaart));
    if (raakt(guide) && !guide.hidden) veer(guide, 'y', guide.clientHeight, 0, 0, .96);
    bijwerken();
  });
  kijker.observe(card, { childList: true });
  addEventListener('DOMContentLoaded', () => {
    plekKaart = $('plek-kaart') || plekKaart; plekKaart.addEventListener('click', plekTik, true); kijker.observe(plekKaart, { childList: true });
    plekKaart.addEventListener('touchstart', e => { const k = plekKaart.querySelector('.kaartje'); if (k) begin(e, 'plek', k); }, { passive: true });
  });
  kijker.observe(view, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(bijwerken).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  kijker.observe(guide, { attributes: true, attributeFilter: ['hidden'] });

  // Kom je terug van de privacypagina of herlaad je, dan zie je weer hetzelfde scherm.
  const SLEUTEL = 'pb_x_gebaren';
  addEventListener('pagehide', () => { try { sessionStorage.setItem(SLEUTEL, JSON.stringify({ tab: pagina() ? '' : A.tab, y: view.scrollTop })); } catch { /* geen opslag */ } });
  A.ready.then(() => {
    klaar = true; hoogtes = meetZwevers();
    try {
      const soort = performance.getEntriesByType('navigation')[0]?.type, oud = JSON.parse(sessionStorage.getItem(SLEUTEL));
      if ((soort === 'reload' || soort === 'back_forward') && A.tab === 'kaart' && !A.chosen && volg.includes(oud?.tab) && oud.tab !== 'kaart') { A.go(oud.tab); view.scrollTop = oud.y || 0; }
    } catch { /* geen opslag */ }
    bijwerken();
  });
})();
