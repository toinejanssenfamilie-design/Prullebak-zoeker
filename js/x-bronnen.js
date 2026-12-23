// Zegt bij een bak of de gegevens oud kunnen zijn, en noemt alle bronnen bij Meer.
(function () {
  'use strict';
  const { el, action, addCard, addMore, openPage } = PBApp, S = PB.SOURCES;
  const day = d => { const t = new Date(d); return isNaN(t) ? '' : t.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }); };
  let info = null;
  PBApp.ready.then(async () => { try { const r = await fetch('data/bakken.json'); if (r.ok) info = (await r.json()).sources || null; } catch { /* zonder lijst tonen we alleen de namen */ } });

  addCard(20, b => b.source === 'osm' ? null : el('p', { className: 'bron' + (b.old ? ' oud' : ''), textContent: (b.old ? `Mogelijk verouderd${b.year ? ` (uit ${b.year})` : ''}. ` : '') + `Bron: ${S[b.source].name}` }));
  // Een gedeelde link kan de bak al hebben geopend voordat dit bestand geladen was.
  if (PBApp.chosen && PBApp.chosen.source !== 'osm') PBApp.choose(PBApp.chosen, true);

  addMore(70, () => [el('h3', { textContent: 'Gegevens' }), el('ul', { className: 'lijst' }, action('kaart', 'Bronnen', 'Waar de bakken vandaan komen', () => openPage('Bronnen', v => {
    v.append(el('p', { className: 'uitleg', textContent: 'We voegen open gegevens samen. Staat een bak in meer bronnen, dan tonen we hem één keer.' }),
      ...Object.keys(S).filter(id => PBApp.bins.some(b => b.source === id)).map(id => {
        const s = S[id], n = PBApp.bins.filter(b => b.source === id).length, d = day(info?.find(x => x.id === id)?.date);
        return el('div', { className: 'bronvak' }, el('h3', { textContent: s.name }), el('p', { textContent: `${n} ${n === 1 ? 'bak' : 'bakken'}${d ? `, opgehaald op ${d}` : ''}` }),
          el('a', { className: 'knop', href: s.url, target: '_blank', rel: 'noopener', textContent: `${s.credit} (${s.licence})` }));
      }),
      el('p', { className: 'uitleg', textContent: 'De BGT is een kaart van de overheid. Sommige bakken daarin zijn jaren geleden ingetekend en kunnen weg zijn.' }));
  })))]);
})();
