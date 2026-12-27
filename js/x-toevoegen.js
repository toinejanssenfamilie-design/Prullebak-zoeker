// Een ontbrekend toilet of watertap toevoegen: soort kiezen, ernaast staan, klaar. Meteen zichtbaar voor iedereen (js/mens.js).
(function () {
  'use strict';
  const A = window.PBApp; if (!A) return;
  const { el, btn, tile } = A, GOOD = 25;
  const SOORT = [['wc', 'Toilet', 'Hier is een openbaar toilet.'], ['water', 'Watertap', 'Hier is een watertap.']];
  let soort = 'wc', bezig = false, waar = null;
  const zegWaar = () => {
    if (!waar?.isConnected) return; const m = A.me, goed = m && m.acc <= GOOD;
    waar.classList.toggle('goed', !!goed); waar.textContent = !m ? 'Zet je locatie aan. Zonder locatie kun je niets toevoegen.' : goed ? `Je locatie is precies genoeg (op ${Math.round(m.acc)} meter).` : `Je locatie is nog niet precies (op ${Math.round(m.acc)} meter). Wacht even, liefst buiten.`;
  };
  // Staat dezelfde soort hier al? Dan niet nog een keer.
  const alEr = m => PBLijst.bins.find(p => p.types.includes(soort) && !p.gone && PB.distance(p, m) <= 15);
  function laatZien(id) { const p = PBLijst.bins.find(x => x.id === id); if (p) { A.go('kaart'); A.choose(p); A.show([p], 18); } }
  async function voegToe(b) {
    if (bezig) return; bezig = true; const t = b.querySelector('span:last-child'), oud = t.textContent; t.textContent = 'Even bezig…'; b.disabled = true;
    try {
      let m = await A.locate(); for (let i = 0; i < 12 && A.me.acc > GOOD; i++) await new Promise(ok => setTimeout(ok, 700)); m = A.me;   // de gps wordt vaak na een paar tellen preciezer
      zegWaar(); if (m.acc > GOOD) throw new Error('Je locatie is nog niet precies genoeg. Wacht even, liefst buiten, en probeer het opnieuw.');
      await PBLijst.need(PBLijst.within(m, 300)); const er = alEr(m); if (er) { A.toast('Deze staat er al.'); return laatZien(er.id); }
      const id = await PBMens.add(soort, m); laatZien(id); A.toast(window.PBInstel?.aan('keuren', false) ? 'Toegevoegd! We kijken het eerst na.' : 'Toegevoegd! Iedereen kan het nu zien.');
    } catch (e) { A.toast(e.message); } finally { bezig = false; if (b.isConnected) { b.disabled = false; t.textContent = oud; } }
  }
  function pagina(begin) {
    if (window.PBInstel?.aan('toevoegen', true) === false && !window.PBBaas?.ben()) return A.toast('Dit staat nu even uit.');
    soort = typeof begin === 'string' ? begin : A.filter;
    A.openPage('Toevoegen', v => {
      const kies = el('div', { className: 'plek-keuze', role: 'group', 'aria-label': 'Wat ontbreekt er?' }, SOORT.map(([t, naam]) => el('button', { type: 'button', 'aria-pressed': String(t === soort), 'data-soort': t, onclick: () => {
        soort = t; kies.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.soort === t)));
      } }, tile(t), el('span', { textContent: naam }))));
      waar = el('small', { role: 'status' });
      const stap = (n, titel, ...rest) => el('li', {}, el('span', { className: 'nr', textContent: n, 'aria-hidden': 'true' }), el('div', {}, el('b', { textContent: titel }), ...rest));
      const knop = btn('Voeg toe', 'plus', () => voegToe(knop), 'hoofd');
      v.append(el('p', { className: 'uitleg', textContent: 'Wat ontbreekt er?' }), kies,
        el('ol', { className: 'toevoeg-stappen' }, stap('1', 'Ga er vlak naast staan', waar), stap('2', 'Tik op Voeg toe', el('small', { textContent: 'De plek waar jij staat, komt op de kaart. Iedereen kan die zien.' }))),
        el('div', { className: 'xl-vast' }, knop), ...(window.PBBaas?.knoppen?.(() => soort) || []), el('p', { className: 'uitleg onder', textContent: 'Eerst staat erbij dat het nieuw is. Is iemand anders in de buurt, dan kan die het bevestigen. Voeg alleen openbare toiletten toe, niet die van jezelf of de buren.' }),
        btn('Ook melden bij OpenStreetMap', 'uit', () => { const m = A.me; if (!m) return A.toast('Zet je locatie aan. Zonder locatie kun je niets toevoegen.'); A.copy(SOORT.find(s => s[0] === soort)[2], 'Gekopieerd. Plak de tekst op de kaart.'); open(A.noteUrl(m), '_blank', 'noopener'); }));
      zegWaar(); if (!A.me) A.locate().then(zegWaar, () => {});
    });
  }
  A.on('place', zegWaar);
  document.getElementById('bottom').append(el('button', { type: 'button', id: 'toilet-erbij', 'aria-label': 'Toilet toevoegen', title: 'Toilet toevoegen', onclick: () => pagina() }, A.ic('plus'), el('span', { textContent: 'Toilet' })));
  A.addBin = pagina;
})();
