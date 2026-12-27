// CEO-paneel: alleen voor wie in private.beheer staat. De server controleert dat bij elke actie; hier bepalen we alleen of je de knoppen ziet.
(function () {
  'use strict';
  const A = window.PBApp, S = window.PBSessie, M = window.PBMens; if (!A || !S || !M) return;
  const { el, ic, btn } = A, mem = A.data('baas', { id: '' });
  A.addIcon('kroon', '<path d="M4 18h16M4.500 14.500 3 6.500l5 3.500 4-6 4 6 5-3.500-1.500 8z"/>');
  const ben = () => !!S.user && mem.v.id === S.user.id;
  async function kijk() {
    const id = S.user?.id, was = ben(); let ja = false; if (id) try { ja = await M.call('binloo_account_baas') === true; } catch { return; }   // geen internet: wat we al wisten
    if (S.user?.id !== id) return; mem.v.id = ja ? id : ''; mem.save(); if (was !== ben() && A.tab === 'meer' && !A.depth) A.render();
  }
  const FOUT = 'Dit mag alleen de baas.', doe = async (wat, b, klaar) => {
    try { await M.call('binloo_account_baas_doe', { p_wat: wat, p_target: b.id, p_lat: b.lat, p_lon: b.lon, p_naam: b.types ? A.naam(b) : '' }); } catch (e) { A.toast(e.code === 'GEEN_BAAS' ? FOUT : e.message); return false; }
    await M.ververs(b).catch(() => {}); A.toast(klaar); return true;
  };
  // Wat je niet terug kunt draaien, vraagt om een tweede tik.
  const knop = (tekst, icoon, werk, zeker) => { let klaar = !zeker; const k = btn(tekst, icoon, async () => { if (!klaar) { klaar = true; k.querySelector('span:last-child').textContent = 'Zeker weten? Tik nog eens'; k.classList.add('knop-rood'); return; } k.disabled = true; if (!await werk()) k.disabled = false; }); return k; };

  // ---------- bij een toilet, onder Meer info ----------
  A.addInfo(90, b0 => {
    if (!ben() || !M.can(b0)) return null; const vak = el('div', { className: 'ba-knoppen' });
    const vul = () => {
      const b = PBLijst.bins.find(x => x.id === b0.id) || b0, werk = (wat, klaar) => async () => { const ok = await doe(wat, b, klaar); if (ok) vul(); return ok; };
      vak.replaceChildren(...[b.verborgen ? knop('Zet terug op de kaart', 'xa-oog', werk('toon', 'Hij staat weer op de kaart.')) : knop('Verberg voor iedereen', 'kruis', werk('verberg', 'Verborgen. Terugzetten kan altijd.')),
        b.mens?.pending && knop('Keur goed', 'check', werk('goed', 'Goedgekeurd. Hij staat nu vast op de kaart.')), b.ster?.n && knop('Wis alle sterren', 'ster', werk('sterren', 'De sterren zijn weg.'), true),
        (b.meld || b.seen?.weg) && knop('Wis meldingen', 'info', werk('meldingen', 'De meldingen zijn weg.'), true), b.van && knop('Wis aanvullingen', 'pen', werk('aanvul', 'De aanvullingen zijn weg.'), true),
        b.mens && knop('Verwijder dit toilet', 'wis', async () => { const ok = await doe('weg', b, 'Verwijderd.'); if (ok) A.go('kaart'); return ok; }, true)].filter(Boolean));
    };
    vul(); return el('div', { className: 'ba-vak' }, el('h3', {}, ic('kroon'), el('span', { textContent: 'Alleen voor jou als baas' })), vak);
  });

  // ---------- het paneel ----------
  const dag = d => { const t = new Date(d); return isNaN(t) ? '' : t.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }); };
  async function naar(r) {
    const vak = PBLijst.within(r, 50); await PBLijst.need(vak); await M.load(vak); const b = PBLijst.bins.find(x => x.id === r.t); if (!b) return A.toast('Dit toilet staat niet meer in de lijst.');
    A.go('kaart'); A.choose(b); A.show([b], 17);
  }
  async function open() {
    A.openPage('CEO-paneel', v => {
      const host = el('div', { className: 'ba' }, el('p', { className: 'uitleg', textContent: 'Even laden…' })); v.append(host);
      M.call('binloo_account_baas_stand').then(d => {
        const tegel = (n, t) => el('div', { className: 'ba-tegel' }, el('b', { textContent: A.count(+n || 0) }), el('span', { textContent: t }));
        const lijst = (titel, rijen, icoon, tekst, sub) => [el('h3', {}, el('span', { textContent: titel }), ' ', el('span', { className: 'ba-n', textContent: String(rijen.length) })), rijen.length ? el('ul', { className: 'lijst pijlen' }, rijen.map(r => A.action(icoon, tekst(r), sub(r), () => naar(r)))) : el('p', { className: 'uitleg', textContent: 'Niets op dit moment.' })];
        const rij = k => (Array.isArray(d?.[k]) ? d[k] : []).filter(r => r && typeof r.t === 'string' && Number.isFinite(r.lat) && Number.isFinite(r.lon)), keer = r => `${r.n} keer, laatst op ${dag(r.on)}`;
        host.replaceChildren(el('div', { className: 'ba-tegels' }, tegel(d.accounts, 'accounts'), tegel(d.plus, 'met Plus'), tegel(d.verkocht, 'keer verkocht'), tegel(d.groepen, 'groepen nu'), tegel(d.sterren, 'keer sterren'), tegel(d.toegevoegd, 'toegevoegd')),
          el('p', { className: 'uitleg', textContent: 'Tik op een toilet en dan op Meer info. Daar kun je het verbergen, goedkeuren of opschonen.' }),
          ...lijst('Wacht op goedkeuring', rij('nieuw'), 'plusvak', r => r.soort === 'water' ? 'Nieuw waterpunt' : 'Nieuw toilet', r => `Toegevoegd op ${dag(r.on)}`), ...lijst('Kapot of dicht gemeld', rij('kapot'), 'info', () => 'Toilet', keer), ...lijst('Volgens bezoekers weg', rij('weg'), 'kruis', () => 'Toilet', keer),
          ...lijst('Laatste sterren', rij('beoordeeld'), 'ster', r => `${(+r.g).toFixed(1).replace('.', ',')} van 5`, keer), ...lijst('Door jou verborgen', rij('verborgen'), 'xa-oog', r => r.naam || 'Toilet', r => `Verborgen op ${dag(r.on)}`));
      }, e => host.replaceChildren(el('p', { className: 'uitleg', textContent: e.code === 'GEEN_BAAS' ? FOUT : e.message })));
    });
  }
  A.addMore(2, () => ben() ? [el('ul', { className: 'lijst pijlen' }, A.action('kroon', 'CEO-paneel', 'Jij bent de baas van Pinloo', open))] : []);
  addEventListener('binloo-account', kijk);
  Promise.resolve(A.ready).catch(() => {}).then(() => S.back).then(kijk);
})();
