// CEO-paneel: alleen voor wie in private.beheer staat. De server controleert dat bij elke actie; hier bepalen we alleen of je de knoppen ziet.
(function () {
  'use strict';
  const A = window.PBApp, S = window.PBSessie, M = window.PBMens; if (!A || !S || !M) return;
  const { el, ic, btn } = A, mem = A.data('baas', { id: '' });
  A.addIcon('kroon', '<path d="M4 18h16M4.500 14.500 3 6.500l5 3.500 4-6 4 6 5-3.500-1.500 8z"/>');
  const ben = () => !!S.user && mem.v.id === S.user.id;
  window.PBBaas = { ben };

  // ---------- instellingen die voor iedereen gelden ---------- de server houdt zich er zelf ook aan; hier passen we het scherm aan
  const inst = A.data('instel', { v: {} }), aan = (k, anders) => typeof inst.v.v?.[k] === 'boolean' ? inst.v.v[k] : anders, bericht = () => typeof inst.v.v?.bericht === 'string' ? inst.v.v.bericht.trim() : '';
  window.PBInstel = { aan };
  const balk = el('div', { id: 'baas-bericht', hidden: true, role: 'status' }), gelezen = A.data('bericht', { weg: '' }); document.getElementById('top').append(balk);
  function pasToe(v) {
    if (v && typeof v === 'object') { inst.v.v = v; inst.save(); } const t = bericht();
    balk.hidden = !t || gelezen.v.weg === t; balk.replaceChildren(...(t ? [ic('info'), el('span', { textContent: t, translate: false }), el('button', { type: 'button', 'aria-label': 'Sluit bericht', onclick: () => { gelezen.v.weg = t; gelezen.save(); balk.hidden = true; } }, ic('kruis'))] : []));
    const k = document.getElementById('toilet-erbij'); if (k) k.hidden = !aan('toevoegen', true) && !ben(); dispatchEvent(new Event('binloo-nieuw'));
  }
  const haalInstel = () => M.call('binloo_instel').then(pasToe, () => {});
  async function kijk() {
    const id = S.user?.id, was = ben(); let ja = false; if (id) try { ja = await M.call('binloo_account_baas') === true; } catch { return; }   // geen internet: wat we al wisten
    if (S.user?.id !== id) return; mem.v.id = ja ? id : ''; mem.save(); if (was !== ben()) pasToe(); if (was !== ben() && A.tab === 'meer' && !A.depth) A.render();
  }
  const doe = async (wat, b, klaar) => {
    const args = { p_wat: wat, p_target: b.id, p_lat: b.lat, p_lon: b.lon, p_naam: A.naam(b) }, snel = { verberg: ['dicht', { t: b.id }], toon: ['dicht', null], sterren: ['sterren', null], aanvul: ['infos', null], meldingen: ['reports', null] }[wat];
    try { if (snel) await M.direct(b, ...snel, 'binloo_account_baas_doe', args); else { await M.call('binloo_account_baas_doe', args); await M.ververs(b).catch(() => {}); } } catch (e) { A.toast(e.message); return false; }
    A.toast(klaar); return true;
  };
  // Wat je niet terug kunt draaien, vraagt om een tweede tik.
  const knop = (tekst, icoon, werk, zeker) => { let klaar = !zeker; const k = btn(tekst, icoon, async () => { if (!klaar) { klaar = true; k.querySelector('span:last-child').textContent = 'Zeker weten? Tik nog eens'; k.classList.add('knop-rood'); return; } k.disabled = true; if (!await werk()) k.disabled = false; }); return k; };

  // ---------- bij een toilet, onder Meer info ----------
  A.addInfo(90, b0 => {
    if (!ben() || !M.can(b0)) return null; const vak = el('div', { className: 'ba-knoppen' });
    const vul = () => {
      const b = PBLijst.bins.find(x => x.id === b0.id) || b0, werk = (wat, klaar) => async () => { const ok = await doe(wat, b, klaar); if (ok) vul(); return ok; };
      vak.replaceChildren(...[btn('Pas aan: prijs, tijden, voor wie', 'pen', () => A.vulAan?.(b0)), b.verborgen ? knop('Zet terug op de kaart', 'xa-oog', werk('toon', 'Hij staat weer op de kaart.')) : knop('Verberg voor iedereen', 'kruis', werk('verberg', 'Verborgen. Terugzetten kan altijd.')),
        b.mens?.pending && knop('Keur goed', 'check', werk('goed', 'Goedgekeurd. Hij staat nu vast op de kaart.')), b.ster?.n && knop('Wis alle sterren', 'ster', werk('sterren', 'De sterren zijn weg.'), true),
        (b.meld || b.seen?.weg) && knop('Wis meldingen', 'info', werk('meldingen', 'De meldingen zijn weg.'), true), b.aanvul && knop('Wis aanvullingen', 'pen', werk('aanvul', 'De aanvullingen zijn weg.'), true),
        b.mens && knop('Verwijder dit toilet', 'wis', async () => { const ok = await doe('weg', b, 'Verwijderd.'); if (ok) A.go('kaart'); return ok; }, true)].filter(Boolean));
    };
    vul(); return el('div', { className: 'ba-vak' }, el('h3', {}, ic('kroon'), el('span', { textContent: 'Alleen voor jou als baas' })), vak);
  });

  // ---------- instellingen ----------
  const RIJ = [['toevoegen', true, 'Toiletten toevoegen', 'Bezoekers mogen nieuwe toiletten op de kaart zetten'], ['keuren', false, 'Eerst goedkeuren', 'Nieuwe toiletten zijn pas zichtbaar als jij ze goedkeurt'], ['sterren', true, 'Sterren geven', 'Uit: niemand ziet of geeft sterren'],
    ['groepen', true, 'Vriendengroepen maken', 'Groepen die er al zijn, lopen gewoon door'], ['plus_gratis', false, 'Plus gratis voor iedereen', 'Handig voor een actie. Alleen voor wie is ingelogd']];
  const zet = (k, w) => M.call('binloo_account_baas_zet', { p_wat: k, p_waarde: w }).then(v => { pasToe(v); if (k === 'plus_gratis') window.PBPlus?.kijk(); });
  function instellingen() {
    A.openPage('Regels voor iedereen', v => {
      const veld = el('textarea', { className: 'ba-tekst', maxLength: 160, rows: 3, placeholder: 'Bijvoorbeeld: fijne jaarwisseling!', 'aria-label': 'Bericht voor iedereen', value: bericht() });
      const plaats = (tekst, klaar) => async () => { try { await zet('bericht', tekst()); veld.value = bericht(); A.toast(klaar); } catch (e) { A.toast(e.message); } };
      v.append(el('p', { className: 'uitleg', textContent: 'Wat je hier kiest, geldt meteen voor alle gebruikers.' }),
        el('div', { className: 'in-groep' }, RIJ.map(([k, anders, titel, sub]) => A.schakelrij(titel, sub, aan(k, anders), async w => { try { await zet(k, w); A.toast('Bewaard. Dit geldt nu voor iedereen.'); return true; } catch (e) { A.toast(e.message); return false; } }))),
        el('h3', { textContent: 'Bericht voor iedereen' }), el('div', { className: 'gg-vak' }, el('p', { className: 'uitleg', textContent: 'Dit staat boven aan de kaart, tot iemand het wegtikt.' }), veld,
        btn('Zet bericht op de kaart', 'check', plaats(() => veld.value.replace(/\s+/g, ' ').trim(), 'Je bericht staat op de kaart.'), 'hoofd'), btn('Haal bericht weg', 'kruis', plaats(() => '', 'Het bericht is weg.'))));
    });
  }
  // Een toilet neerzetten zonder er te staan: in het midden van de kaart.
  async function hier(soort) {
    const c = A.map.getCenter(), p = { lat: +c.lat.toFixed(6), lon: +c.lng.toFixed(6) };
    try { const id = await M.call('binloo_account_baas_erbij', { p_type: soort, p_lat: p.lat, p_lon: p.lon }); await M.ververs(p); await naar({ t: 'mens/' + id, ...p }); A.toast('Toegevoegd. Hij staat meteen vast op de kaart.'); } catch (e) { A.toast(e.message); }
  }
  window.PBBaas.knoppen = soort => ben() ? [btn('Zet in het midden van de kaart (baas)', 'kroon', () => hier(soort()))] : [];

  // ---------- het paneel ----------
  const dag = d => { const t = new Date(d); return isNaN(t) ? '' : t.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }); };
  async function naar(r) {
    const vak = PBLijst.within(r, 50); await PBLijst.need(vak); await M.load(vak); const b = PBLijst.bins.find(x => x.id === r.t); if (!b) return A.toast('Dit toilet staat niet meer in de lijst.');
    A.go('kaart'); A.choose(b); A.show([b], 17);
  }
  const BRON = { direct: 'Rechtstreeks', app: 'Beginscherm', google: 'Google en andere zoekers', gids: 'Onze plaatspagina\'s', gedeeld: 'Gedeeld toilet', vrienden: 'Uitnodiging van een vriend', site: 'Andere website', tiktok: 'TikTok', instagram: 'Instagram', whatsapp: 'WhatsApp', poster: 'Poster', festival: 'Festival', anders: 'Anders' };
  function bezoek(rijen) {
    const l = (Array.isArray(rijen) ? rijen : []).filter(r => r && +r.m > 0), echt = l.filter(r => r.b !== 'plus-bekeken'), som = k => echt.reduce((a, r) => a + (+r[k] || 0), 0), plus = l.find(r => r.b === 'plus-bekeken');
    return [el('h3', { textContent: 'Bezoek' }), el('div', { className: 'ba-tegels' }, [['v', 'vandaag'], ['w', '7 dagen'], ['m', '30 dagen']].map(([k, t]) => el('div', { className: 'ba-tegel' }, el('b', { textContent: A.count(som(k)) }), el('span', { textContent: t })))),
      echt.length ? el('ul', { className: 'lijst' }, echt.map(r => el('li', { className: 'item' }, el('span', { className: 't' }, el('b', { textContent: BRON[r.b] || BRON.anders }), el('small', { textContent: `${A.count(+r.v || 0)} vandaag, ${A.count(+r.m)} in 30 dagen` }))))) : el('p', { className: 'uitleg', textContent: 'Nog geen bezoek geteld.' }),
      el('p', { className: 'uitleg', textContent: `${A.count(+plus?.m || 0)} keer Plus bekeken in 30 dagen. Een toestel telt één keer per dag. Jij telt niet mee.` })];
  }
  async function open() {
    A.openPage('CEO-paneel', v => {
      const host = el('div', { className: 'ba' }, el('p', { className: 'uitleg', textContent: 'Even laden…' })); v.append(host);
      M.call('binloo_account_baas_stand').then(d => {
        const tegel = (n, t) => el('div', { className: 'ba-tegel' }, el('b', { textContent: A.count(+n || 0) }), el('span', { textContent: t }));
        const lijst = (titel, rijen, icoon, tekst, sub) => [el('h3', {}, el('span', { textContent: titel }), ' ', el('span', { className: 'ba-n', textContent: String(rijen.length) })), rijen.length ? el('ul', { className: 'lijst pijlen' }, rijen.map(r => A.action(icoon, tekst(r), sub(r), () => naar(r)))) : el('p', { className: 'uitleg', textContent: 'Niets op dit moment.' })];
        const rij = k => (Array.isArray(d?.[k]) ? d[k] : []).filter(r => r && typeof r.t === 'string' && Number.isFinite(r.lat) && Number.isFinite(r.lon)), keer = r => `${r.n} keer, laatst op ${dag(r.on)}`;
        host.replaceChildren(el('div', { className: 'ba-tegels' }, tegel(d.accounts, 'accounts'), tegel(d.plus, 'met Plus'), tegel(d.verkocht, 'keer verkocht'), tegel(d.groepen, 'groepen nu'), tegel(d.sterren, 'keer sterren'), tegel(d.toegevoegd, 'toegevoegd')),
          ...bezoek(d.bezoek),
          el('ul', { className: 'lijst pijlen' }, A.action('tandwiel', 'Regels voor iedereen', 'Aan, uit, goedkeuren en een bericht', instellingen)),
          el('p', { className: 'uitleg', textContent: 'Tik op een toilet en dan op Meer info. Daar kun je het verbergen, goedkeuren of opschonen.' }),
          ...lijst('Wacht op goedkeuring', rij('nieuw'), 'plusvak', r => r.soort === 'water' ? 'Nieuw waterpunt' : 'Nieuw toilet', r => `Toegevoegd op ${dag(r.on)}`), ...lijst('Kapot of dicht gemeld', rij('kapot'), 'info', () => 'Toilet', keer), ...lijst('Volgens bezoekers weg', rij('weg'), 'kruis', () => 'Toilet', keer),
          ...lijst('Laatste sterren', rij('beoordeeld'), 'ster', r => `${(+r.g).toFixed(1).replace('.', ',')} van 5`, keer), ...lijst('Door jou verborgen', rij('verborgen'), 'xa-oog', r => r.naam || 'Toilet', r => `Verborgen op ${dag(r.on)}`));
      }, e => host.replaceChildren(el('p', { className: 'uitleg', textContent: e.message })));
    });
  }
  A.addMore(2, () => ben() ? [el('ul', { className: 'lijst pijlen' }, A.action('kroon', 'CEO-paneel', 'Jij bent de baas van Pinloo', open))] : []);
  pasToe(); haalInstel(); addEventListener('binloo-account', kijk);
  Promise.resolve(A.ready).catch(() => {}).then(() => S.back).then(kijk);
})();
