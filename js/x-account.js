// Account: inloggen met Google. Niet verplicht. Je bewaarde bakken en telling staan dan op al je telefoons.
(function () {
  'use strict';
  const A = window.PBApp, S = window.PBSessie; if (!A || !S) return;
  const { el, btn } = A, BASIS = 'pb_x_basis';
  A.addIcon('persoon', '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500a7.500 7.500 0 0 1 15 0"/>');
  let kan = false, bezig = null, stand = '', stil = 0;
  const lees = () => { try { const o = JSON.parse(localStorage.getItem(BASIS)); return o?.id === S.user?.id && Array.isArray(o?.bewaard) ? new Set(o.bewaard) : new Set(); } catch { return new Set(); } };
  // Samenvoegen. Weggooien telt altijd op. Een bewaarde bak verdwijnt als hij de vorige keer nog op beide plekken stond en nu ergens weg is.
  async function gelijk() {
    if (!S.user || !await S.token()) return false;
    const ver = await PBMens.call('binloo_account'), hier = PBKopie.read(), daar = PBKopie.clean(ver), oud = lees();
    const weg = id => oud.has(id) && !(hier.bewaard.includes(id) && daar.bewaard.includes(id)), bewaard = [...new Set([...hier.bewaard, ...daar.bewaard])].filter(id => !weg(id));
    const log = new Map(daar.weggegooid); for (const [t, k] of hier.weggegooid) if (k || !log.has(t)) log.set(t, k);
    const uit = PBKopie.clean({ app: 'prullenbak-zoeker', versie: 1, weggegooid: [...log].sort((a, b) => a[0] - b[0]), bewaard, waar: Object.fromEntries(bewaard.map(id => [id, hier.waar[id] || daar.waar[id]]).filter(x => x[1])) });
    const zelfde = (a, b) => JSON.stringify([a.weggegooid, [...a.bewaard].sort()]) === JSON.stringify([b.weggegooid, [...b.bewaard].sort()]);
    if (!zelfde(uit, hier)) PBKopie.put(uit);
    if (!ver || !zelfde(uit, daar)) await PBMens.call('binloo_account_save', { p_data: uit });
    try { localStorage.setItem(BASIS, JSON.stringify({ id: S.user.id, bewaard })); } catch { /* vol */ }
    return true;
  }
  const bij = () => bezig ||= gelijk().then(ok => { stil = Date.now(); if (ok) stand = 'Alles is bijgewerkt.'; }, e => { stand = e.code === 'NIET_INGELOGD' ? 'Log opnieuw in.' : 'Bijwerken lukt nu niet. We proberen het later nog eens.'; if (e.code === 'NIET_INGELOGD') S.forget(); }).finally(() => { bezig = null; });

  function pagina() {
    A.openPage('Account', v => {
      const u = S.user;
      if (!u) return v.append(el('p', { className: 'uitleg', textContent: 'Met een account staan je bewaarde bakken, je telling en je badges op al je telefoons. Het hoeft niet: de app werkt ook zonder.' }),
        btn('Ga verder met Google', 'persoon', () => S.login().catch(() => A.toast('Inloggen lukt niet in deze browser.')), 'hoofd'),
        el('p', { className: 'uitleg onder' }, 'Heb je nog geen account? Dan maken we er een. We krijgen je naam, je e-mailadres en je profielfoto van Google, niet je wachtwoord. ', el('a', { href: 'privacy.html', textContent: 'Lees meer over privacy' })));
      const status = el('p', { className: 'uitleg', role: 'status', textContent: stand || 'Even bijwerken…' }), doos = el('div');
      const knoppen = () => doos.replaceChildren(
        btn('Uitloggen', null, async () => { await S.logout(); stand = ''; PBMens.fresh(); A.toast('Je bent uitgelogd.'); A.closePage(); }),
        btn('Verwijder mijn account', 'xb-wis', () => { doos.replaceChildren(el('p', { textContent: 'Je account en alles wat erbij hoort gaan weg. Wat op dit toestel staat, blijft. Je kunt dit niet terugdraaien.' }), btn('Nee, behoud mijn account', null, knoppen), btn('Ja, verwijder mijn account', 'xb-wis', verwijder, 'xb-rood')); doos.querySelector('button').focus(); }));
      v.append(el('div', { className: 'lijst' }, el('div', { className: 'item' }, el('span', { className: 'bol' }, A.ic('persoon')), el('span', { className: 't', translate: 'no' }, el('b', { textContent: u.name || u.mail }), u.name && el('small', { textContent: u.mail })))), status, doos);
      knoppen(); bij().then(() => { if (status.isConnected) { if (S.user) status.textContent = stand; else pagina(); } });
    });
  }
  async function verwijder() {
    try { if (!await S.token()) throw new Error('Dat lukt nu niet. Heb je internet?'); await PBMens.call('binloo_account_delete'); } catch (e) { return A.toast(e.message); }
    S.forget(); stand = ''; try { localStorage.removeItem(BASIS); } catch { /* geen opslag */ } PBMens.fresh(); A.toast('Je account is verwijderd.'); A.closePage();
  }
  A.addMore(2, () => { const u = S.user; return (u || kan) && [el('ul', { className: 'lijst' }, A.action('persoon', u ? 'Account' : 'Inloggen', u ? 'Je bent ingelogd' : 'Bewaarde bakken en badges op al je telefoons', pagina))]; });
  S.available().then(x => { kan = x; if (x && !S.user && A.tab === 'meer') A.render(); });
  S.back.then(async () => {
    const n = S.note; if (n) A.toast(n); if (!S.user) return;
    if (n) { await PBMens.link().catch(() => {}); PBMens.fresh(); if (A.tab === 'meer') A.render(); }
    bij();
  });
  A.on('thrown', () => { if (S.user) setTimeout(bij, 500); }); A.on('saved', () => { if (S.user) bij(); });
  document.addEventListener('visibilitychange', () => { if (S.user && !document.hidden && Date.now() - stil > 60000) bij(); });
})();
