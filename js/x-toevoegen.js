// Een ontbrekende bak of toilet toevoegen: soort kiezen, ernaast staan, klaar. Meteen zichtbaar voor iedereen (js/mens.js).
(function () {
  'use strict';
  const A = window.PBApp; if (!A) return;
  const { el, ic, btn, tile } = A, GOOD = 25;
  const SOORT = [['straat', 'Prullenbak', 'Hier staat een prullenbak.'], ['glas', 'Glasbak', 'Hier staat een glasbak.'], ['papier', 'Papierbak', 'Hier staat een papierbak.'], ['plastic', 'Plastic en blik', 'Hier staat een bak voor plastic en blik.'], ['container', 'Restafval', 'Hier staat een container voor restafval.'], ['hond', 'Hondenpoep', 'Hier staat een bak voor hondenpoep.'], ['wc', 'Toilet', 'Hier is een openbaar toilet.']];
  let soort = 'straat', bezig = false, waar = null;
  const zegWaar = () => {
    if (!waar?.isConnected) return; const m = A.me, goed = m && m.acc <= GOOD;
    waar.classList.toggle('goed', !!goed); waar.textContent = !m ? 'Zet je locatie aan. Zonder locatie kun je niets toevoegen.' : goed ? `Je locatie is precies genoeg (op ${Math.round(m.acc)} meter).` : `Je locatie is nog niet precies (op ${Math.round(m.acc)} meter). Wacht even, liefst buiten.`;
  };
  // Staat dezelfde soort hier al? Dan niet nog een keer.
  const alEr = m => soort === 'wc' ? PBLijst.places.find(p => p.types.includes('wc') && !p.gone && PB.distance(p, m) <= 15) : PBLijst.bins.find(b => !b.gone && (soort === 'hond' ? b.dog : !b.dog && b.types.includes(soort)) && PB.distance(b, m) <= 10);
  function laatZien(id) {
    if (soort === 'wc') { const p = PBLijst.places.find(x => x.id === id); if (p) window.PBPlekken.toon(p); }
    else { const b = PBLijst.bins.find(x => x.id === id); if (b) { A.go('kaart'); if (document.body.classList.contains('plekken-aan')) window.PBPlekken.stop(); A.choose(b); A.show([b], 18); } }
  }
  async function voegToe(b) {
    if (bezig) return; bezig = true; const t = b.querySelector('span:last-child'), oud = t.textContent; t.textContent = 'Even bezig…'; b.disabled = true;
    try {
      let m = await A.locate(); for (let i = 0; i < 12 && A.me.acc > GOOD; i++) await new Promise(ok => setTimeout(ok, 700)); m = A.me;   // de gps wordt vaak na een paar tellen preciezer
      zegWaar(); if (m.acc > GOOD) throw new Error('Je locatie is nog niet precies genoeg. Wacht even, liefst buiten, en probeer het opnieuw.');
      await PBLijst.need(PBLijst.within(m, 300)); const er = alEr(m); if (er) { A.toast('Deze staat er al.'); return laatZien(er.id); }
      const id = await PBMens.add(soort, m); laatZien(id); A.toast('Toegevoegd! Iedereen kan hem nu zien.');
    } catch (e) { A.toast(e.message); } finally { bezig = false; if (b.isConnected) { b.disabled = false; t.textContent = oud; } }
  }
  function pagina(begin) {
    soort = typeof begin === 'string' ? begin : document.body.classList.contains('wc-aan') ? 'wc' : 'straat';
    A.openPage('Toevoegen', v => {
      const kies = el('div', { className: 'plek-keuze', role: 'group', 'aria-label': 'Wat ontbreekt er?' }, SOORT.map(([t, naam]) => el('button', { type: 'button', 'aria-pressed': String(t === soort), 'data-soort': t, onclick: () => {
        soort = t; kies.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.soort === t)));
      } }, t === 'hond' ? el('img', { src: 'icons/hond.svg', alt: '' }) : t === 'wc' ? el('img', { src: 'icons/plek-wc.svg', alt: '' }) : tile(t), el('span', { textContent: naam }))));
      waar = el('small', { role: 'status' });
      const stap = (n, titel, ...rest) => el('li', {}, el('span', { className: 'nr', textContent: n, 'aria-hidden': 'true' }), el('div', {}, el('b', { textContent: titel }), ...rest));
      const knop = btn('Voeg toe', 'plus', () => voegToe(knop), 'hoofd');
      v.append(el('p', { className: 'uitleg', textContent: 'Wat ontbreekt er?' }), kies,
        el('ol', { className: 'toevoeg-stappen' }, stap('1', 'Ga er vlak naast staan', waar), stap('2', 'Tik op Voeg toe', el('small', { textContent: 'De plek waar jij staat, komt op de kaart. Iedereen kan hem zien.' }))),
        el('div', { className: 'xl-vast' }, knop), el('p', { className: 'uitleg onder', textContent: 'Eerst staat erbij dat hij nieuw is. Is iemand anders in de buurt, dan kan die hem bevestigen. Voeg alleen openbare bakken en toiletten toe, niet die van jezelf of de buren.' }),
        btn('Ook melden bij OpenStreetMap', 'uit', () => { const m = A.me; if (!m) return A.toast('Zet je locatie aan. Zonder locatie kun je niets toevoegen.'); A.copy(SOORT.find(s => s[0] === soort)[2], 'Gekopieerd. Plak de tekst op de kaart.'); open(A.noteUrl(m), '_blank', 'noopener'); }));
      zegWaar(); if (!A.me) A.locate().then(zegWaar, () => {});
    });
  }
  A.on('place', zegWaar);
  // Van voor de database: plekken die alleen op dit toestel staan.
  A.addCard(5, b => b.source !== 'eigen' ? null : el('div', {}, el('p', { className: 'let', textContent: 'Door jou toegevoegd. Alleen jij ziet deze bak.' }), btn('Verwijder', 'kruis', () => { PBLijst.remove(b.id); A.home(); })));
  document.getElementById('bottom').append(el('button', { type: 'button', id: 'bak-erbij', 'aria-label': 'Bak of toilet toevoegen', onclick: pagina }, ic('plus'), el('span', { className: 'als-bak', textContent: 'Bak' }), el('span', { className: 'als-wc', textContent: 'Toilet' })));
  A.addBin = pagina;
})();
