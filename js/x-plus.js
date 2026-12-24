// Binloo Plus: wie heeft het, en de pagina die uitlegt wat je krijgt. Of je Plus hebt, staat op de server (private.plus). Hier onthouden we het, zodat het ook zonder internet werkt.
// Andere delen gebruiken PBPlus.heeft() en luisteren naar 'binloo-plus'.
(function () {
  'use strict';
  const A = window.PBApp, S = window.PBSessie, M = window.PBMens; if (!A || !S || !M) return;
  const { el, btn, ic } = A, NAAM = 'Binloo Plus', PRIJS = '€ 2,99', TE_KOOP = false;   // TE_KOOP: pas aan als er een betaaldienst is
  const mem = A.data('plus', { id: '', aan: false }); let host = null; const extra = [];
  A.addIcon('pl-ster', '<path d="m12 3 2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L12 16.800l-5.400 2.900 1.100-6.100-4.500-4.200 6.100-.8z"/>');
  const heeft = () => !!S.user && mem.v.id === S.user.id && mem.v.aan === true;
  const meld = () => { dispatchEvent(new Event('binloo-plus')); vul(); if (A.tab === 'meer' && !A.depth) A.render(); };
  async function kijk() {
    const id = S.user?.id, was = heeft(); if (!id) { if (mem.v.id) { mem.v.id = ''; mem.v.aan = false; mem.save(); meld(); } return; }
    let aan; try { aan = await M.call('binloo_plus') === true; } catch { return; }   // geen internet: wat we al wisten
    if (S.user?.id !== id) return; mem.v.id = id; mem.v.aan = aan; mem.save(); if (was !== aan) meld();
  }
  function vul() {
    if (!host?.isConnected) return; const ja = heeft();
    host.replaceChildren(el('div', { className: 'pl-kop' }, el('span', { className: 'pl-ster', 'aria-hidden': 'true' }, ic('pl-ster')), el('h3', { textContent: ja ? 'Je hebt Plus' : 'Haal meer uit Binloo' }), el('p', { textContent: ja ? 'Bedankt! Alles hieronder staat voor je aan.' : 'Eén keer betalen, geen abonnement.' })),
      el('ul', { className: 'lijst pijlen' }, extra.map(x => A.action(x.icoon, x.titel, x.uitleg, x.open))),
      ja ? '' : el('div', { className: 'pl-koop' }, el('p', { className: 'pl-prijs' }, el('b', { textContent: PRIJS }), ' ', el('span', { textContent: 'eenmalig' })), el('button', { type: 'button', className: 'knop hoofd', disabled: !TE_KOOP, textContent: 'Binnenkort te koop' }),
        S.user ? '' : btn('Heb je al Plus? Log in', 'persoon', () => A.openAccount?.()), el('p', { className: 'sp-klein', textContent: 'Bakken en toiletten zoeken blijft altijd gratis.' })));
  }
  const open = () => A.openPage(NAAM, v => { host = el('div', { className: 'pl' }); v.append(host); vul(); kijk(); });
  window.PBPlus = { heeft, open, erbij(x) { extra.push(x); }, label: () => el('span', { className: 'pl-label', textContent: 'Plus', translate: false }) };
  A.addMore(15.6, () => [el('ul', { className: 'lijst pijlen' }, A.action('pl-ster', NAAM, heeft() ? 'Staat aan' : 'Extra functies, eenmalig betalen', open))]);
  addEventListener('binloo-account', kijk);
  Promise.resolve(A.ready).catch(() => {}).then(() => S.back).then(kijk);
})();
