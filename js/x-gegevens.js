// Jouw gegevens: een kopie maken, terugzetten en alles wissen. En wat je account van dit toestel bewaart (PBKopie).
(function () {
  'use strict';
  const A = window.PBApp; if (!A) return;
  const { el, btn } = A, NOTE = 'pb_x_gegevens_melding', MAIN = 'pb_v3', TERUG = 'pb_x_terug';
  const okId = s => typeof s === 'string' && /^\w{1,12}\/\d{1,16}$/.test(s), okWaar = w => Array.isArray(w) && w.length === 2 && w.every(Number.isFinite);
  const schoon = (ids, waar) => { const saved = [...new Set((Array.isArray(ids) ? ids : []).filter(okId))].slice(0, 2000); return { bewaard: saved, waar: Object.fromEntries(saved.filter(id => okWaar(waar?.[id])).map(id => [id, waar[id]])) }; };
  const terug = () => { try { const p = JSON.parse(localStorage.getItem(TERUG))?.plekken; return Array.isArray(p) ? p : []; } catch { return []; } };
  window.PBKopie = {
    read: () => { const o = A.own; return schoon(o.saved, o.where); },
    clean: ver => schoon(ver?.toiletten, ver?.toiletplek),   // de velden van de oude app laten we met rust
    put(o) { A.setOwn({ saved: o.bewaard, where: o.waar }); },
    wipe: done => wis(done)
  };
  function opnieuw(tekst) { try { sessionStorage.setItem(NOTE, tekst); } catch { /* dan zonder melding */ } history.replaceState(null, '', location.pathname + location.search); location.reload(); }
  const tekstUit = () => { const o = PBKopie.read(); return JSON.stringify({ app: 'pinloo', versie: 1, ...o, plekken: terug().map(({ f, ...p }) => p) }); };   // zonder foto's, anders wordt de tekst veel te lang
  function zetTerug(tekst) {
    if (!tekst.trim()) throw new Error('Plak eerst je tekst in het vak.');
    let o; try { o = JSON.parse(tekst.slice(tekst.indexOf('{'), tekst.lastIndexOf('}') + 1)); } catch { throw new Error('Deze tekst is niet compleet. Kopieer alles en probeer het nog eens.'); }
    if (o?.app !== 'pinloo') throw new Error('Deze tekst komt niet uit deze app.');
    const hier = PBKopie.read(), erbij = schoon(o.bewaard, o.waar), oud = terug(), nieuw = (Array.isArray(o.plekken) ? o.plekken : []).filter(p => p && typeof p.id === 'string' && !oud.some(x => x.id === p.id)).slice(0, 10 - Math.min(10, oud.length));
    try {
      if (nieuw.length) localStorage.setItem(TERUG, JSON.stringify({ plekken: [...oud, ...nieuw] }));   // x-terug.js controleert ze bij het laden
      PBKopie.put(schoon([...hier.bewaard, ...erbij.bewaard], { ...erbij.waar, ...hier.waar }));
    } catch { throw new Error('Opslaan lukt niet op dit toestel.'); }
    opnieuw('Je kopie is teruggezet.');
  }
  // Eerst uitloggen: anders blijft de sessie bij Supabase bestaan. Wat in je account staat, blijft daar.
  async function wis(done = () => opnieuw('Je gegevens zijn gewist.')) {
    await window.PBSessie?.logout();
    try { await window.PBVrienden?.uit(); await window.PBMens?.wipe(); } catch (e) { return A.toast(e.message); }   // ook wat je in de database zette
    try { Object.keys(localStorage).filter(k => k === MAIN || k === 'pb_v2' || k.startsWith('pb_x_')).forEach(k => localStorage.removeItem(k)); } catch { return A.toast('Wissen lukt niet op dit toestel.'); }
    if (window.caches) for (const n of ['pinloo-kaart', 'pinloo-data', 'prullenbak-kaart', 'prullenbak-data']) await caches.delete(n).catch(() => {});   // laat zien waar je keek
    done();
  }
  function deel() {
    const doos = el('div'), vak = (titel, ...k) => { const h = el('h3', { textContent: titel, tabIndex: -1 }); doos.replaceChildren(el('div', { className: 'gg-vak' }, h, ...k)); h.focus({ preventScroll: true }); };
    const menu = () => doos.replaceChildren(el('ul', { className: 'lijst' },
      A.action('kopie', 'Maak een kopie', 'Handig bij een nieuwe telefoon', () => { const t = el('textarea', { readOnly: true, rows: 4, value: tekstUit(), 'aria-label': 'Jouw gegevens als tekst', onclick: () => t.select() });
        vak('Jouw gegevens als tekst', el('p', { textContent: 'Kopieer de tekst en bewaar hem, bijvoorbeeld in Notities. Je bewaarde toiletten en je plekken zitten erin, zonder foto’s.' }), t, btn('Kopieer de tekst', 'kopie', () => { t.select(); A.copy(t.value, 'Gekopieerd. Bewaar de tekst op een veilige plek.'); }, 'hoofd'), btn('Klaar', null, menu)); }),
      A.action('terug', 'Zet een kopie terug', 'Plak je bewaarde tekst', () => { const t = el('textarea', { rows: 4, placeholder: 'Plak hier je tekst', 'aria-label': 'Plak hier je tekst', autocomplete: 'off', spellcheck: false }), mis = el('p', { className: 'fout', role: 'alert' });
        vak('Zet een kopie terug', el('p', { textContent: 'We voegen de kopie toe. Wat je al hebt, blijft staan.' }), t, mis, btn('Zet terug', 'check', () => { try { mis.textContent = ''; zetTerug(t.value); } catch (e) { mis.textContent = e.message; } }, 'hoofd'), btn('Annuleer', null, menu)); }),
      A.action('wis', 'Wis mijn gegevens', 'Verwijder alles van dit toestel', () => vak('Alles wissen?', el('p', { textContent: 'Je bewaarde toiletten, je plekken met foto’s en je instellingen gaan weg van dit toestel. Ook je sterren en wat je zonder account toevoegde. Je kunt dit niet terugdraaien.' }), window.PBSessie?.user && el('p', { textContent: 'Je wordt ook uitgelogd. Wat in je account staat, blijft daar.' }), btn('Nee, bewaar alles', null, menu), btn('Ja, wis alles', 'wis', () => wis(), 'knop-rood')))));
    menu(); return doos;
  }
  A.addMore(95, () => el('ul', { className: 'lijst' }, A.action('kopie', 'Mijn gegevens', 'Kopie maken of wissen', () => A.openPage('Mijn gegevens', v => v.append(deel())))));
  try { const m = sessionStorage.getItem(NOTE); if (m) { sessionStorage.removeItem(NOTE); A.toast(m); } } catch { /* geen opslag */ }
})();
