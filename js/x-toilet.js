// Onder in het kaartje van een toilet: sterren voor netheid, en een pagina om prijs, tijden en "voor wie" in te vullen.
// Sterren geven kan overal, één keer per toestel per toilet. Aanvullen kan alleen als je er staat; de database controleert dat nog eens.
(function () {
  'use strict';
  const A = window.PBApp, M = window.PBMens; if (!A || !M) return;
  const { el, ic, btn } = A, DICHT = 50;
  const erbij = b => A.me && Date.now() - A.me.at < 120000 && A.me.acc <= DICHT && PB.distance(A.me, b) <= DICHT;
  const uit = () => window.PBInstel?.aan('sterren', true) === false, baas = () => !!window.PBBaas?.ben();
  const vers = b => PBLijst.bins.find(x => x.id === b.id) || b;
  A.addIcon('pen', '<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM14 6.500 17.500 10"/>');
  let open = [];   // het vak op het kaartje en dat bij Meer info

  function vul() {
    open = open.filter(o => o.box.isConnected || !o.gezien); for (const o of open) vulEen(o);
  }
  function vulEen(open) {
    const { box, altijd } = open, b = vers(open.b); if (box.isConnected) open.gezien = true; const mijn = b.ster?.mijn || 0, stand = [b.id, mijn, b.ster?.n, b.ster?.g, uit(), M.nieuw].join(); if (stand === open.stand) return; open.stand = stand;
    const tekst = mijn ? 'Jouw sterren. Bedankt!' : 'Hoe schoon is dit toilet?';
    box.hidden = M.nieuw === false || uit(); box.replaceChildren(el('div', { className: 'ster-rij', role: 'group', 'aria-label': 'Hoe schoon is dit toilet?' }, [1, 2, 3, 4, 5].map(n => el('button', { type: 'button', className: n <= (mijn || Math.round(b.ster?.g || 0)) ? mijn ? 'aan mijn' : 'aan' : '', 'aria-label': n === 1 ? '1 ster' : `${n} sterren`, 'aria-pressed': String(n === mijn), onclick: () => geef(b, n === mijn ? 0 : n) }, ic('ster')))),
      el('span', { className: 'ster-t', role: 'status', textContent: tekst }), el('button', { type: 'button', className: 'ster-pen', onclick: () => pagina(vers(open.b)) }, ic('pen'), el('span', { textContent: 'Aanvullen' })));
  }
  const teken = b => { if (A.depth) vul(); else if (A.chosen?.id === b.id) A.choose(vers(b), true, true); };
  // Je ziet je sterren meteen; opslaan gaat op de achtergrond.
  async function geef(b, n) {
    b = vers(b); const klaar = M.ster(b, n); teken(b);
    try { await klaar; A.toast(n ? 'Bedankt! Anderen zien je sterren.' : 'Je sterren zijn weg.'); } catch (e) { teken(b); A.toast(e.message); }
  }
  const maak = altijd => b => { if (!b.types.includes('wc') || !M.can(b)) return null; const o = { b, altijd, box: el('div', { className: 'ster-vak' + (altijd ? ' info-vak' : '') }), stand: '' }; open.push(o); vulEen(o); return o.box; };
  A.addCard(3, maak(false)); A.addInfo(1, maak(true));
  A.on('place', vul); addEventListener('binloo-nieuw', vul); PBLijst.on(() => setTimeout(vul));

  A.vulAan = b => pagina(vers(b));
  // ---------- aanvullen ----------
  function pagina(b) {
    const oud = b.aanvul?.mijn || {}, w = { voor: oud.voor || null, prijs: Number.isInteger(oud.prijs) ? oud.prijs : null, open: oud.open || null };
    if (!baas() && !erbij(b)) A.locate().catch(() => {});   // alvast je plek zoeken, dan hoef je straks niet te wachten
    A.openPage('Vul aan', v => {
      const keuze = (label, opties, nu, zet) => { const g = el('div', { className: 'keuze', role: 'group', 'aria-label': label }, opties.map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(nu === k), textContent: t, onclick: e => { g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === e.currentTarget))); zet(k); } }))); return g; };
      const bedrag = el('input', { type: 'text', inputMode: 'decimal', placeholder: '0,70', 'aria-label': b.i.z === 'gb' ? 'Prijs in pond' : 'Prijs in euro', maxLength: 5, value: w.prijs ? (w.prijs / 100).toFixed(2).replace('.', ',') : '' }), geld = el('label', { className: 'veld', hidden: !w.prijs }, el('span', { textContent: b.i.z === 'gb' ? '£' : '€', translate: false }), bedrag);
      const deel = /^(\d\d:\d\d)-(\d\d:\d\d)$/.exec(w.open || ''), van = el('input', { type: 'time', 'aria-label': 'Open vanaf', value: deel?.[1] || '08:00' }), tot = el('input', { type: 'time', 'aria-label': 'Open tot', value: deel?.[2] || '20:00' }), tijd = el('div', { className: 'tijd-rij', hidden: !deel }, el('label', { className: 'veld' }, van), el('span', { textContent: 'tot' }), el('label', { className: 'veld' }, tot));
      let geldNu = w.prijs == null ? '' : w.prijs ? 'ja' : 'nee', tijdNu = !w.open ? '' : deel ? 'van' : 'altijd'; const mis = el('p', { className: 'fout', role: 'alert' });
      const knop = btn('Bewaar', 'check', async () => {
        mis.textContent = ''; let prijs = null, uren = null;
        if (geldNu === 'nee') prijs = 0; else if (geldNu === 'ja') { const n = Math.round(+bedrag.value.replace(',', '.') * 100); if (!(n > 0 && n <= 1000)) { mis.textContent = 'Vul een prijs in van hoogstens 10,00.'; return bedrag.focus(); } prijs = n; }
        if (tijdNu === 'altijd') uren = '24/7'; else if (tijdNu === 'van') { if (!van.value || !tot.value || van.value === tot.value) { mis.textContent = 'Vul in van hoe laat tot hoe laat.'; return; } uren = `${van.value}-${tot.value}`; }
        if (!w.voor && prijs == null && !uren && !b.aanvul?.mijn) { mis.textContent = 'Vul minstens één ding in.'; return; }
        const t = knop.querySelector('span:last-child'), oudT = t.textContent; knop.disabled = true;
        try { if (!baas() && !erbij(b)) { t.textContent = 'Even je locatie checken…'; await A.locate(); if (!erbij(b)) throw new Error('Aanvullen kan alleen als je bij het toilet staat.'); } } catch (e) { mis.textContent = e.message; knop.disabled = false; t.textContent = oudT; return; }
        const klaar = M.aanvul(vers(b), { voor: w.voor, prijs, open: uren }, A.me, baas()); A.go('kaart'); A.choose(vers(b), true);
        try { await klaar; A.toast('Bedankt! Zo weten anderen het ook.'); } catch (e) { teken(b); A.toast(e.message); }
      }, 'hoofd');
      v.append(el('p', { className: 'uitleg', textContent: 'Wat weet je van dit toilet? Laat open wat je niet weet.' }),
        el('h3', { textContent: 'Voor wie?' }), keuze('Voor wie?', [[null, 'Weet ik niet'], ['b', 'Iedereen'], ['m', 'Heren'], ['v', 'Dames']], w.voor, k => { w.voor = k; }),
        el('h3', { textContent: 'Kost het geld?' }), keuze('Kost het geld?', [['', 'Weet ik niet'], ['nee', 'Gratis'], ['ja', 'Betaald']], geldNu, k => { geldNu = k; geld.hidden = k !== 'ja'; }), geld,
        el('h3', { textContent: 'Wanneer is het open?' }), keuze('Wanneer is het open?', [['', 'Weet ik niet'], ['altijd', 'Altijd'], ['van', 'Van tot']], tijdNu, k => { tijdNu = k; tijd.hidden = k !== 'van'; }), tijd,
        mis, el('div', { className: 'xl-vast' }, knop), el('p', { className: 'uitleg onder', textContent: 'Zeggen meer mensen iets anders? Dan geldt wat de meesten zeggen. Weten we het al zeker, dan blijft dat staan.' }));
    });
  }
})();
