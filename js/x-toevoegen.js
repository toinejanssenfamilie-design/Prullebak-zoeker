// Een ontbrekende bak melden: soort kiezen, tekst kopiëren en de kaart van OpenStreetMap openen. Verstuurt zelf niets.
(function () {
  'use strict';
  const A = window.PBApp; if (!A) return;
  const { el, ic, btn, tile, map } = A;
  const SOORT = [['straat', 'Prullenbak', 'Hier staat een prullenbak.'], ['glas', 'Glasbak', 'Hier staat een glasbak.'], ['papier', 'Papierbak', 'Hier staat een papierbak.'], ['plastic', 'Plastic en blik', 'Hier staat een bak voor plastic en blik.'], ['container', 'Restafval', 'Hier staat een container voor restafval.'], ['hond', 'Hondenpoep', 'Hier staat een bak voor hondenpoep.'], ['wc', 'Toilet', 'Hier is een openbaar toilet.']];
  let soort = 'straat';
  const tekst = () => SOORT.find(s => s[0] === soort)[2];

  const isWc = () => document.body.classList.contains('wc-aan');
  function pagina(begin) {
    soort = typeof begin === 'string' ? begin : isWc() ? 'wc' : 'straat';
    A.openPage(soort === 'wc' ? 'Toilet toevoegen' : 'Bak toevoegen', v => {
      const waar = el('small', {}), plek = () => A.me || (c => ({ lat: c.lat, lon: c.lng }))(map.getCenter());
      const zeg = () => { waar.textContent = A.me ? A.me.acc <= 50 ? 'We openen de kaart op jouw plek.' : 'Je locatie is nog niet precies. Kijk goed of de speld klopt.' : 'We weten niet waar je bent. Zoek de plek straks zelf op de kaart.'; };
      const kies = el('div', { className: 'plek-keuze', role: 'group', 'aria-label': 'Wat ontbreekt er?' }, SOORT.map(([t, naam]) => el('button', { type: 'button', 'aria-pressed': String(t === soort), 'data-soort': t, onclick: () => {
        soort = t; kies.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.soort === t))); zin.textContent = tekst();
      } }, t === 'hond' ? el('img', { src: 'icons/hond.svg', alt: '' }) : t === 'wc' ? el('img', { src: 'icons/plek-wc.svg', alt: '' }) : tile(t), el('span', { textContent: naam }))));
      const eigen = el('p', { className: 'let', role: 'status', textContent: 'Hij staat nu alvast op jouw eigen kaart. Vergeet niet om je melding te versturen.', hidden: true });
      const zin = el('b', { textContent: tekst() });
      const stap = (n, titel, ...rest) => el('li', {}, el('span', { className: 'nr', textContent: n, 'aria-hidden': 'true' }), el('div', {}, el('b', { textContent: titel }), ...rest));
      v.append(el('p', { className: 'uitleg', textContent: 'Wat ontbreekt er?' }), kies,
        el('ol', { className: 'toevoeg-stappen' },
          stap('1', 'Ga ernaast staan', waar),
          stap('2', 'Tik op de groene knop', el('small', { textContent: 'De kaart van OpenStreetMap opent. Schuif de speld precies op de goede plek.' })),
          stap('3', 'Plak deze tekst en verstuur', el('small', {}, zin), el('small', { textContent: 'De knop kopieert de tekst voor je.' }))),
        btn('Kopieer en open de kaart', 'plus', () => {
          A.copy(tekst()); open(A.noteUrl(plek()), '_blank', 'noopener');
          if (A.me && A.me.acc <= 50 && PBLijst.add({ lat: A.me.lat, lon: A.me.lon, type: soort })) eigen.hidden = false;
        }, 'hoofd'),
        eigen, el('p', { className: 'uitleg onder', textContent: 'Je melding is voor iedereen zichtbaar, dus zet er geen naam of adres van jezelf in. Een vrijwilliger bekijkt hem. Daarna komt hij vanzelf in de app, voor iedereen. Dat kan even duren.' }));
      zeg(); if (!A.me) A.locate().then(zeg, () => {});
    });
  }
  A.addCard(5, b => b.source !== 'eigen' ? null : el('div', {}, el('p', { className: 'let', textContent: 'Door jou toegevoegd. Alleen jij ziet deze bak.' }), btn('Haal weg', 'kruis', () => { PBLijst.remove(b.id); A.home(); })));
  document.getElementById('bottom').append(el('button', { type: 'button', id: 'bak-erbij', 'aria-label': 'Bak of toilet toevoegen', onclick: pagina }, ic('plus'), el('span', { className: 'als-bak', textContent: 'Bak' }), el('span', { className: 'als-wc', textContent: 'Toilet' })));
  A.addBin = pagina;
})();
