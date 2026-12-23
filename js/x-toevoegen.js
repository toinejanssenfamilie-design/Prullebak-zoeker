// Een ontbrekende bak melden: soort kiezen, tekst kopiëren en de kaart van OpenStreetMap openen. Verstuurt zelf niets.
(function () {
  'use strict';
  const A = window.PBApp; if (!A) return;
  const { el, ic, btn, tile, map } = A;
  const SOORT = [['straat', 'Prullenbak', 'Hier staat een prullenbak.'], ['glas', 'Glasbak', 'Hier staat een glasbak.'], ['papier', 'Papierbak', 'Hier staat een papierbak.'], ['plastic', 'Plastic en blik', 'Hier staat een bak voor plastic en blik.'], ['container', 'Restafval', 'Hier staat een container voor restafval.'], ['hond', 'Hondenpoep', 'Hier staat een bak voor hondenpoep.']];
  let soort = 'straat';
  const tekst = () => SOORT.find(s => s[0] === soort)[2];

  function pagina() {
    soort = 'straat';
    A.openPage('Bak toevoegen', v => {
      const waar = el('small', {}), plek = () => A.me || (c => ({ lat: c.lat, lon: c.lng }))(map.getCenter());
      const zeg = () => { waar.textContent = A.me ? 'We openen de kaart op jouw plek.' : 'We weten niet waar je bent. Zoek de plek straks zelf op de kaart.'; };
      const kies = el('div', { className: 'plek-keuze', role: 'group', 'aria-label': 'Kies een soort bak' }, SOORT.map(([t, naam]) => el('button', { type: 'button', 'aria-pressed': String(t === soort), 'data-soort': t, onclick: () => {
        soort = t; kies.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.soort === t))); zin.textContent = tekst();
      } }, t === 'hond' ? el('img', { src: 'icons/hond.svg', alt: '' }) : tile(t), el('span', { textContent: naam }))));
      const zin = el('b', { textContent: tekst() });
      const stap = (n, titel, ...rest) => el('li', {}, el('span', { className: 'nr', textContent: n, 'aria-hidden': 'true' }), el('div', {}, el('b', { textContent: titel }), ...rest));
      v.append(el('p', { className: 'uitleg', textContent: 'Welke bak ontbreekt?' }), kies,
        el('ol', { className: 'toevoeg-stappen' },
          stap('1', 'Ga bij de bak staan', waar),
          stap('2', 'Tik op de groene knop', el('small', { textContent: 'De kaart van OpenStreetMap opent. Schuif de speld precies op de bak.' })),
          stap('3', 'Plak deze tekst en verstuur', el('small', {}, zin), el('small', { textContent: 'De knop kopieert de tekst voor je.' }))),
        btn('Kopieer en open de kaart', 'plus', () => { A.copy(tekst()); open(A.noteUrl(plek()), '_blank', 'noopener'); }, 'hoofd'),
        el('p', { className: 'uitleg onder', textContent: 'Je melding is voor iedereen zichtbaar, dus zet er geen naam of adres van jezelf in. Een vrijwilliger bekijkt hem. Daarna komt de bak vanzelf in de app. Dat kan even duren.' }));
      zeg(); if (!A.me) A.locate().then(zeg, () => {});
    });
  }
  document.getElementById('bottom').append(el('button', { type: 'button', id: 'bak-erbij', 'aria-label': 'Bak toevoegen', onclick: pagina }, ic('plus'), el('span', { textContent: 'Bak' })));
  A.addBin = pagina;
})();
