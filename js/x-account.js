// Account: een naam en een wachtwoord, of Google als dat aanstaat. Niet verplicht. Je bewaarde bakken, telling en badges staan dan op al je telefoons.
// De sessie zelf zit in js/sessie.js. Een wachtwoord of herstelcode komt nooit in de opslag van het toestel.
(function () {
  'use strict';
  const A = window.PBApp, S = window.PBSessie; if (!A || !S) return;
  const { el, btn, ic } = A, BASIS = 'pb_x_basis', MELDING = 'pb_x_account_melding', STUK = 'Dat lukt nu niet. Probeer het later nog eens.';
  A.addIcon('persoon', '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500a7.500 7.500 0 0 1 15 0"/>');
  A.addIcon('xa-sleutel', '<circle cx="8" cy="15.500" r="4.500"/><path d="M11.300 12.200 19.500 4M16 7.500l3 3"/>');
  A.addIcon('xa-uit', '<path d="M14 4H5.500v16H14M10 12h10.500M16.500 8l4 4-4 4"/>');
  A.addIcon('xa-oog', '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>');
  A.addIcon('xa-oog-dicht', '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM4 20 20 4"/>');
  A.addIcon('xa-bij', '<path d="M20 11.500a8 8 0 0 0-14.500-4L4 9.500M4 4.500v5h5M4 12.500a8 8 0 0 0 14.500 4l1.500-2M20 19.500v-5h-5"/>');

  // ---------- bijwerken ----------
  let ik = S.user?.id || null, bezig = null, weer = false, stand = '', stil = 0;   // stand: '', bezig, ok of fout
  const basis = () => { try { const o = JSON.parse(localStorage.getItem(BASIS)); return o && o.id === S.user?.id ? o : {}; } catch { return {}; } };
  // Samenvoegen. Weggooien telt altijd op. Een bewaarde bak verdwijnt als hij de vorige keer nog op beide plekken stond en nu ergens weg is.
  async function gelijk() {
    const id = S.user?.id; if (!id || !await S.token()) return false;
    const ver = await PBMens.call('binloo_account'); if (S.user?.id !== id) return false;   // ondertussen uitgelogd
    const hier = PBKopie.read(), daar = PBKopie.clean(ver), vorige = basis().bewaard, oud = new Set(Array.isArray(vorige) ? vorige : []);
    const weg = id => oud.has(id) && !(hier.bewaard.includes(id) && daar.bewaard.includes(id)), bewaard = [...new Set([...hier.bewaard, ...daar.bewaard])].filter(id => !weg(id));
    const log = new Map(daar.weggegooid); for (const [t, k] of hier.weggegooid) if (k || !log.has(t)) log.set(t, k);
    const uit = PBKopie.clean({ app: 'prullenbak-zoeker', versie: 1, weggegooid: [...log].sort((a, b) => a[0] - b[0]), bewaard, waar: Object.fromEntries(bewaard.map(id => [id, hier.waar[id] || daar.waar[id]]).filter(x => x[1])),
      mee: Object.fromEntries(Object.keys(hier.mee).map(k => [k, Math.max(hier.mee[k], daar.mee[k])])) });
    const zelfde = (a, b) => JSON.stringify([a.weggegooid, [...a.bewaard].sort(), a.mee]) === JSON.stringify([b.weggegooid, [...b.bewaard].sort(), b.mee]);
    if (!zelfde(uit, hier)) PBKopie.put(uit);
    if (!ver || !zelfde(uit, daar)) await PBMens.call('binloo_account_save', { p_data: uit });
    if (S.user?.id !== id) return false;
    try { localStorage.setItem(BASIS, JSON.stringify({ id, bewaard, op: Date.now() })); } catch { /* vol */ }
    return true;
  }
  // Geeft true als alles in je account staat.
  function bij() {
    if (bezig) { weer = true; return bezig; }
    stand = 'bezig'; toonStand();
    return bezig = (async () => { let ok; do { weer = false; ok = await gelijk(); } while (weer); return ok; })()
      .catch(e => { if (e.code === 'NIET_INGELOGD') S.forget(); return false; })
      .then(ok => {
        bezig = null; stil = Date.now(); stand = ok ? 'ok' : 'fout';
        if (ik && !S.user) { ik = null; stand = ''; scherm = 'in'; bericht = 'Log opnieuw in.'; vul(); rijBij(); } else toonStand();
        return ok;
      });
  }
  // Net ingelogd: wat je hier al had toegevoegd, hoort nu bij je account.
  async function erIn() { ik = S.user?.id || null; if (!ik) return; stand = 'bezig'; rijBij(); await PBMens.link().catch(() => {}); PBMens.fresh(); dispatchEvent(new Event('binloo-account')); await bij(); }
  function wanneer() {
    const op = basis().op; if (!op) return 'Alles is bijgewerkt.'; if (Date.now() - op < 60000) return 'Zojuist bijgewerkt.';
    const d = new Date(op), tijd = d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString() ? `Vandaag bijgewerkt om ${tijd}.` : `Bijgewerkt op ${d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' })} om ${tijd}.`;
  }

  // ---------- rij in Meer en Instellingen ----------
  // Alleen als inloggen echt kan. Tot die tijd is de lijst leeg en verborgen; komt het antwoord later, dan vullen we hem zonder het scherm opnieuw te tekenen.
  let google = false, gevraagd = false; const kan = () => !!(S.user || code || S.naamKan || google);
  const letter = u => el('span', { className: 'bol xa-letter', translate: false, 'aria-hidden': 'true', textContent: ([...(u.name || u.mail || '?')][0]).toUpperCase() });
  function rij() {
    const u = S.user;
    return u ? el('li', {}, el('button', { type: 'button', className: 'item', onclick: heen }, letter(u), el('span', { className: 't' }, el('b', { translate: false, textContent: u.name || u.mail }), el('small', { textContent: onder() }))))
      : A.action('persoon', S.naamKan ? 'Inloggen of account maken' : 'Inloggen', 'Bewaarde bakken en badges op al je telefoons', heen);
  }
  const vulRij = ul => { ul.hidden = !kan(); ul.replaceChildren(...(kan() ? [rij()] : [])); return ul; };
  const onder = () => code ? 'Bewaar je herstelcode' : stand === 'fout' ? 'Bijwerken lukt nu niet' : 'Je bent ingelogd';
  const rijBij = () => document.querySelectorAll('.xa-rij').forEach(vulRij);

  // ---------- formulieren ----------
  let nr = 0;
  // Een veld met uitleg en een plek voor de fout eronder. keur(waarde) geeft een zin als het nog niet klopt.
  function veld(label, { uitleg, geheim, keur, goed, ...attrs }) {
    const id = 'xa-' + ++nr, input = el('input', { id, type: geheim ? 'password' : 'text', 'aria-describedby': `${id}-u ${id}-f` });
    for (const [k, v] of Object.entries({ autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', ...attrs })) if (k === 'value') input.value = v; else input.setAttribute(k, v);
    const mis = el('p', { id: id + '-f', className: 'xa-fout', role: 'alert' }), hulp = el('p', { id: id + '-u', className: 'xa-hulp', textContent: uitleg || '' }), doos = el('div', { className: 'xa-invoer' }, input);
    const fout = t => { mis.textContent = t || ''; if (t) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); };
    input.addEventListener('input', () => { fout(''); if (goed) hulp.classList.toggle('goed', goed(input.value)); });
    let toon; const zie = aan => { input.type = aan ? 'text' : 'password'; toon.setAttribute('aria-label', aan ? 'Verberg wachtwoord' : 'Toon wachtwoord'); toon.replaceChildren(ic(aan ? 'xa-oog-dicht' : 'xa-oog')); };
    if (geheim) { toon = el('button', { type: 'button', className: 'xa-toon', onclick: () => zie(input.type === 'password') }); zie(false); doos.append(toon); }
    return { input, fout, vak: el('div', { className: 'xa-veld' }, el('label', { htmlFor: id, textContent: label }), doos, hulp, mis), keur: () => keur?.(input.value) || '', dicht: () => geheim && zie(false), get w() { return input.value; } };
  }
  const NAAM = 'Kies een naam van 3 tot 20 tekens: letters, cijfers, - of _.';
  const goedeNaam = n => /^[a-z0-9][a-z0-9_-]{1,18}[a-z0-9]$/.test(n = n.normalize('NFKC').trim().toLowerCase()) && /[a-z]/.test(n), lang = w => [...w.normalize('NFKC')].length >= 10;
  const naamVeld = nieuw => veld('Naam', { autocomplete: 'username', name: 'username', enterkeyhint: 'next', value: naam, uitleg: nieuw && 'Kies een naam. Gebruik liever niet je hele naam.', keur: w => !w.trim() ? 'Vul je naam in.' : nieuw && !goedeNaam(w) && NAAM });
  const oudVeld = (label = 'Wachtwoord') => veld(label, { geheim: true, autocomplete: 'current-password', name: 'password', enterkeyhint: 'go', keur: w => !w && 'Vul je wachtwoord in.' });
  const nieuwVeld = label => veld(label, { geheim: true, autocomplete: 'new-password', name: 'new-password', enterkeyhint: 'go', uitleg: 'Minstens 10 tekens. Drie losse woorden is prima.', goed: lang, keur: w => !lang(w) && 'Gebruik minstens 10 tekens.' });
  // Echte <form>, zodat de telefoon je wachtwoord kan bewaren en invullen. bijCode(code) zegt bij welk veld een fout hoort.
  function formulier(velden, knop, druk, doe, bijCode, ...erbij) {
    const k = el('button', { type: 'submit', className: 'knop hoofd' }, el('span', { textContent: knop })), mis = el('p', { className: 'xa-fout', role: 'alert' }); let loopt = false;
    const zet = aan => { loopt = aan; k.disabled = aan; k.classList.toggle('xa-bezig', aan); k.setAttribute('aria-busy', String(aan)); k.lastChild.textContent = aan ? druk : knop; velden.forEach(v => { v.input.readOnly = aan; }); };
    const f = el('form', { className: 'xa-form', method: 'post', noValidate: true, onsubmit: async e => {
      e.preventDefault(); if (loopt) return; mis.textContent = ''; let eerste = null;
      for (const v of velden) { const t = v.keur(); v.fout(t); if (t) eerste ||= v; }
      if (eerste) return eerste.input.focus();
      velden.forEach(v => v.dicht()); zet(true);
      try { await doe(); zet(false); } catch (x) {
        zet(false); const v = bijCode?.(x.code), t = x.code ? x.message : STUK;
        if (v) { v.fout(t); v.input.focus(); } else mis.textContent = t;
        if (!f.isConnected) A.toast(t);
      }
    } }, velden.map(v => v.vak), mis, k, erbij);
    return f;
  }
  const tekstknop = (t, onclick) => el('button', { type: 'button', className: 'xa-tekst', textContent: t, onclick });

  // ---------- de pagina ----------
  let scherm = 'in', open = '', naam = '', bericht = '', code = null, codeKop = '', host = null, status = null, tellers = null;   // scherm: in, maak of vergeten
  const pagina = () => A.openPage('Account', v => { host = el('div', { className: 'xa' }); v.append(host); vul(); if (S.user && !code && Date.now() - stil > 60000) bij(); });
  const heen = () => { if (!bericht) { open = ''; if (scherm === 'vergeten') scherm = 'in'; } pagina(); };   // vanuit de rij: begin netjes bovenaan
  A.openAccount = heen;
  function vul(naarBoven) {
    if (!host?.isConnected) return; status = tellers = null; host.replaceChildren();
    if (code) toonCode(); else if (S.user) binnen(); else buiten();
    if (naarBoven) { host.closest('.view').scrollTop = 0; const h = host.querySelector('[data-kop]') || host.closest('.view').querySelector('h2'); h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  // Een herstelcode mag je niet missen. Ben je intussen ergens anders in de app, dan gaan we er toch heen.
  function laatZien() { if (host?.isConnected) return vul(true); A.go('meer'); pagina(); }
  const melding = () => bericht ? el('p', { className: 'xa-bericht', role: 'status', textContent: bericht }) : '';
  const naar = s => { scherm = s; bericht = ''; vul(true); };
  const zonderNet = () => el('p', { className: 'xa-bericht xa-net', role: 'status', hidden: navigator.onLine, textContent: 'Je hebt nu geen internet. Inloggen kan zodra je weer verbinding hebt.' });
  for (const n of ['online', 'offline']) addEventListener(n, () => { const m = document.querySelector('.xa-net'); if (m) m.hidden = navigator.onLine; });

  function buiten() {
    if (scherm === 'vergeten' && S.naamKan) return vergeten();
    host.append(el('p', { className: 'uitleg', textContent: 'Met een account staan je bewaarde bakken, je telling en je badges op al je telefoons. Het hoeft niet: de app werkt ook zonder.' }), zonderNet());
    if (S.naamKan) metNaam(); else host.append(melding());
    if (google) host.append(S.naamKan ? el('p', { className: 'xa-of', textContent: 'of' }) : '', btn('Ga verder met Google', 'persoon', () => S.login().catch(() => A.toast('Inloggen lukt niet in deze browser.')), S.naamKan ? '' : 'hoofd'),
      el('p', { className: 'xa-hulp', textContent: 'Heb je nog geen account? Dan maken we er een. We krijgen je naam, je e-mailadres en je profielfoto van Google, niet je wachtwoord.' }));
    else if (!S.naamKan) host.append(el('p', { textContent: 'Inloggen lukt nu niet. Probeer het later nog eens.' }));
    host.append(el('p', { className: 'xa-voet' }, el('a', { href: 'privacy.html', textContent: 'Lees meer over privacy' })));
  }
  function metNaam() {
    const nieuw = scherm === 'maak', n = naamVeld(nieuw), w = nieuw ? nieuwVeld('Wachtwoord') : oudVeld();
    n.input.addEventListener('input', () => { naam = n.w; });
    const keuze = [['in', 'Inloggen'], ['maak', 'Account maken']].map(([s, t]) => el('button', { type: 'button', 'aria-pressed': String(scherm === s), textContent: t, onclick: () => { scherm = s; bericht = ''; vul(); host.querySelector('.keuze [aria-pressed=true]').focus({ preventScroll: true }); } }));
    const f = nieuw
      ? formulier([n, w], 'Maak account', 'Account maken…', async () => { const c = await S.maak(n.w, w.w); klaar(c, 'Je account is klaar', 'Je account is klaar, maar de herstelcode kwam niet aan. Maak hieronder een nieuwe.', 'Je account is klaar. Log nu in.'); }, c => /^NAAM/.test(c) ? n : /^WACHTWOORD/.test(c) && w)
      : formulier([n, w], 'Inloggen', 'Inloggen…', async () => { await S.inloggen(n.w, w.w); naam = bericht = open = ''; erIn(); vul(true); A.toast('Je bent ingelogd.'); }, c => c === 'INLOG_FOUT' && w, tekstknop('Wachtwoord vergeten?', () => naar('vergeten')));
    host.append(el('div', { className: 'keuze twee', role: 'group', 'aria-label': 'Inloggen of account maken' }, keuze), melding(), el('div', { className: 'xa-vak' }, f));
  }
  function vergeten() {
    const n = naamVeld(false), w = nieuwVeld('Nieuw wachtwoord'), c = veld('Herstelcode', { autocomplete: 'off', autocapitalize: 'characters', enterkeyhint: 'next', uitleg: 'Die kreeg je toen je je account maakte.', keur: x => x.replace(/[^a-z0-9]/gi, '').length !== 20 && 'Een herstelcode heeft 20 letters en cijfers.' });
    n.input.addEventListener('input', () => { naam = n.w; }); c.input.classList.add('xa-codeveld');
    host.append(el('h3', { 'data-kop': '', textContent: 'Wachtwoord vergeten' }), el('p', { className: 'uitleg', textContent: 'Met je herstelcode kies je een nieuw wachtwoord.' }), zonderNet(),
      el('div', { className: 'xa-vak' }, formulier([n, c, w], 'Bewaar nieuw wachtwoord', 'Bewaren…', async () => { const x = await S.herstel(n.w, c.w, w.w); klaar(x, 'Je nieuwe wachtwoord is bewaard', 'Je nieuwe wachtwoord is bewaard, maar de nieuwe herstelcode kwam niet aan. Maak hieronder een nieuwe.', 'Je nieuwe wachtwoord is bewaard. Log nu in.'); }, x => x === 'HERSTEL_FOUT' ? c : /^WACHTWOORD/.test(x) && w, tekstknop('Terug naar inloggen', () => naar('in')))),
      el('p', { className: 'uitleg onder', textContent: 'Heb je de code niet meer? Dan kunnen we je account niet openen. Maak dan een nieuw account. Wat op dit toestel staat, zetten we erin.' }));
  }
  // Na maken of herstellen. Eerst de code op het scherm, daarna pas bijwerken.
  function klaar(c, kop, zonderCode, zonderInlog) {
    code = c || null; codeKop = kop; scherm = 'in'; open = !c && S.user ? 'code' : ''; bericht = S.user ? c ? '' : zonderCode : zonderInlog; if (S.user) naam = '';
    laatZien(); rijBij(); erIn();
  }
  function toonCode() {
    host.append(el('div', { className: 'xa-vak xa-codevak' }, el('span', { className: 'xa-rondje', 'aria-hidden': 'true' }, ic('xa-sleutel')), el('h3', { 'data-kop': '', textContent: codeKop }),
      el('p', { textContent: 'Bewaar je herstelcode. Wachtwoord vergeten? Dan kom je alleen met deze code weer binnen. Wij kunnen hem niet opzoeken.' }),
      el('p', { className: 'xa-code', translate: false }, code.split('-').map((d, i, a) => el('span', { textContent: d + (i < a.length - 1 ? '-' : '') }))),
      btn('Kopieer', 'xb-kopie', () => A.copy(code, 'Gekopieerd. Bewaar de code op een veilige plek.'), 'hoofd'), btn('Ik heb hem bewaard', 'check', () => { code = null; vul(true); rijBij(); })));
  }

  function toonStand() {
    document.querySelectorAll('.xa-rij .xa-letter + .t small').forEach(x => { x.textContent = onder(); });
    if (!status?.isConnected) return;
    status.textContent = stand === 'bezig' ? 'Even bijwerken…' : stand === 'fout' ? 'Bijwerken lukt nu niet. We proberen het later nog eens.' : wanneer(); status.nextSibling.disabled = stand === 'bezig'; tel();
  }
  const keer = n => n === 1 ? '1 keer' : `${n} keer`;
  function tel() { const d = PBKopie.read(); [String(d.bewaard.length), keer(d.weggegooid.length), String(PBKopie.badges)].forEach((t, i) => { tellers[i].textContent = t; }); }
  function binnen() {
    const u = S.user, regel = (icoon, t) => { const m = el('span', { className: 'm' }); tellers.push(m); return el('li', { className: 'item' }, el('span', { className: 'bol' }, ic(icoon)), el('span', { className: 't' }, el('b', { textContent: t })), m); };
    tellers = []; status = el('p', { role: 'status' });
    const lijst = el('ul', { className: 'lijst' }, regel('hart', 'Bewaarde bakken'), regel('xb-wis', 'Weggegooid'), regel('xb-veel', 'Badges'));
    host.append(el('div', { className: 'xa-kop' }, letter(u), el('div', {}, el('h3', { translate: false, 'data-kop': '', textContent: u.name || u.mail }), u.mail && u.name ? el('p', { textContent: u.mail, translate: false }) : el('p', { textContent: 'Je bent ingelogd' }))),
      melding(), el('h3', { className: 'groepkop', textContent: 'In je account' }), lijst,
      el('div', { className: 'xa-stand' }, status, el('button', { type: 'button', className: 'xa-tekst', onclick: bij }, ic('xa-bij'), el('span', { textContent: 'Nu bijwerken' }))),
      el('p', { className: 'xa-hulp', textContent: 'Dit gaat vanzelf als je de app opent of iets verandert. Je instellingen blijven op dit toestel.' }));
    if (u.soort === 'naam') host.append(el('h3', { className: 'groepkop', textContent: 'Beveiliging' }), el('ul', { className: 'lijst' }, uitklap('wachtwoord', 'slot', 'Wachtwoord wijzigen', 'Andere telefoons worden uitgelogd', wijzig), uitklap('code', 'xa-sleutel', 'Nieuwe herstelcode', 'Je oude code werkt dan niet meer', nieuweCode)));
    host.append(el('h3', { className: 'groepkop', textContent: 'Uitloggen of stoppen' }), el('ul', { className: 'lijst' }, uitklap('uit', 'xa-uit', 'Uitloggen', 'Alleen op dit toestel', loguit), uitklap('weg', 'xb-wis', 'Verwijder mijn account', 'Met alles wat erin staat', weghalen)));
    toonStand();
  }
  // Regel die eronder opengaat. Er is er steeds één open.
  function uitklap(id, icoon, titel, uitleg, maak) {
    const li = A.action(icoon, titel, uitleg, () => { open = open === id ? '' : id; bericht = ''; const v = host.closest('.view'), y = v.scrollTop; vul(); v.scrollTop = y; const b = host.querySelector(`[data-uitklap=${id}]`); b.focus({ preventScroll: true }); if (open) b.parentElement.scrollIntoView({ block: 'nearest' }); });
    const b = li.firstChild; b.dataset.uitklap = id; b.setAttribute('aria-expanded', String(open === id)); if (open === id) li.append(el('div', { className: 'xa-open' }, maak())); return li;
  }
  // Onzichtbaar, zodat de telefoon weet bij welke naam het wachtwoord hoort.
  const metWie = f => { const i = el('input', { type: 'text', name: 'username', readOnly: true, tabIndex: -1, className: 'weg', value: S.user.name, 'aria-hidden': 'true' }); i.setAttribute('autocomplete', 'username'); f.prepend(i); return f; };
  // Bij wijzigen typ je je wachtwoord nog eens. Kwam de sessie daarbij te vervallen, dan ga je terug naar inloggen.
  const metOud = f => f().catch(x => { if (x.code === 'INLOG_FOUT') x.message = 'Dit wachtwoord klopt niet.'; if (S.user) throw x; ik = null; naam = ''; scherm = 'in'; bericht = x.message; vul(true); rijBij(); });
  function wijzig() {
    const o = oudVeld('Je wachtwoord nu'), n = nieuwVeld('Nieuw wachtwoord'); o.input.setAttribute('enterkeyhint', 'next');
    return metWie(formulier([o, n], 'Bewaar nieuw wachtwoord', 'Bewaren…', () => metOud(async () => { await S.wachtwoord(o.w, n.w); open = ''; vul(); A.toast('Je nieuwe wachtwoord is bewaard.'); host.querySelector('[data-uitklap=wachtwoord]')?.focus({ preventScroll: true }); }), x => x === 'INLOG_FOUT' ? o : /^WACHTWOORD/.test(x) && n));
  }
  function nieuweCode() {
    const o = oudVeld();
    return metWie(formulier([o], 'Maak nieuwe herstelcode', 'Code maken…', () => metOud(async () => { code = await S.nieuweCode(o.w); codeKop = 'Je nieuwe herstelcode'; open = bericht = ''; laatZien(); rijBij(); }), x => x === 'INLOG_FOUT' && o));
  }
  // Een knop die iets doet, laat zien dat hij bezig is en kan dan niet nog eens.
  function doeknop(tekst, icoon, doe, cls) {
    const b = btn(tekst, icoon, async () => { const alle = b.parentElement.querySelectorAll('button'), zet = aan => { alle.forEach(x => { x.disabled = aan; }); b.classList.toggle('xa-bezig', aan); }; zet(true); try { await doe(); } finally { zet(false); } }, cls); return b;
  }
  function eruit(tekst) { ik = code = null; stand = bericht = open = naam = ''; scherm = 'in'; PBMens.fresh(); dispatchEvent(new Event('binloo-account')); if (kan() || !gevraagd) vul(true); else A.closePage(); rijBij(); A.toast(tekst); }
  function loguit() {
    const mis = el('p', { className: 'xa-fout', role: 'alert' });
    return [el('p', { textContent: 'Wil je dit toestel ook leegmaken? Doe dat als het niet je eigen telefoon is. Je bewaarde bakken, telling, badges, onthouden plekken en instellingen gaan dan weg van dit toestel. In je account blijft alles staan, behalve je onthouden plekken en instellingen.' }), mis,
      doeknop('Alleen uitloggen', 'xa-uit', async () => { ik = null; S.logout(); eruit('Je bent uitgelogd.'); }, 'hoofd'),
      doeknop('Uitloggen en leegmaken', 'xb-wis', async () => {
        mis.textContent = ''; if (!await bij()) { if (S.user) mis.textContent = 'We kunnen je account nu niet bijwerken. Daarom maken we dit toestel nog niet leeg. Probeer het later nog eens.'; return; }
        let weg = false; ik = null; await PBKopie.wipe(() => { weg = true; try { sessionStorage.setItem(MELDING, 'Je bent uitgelogd en dit toestel is leeg.'); } catch { /* dan zonder melding */ } history.replaceState(null, '', location.pathname + location.search); location.reload(); });
        if (!weg) eruit('Je bent uitgelogd, maar leegmaken lukte niet. Probeer het bij Jouw resultaten.');
      }, 'xa-rood')];
  }
  const weghalen = () => [el('p', { textContent: 'Je account en alles wat erbij hoort gaan weg. Wat op dit toestel staat, blijft. Je kunt dit niet terugdraaien.' }), btn('Nee, behoud mijn account', null, () => host.querySelector('[data-uitklap=weg]').click()), doeknop('Ja, verwijder mijn account', 'xb-wis', async () => {
    try { if (!await S.token()) throw new Error('Dat lukt nu niet. Controleer je internet.'); await PBMens.call('binloo_account_delete'); } catch (e) { return A.toast(e.message); }
    ik = null; S.forget(); try { localStorage.removeItem(BASIS); } catch { /* geen opslag */ } eruit('Je account is verwijderd.');
  }, 'xb-rood')];

  // ---------- start ----------
  A.addMore(1, () => [vulRij(el('ul', { className: 'lijst pijlen xa-rij' }))]);
  try { const m = sessionStorage.getItem(MELDING); if (m) { sessionStorage.removeItem(MELDING); A.go('meer'); A.toast(m); } } catch { /* geen opslag */ }
  // Pas na het opstarten vragen of inloggen kan. Een formulier waarin je al typt, laten we staan.
  const nagaan = async () => { const was = S.naamKan; google = await S.available(); const nu = await S.naamBestaat(); gevraagd = true; rijBij(); if (!S.user && !code && !naam && (was !== nu || google)) vul(); };
  Promise.resolve(A.ready).catch(() => {}).then(() => setTimeout(nagaan, 800));
  S.back.then(() => { const n = S.note; if (n) A.toast(n); if (!S.user) return; if (n) erIn(); else bij(); });
  A.on('thrown', () => { if (S.user) setTimeout(bij, 500); }); A.on('saved', () => { if (S.user) bij(); });
  addEventListener('binloo-mee', () => { if (S.user) setTimeout(bij, 500); });
  document.addEventListener('visibilitychange', () => { if (S.user && !document.hidden && Date.now() - stil > 60000) bij(); });
  // In- of uitgelogd in een ander tabblad.
  addEventListener('storage', e => { if ((e.key === 'pb_x_sessie' || e.key === null) && (S.user?.id || null) !== ik && !code) { ik = S.user?.id || null; stand = ''; vul(); rijBij(); if (ik) bij(); } });
})();
