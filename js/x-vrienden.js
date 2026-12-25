// Vrienden terugvinden. Een groep maken (tot 24 uur) en meedoen is gratis en kan zonder account. Een groep voor 3 dagen hoort bij Plus.
// Je deelt alleen je laatste plek, alleen met je groep, en alleen zolang deze pagina open op je scherm staat. De groep stopt vanzelf.
(function () {
  'use strict';
  const A = window.PBApp, M = window.PBMens, P = window.PBPlus; if (!A || !M || !P) return;
  const { el, ic, btn } = A, KLEUR = ['#d6336c', '#0b7285', '#b35c00', '#2b8a3e', '#1864ab', '#862e9c', '#c92a2a', '#5c6b00', '#364fc7', '#8a4b2a'];
  A.addIcon('vr', '<circle cx="8.500" cy="8" r="3.500"/><path d="M2 19.500a6.500 6.500 0 0 1 13 0M15.500 4.800a3.500 3.500 0 0 1 0 6.400M17.500 14a6.500 6.500 0 0 1 4.500 5.500"/>');
  A.addIcon('uit-deur', '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9.500"/>'); A.addIcon('vr-vlag', '<path d="M6 21V4M6 5h11l-2.500 3.500L17 12H6"/>'); A.addIcon('vr-qr', '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18v2M18 18h2v2h-2"/>');
  const mem = A.data('vrienden', { code: '', naam: '', deel: true });
  if (!/^[A-HJ-NP-Z2-9]{8}$/.test(mem.v.code)) mem.v.code = '';
  let g = null, klok = 0, bezig = false, fout = '', doos = null, laatst = 0;   // g: de groep zoals de server hem gaf
  const toestel = () => M.device(true), call = (naam, x) => M.call('binloo_groep' + naam, { p_device: toestel(), ...x });
  const kleur = l => KLEUR[l.nr % KLEUR.length], bol = (l, k = '') => { const b = el('span', { className: 'vr-bol' + k, 'aria-hidden': 'true', translate: false, textContent: [...l.naam].slice(0, 2).join('') }); b.style.background = kleur(l); return b; };
  const klokVerschil = () => g ? Date.parse(g.nu) - g.hier : 0, leeftijd = l => l.gezien ? Math.max(0, Date.now() + klokVerschil() - Date.parse(l.gezien)) : Infinity;
  const gezien = l => { const s = leeftijd(l) / 1000; return s === Infinity || l.lat == null ? 'Deelt nu geen plek' : s < 45 ? 'Nu' : s < 3600 ? `${Math.max(1, Math.round(s / 60))} min geleden` : `${Math.round(s / 3600)} uur geleden`; };
  const tijd = t => { const d = new Date(t), u = d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `vandaag om ${u}` : `${d.toLocaleDateString('nl-NL', { weekday: 'long' })} om ${u}`; };
  const vriend = nr => g?.leden.find(l => l.nr === nr);

  // ---------- ophalen en delen ----------
  function zet(d) {
    const had = !!g; if (d && Array.isArray(d.leden)) { d.hier = Date.now(); g = d; if (mem.v.code !== d.code) { mem.v.code = d.code; mem.save(); } }
    else { g = null; if (mem.v.code) { mem.v.code = ''; mem.save(); if (had) A.toast('Je groep is gestopt.'); } }
    if (doel) { const l = doel.punt ? g?.punt : vriend(doel.nr); if (l?.lat != null) { doel.b.lat = l.lat; doel.b.lon = l.lon; A.tikGuide(); } }
    kaart(); vul(); plan(); A.freshStart();
  }
  async function haal() {
    if (bezig || !mem.v.code) return; bezig = true; laatst = Date.now();
    try { const m = A.me, vers = mem.v.deel && m && Date.now() - m.at < 60000; zet(await call('', vers ? { p_lat: m.lat, p_lon: m.lon, p_accuracy: m.acc } : {})); fout = ''; }
    catch (e) { fout = e.message; vul(); plan(); } finally { bezig = false; }
  }
  // Vaak als je kijkt, rustig als je iets anders doet, nooit als het scherm uit is.
  function plan() { clearTimeout(klok); if (!mem.v.code || document.hidden) return; klok = setTimeout(haal, A.tab === 'vrienden' || doel ? 6000 : A.tab === 'kaart' ? 12000 : 30000); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(klok); else if (mem.v.code) { if (mem.v.deel) A.locate().catch(() => {}); haal(); } });
  A.on('place', () => { if (g && mem.v.deel && Date.now() - laatst > 15000) haal(); else if (g) ververs(); });
  async function doe(naam, x) { const d = await call(naam, x); if (d?.fout) throw new Error({ GROEP_WEG: 'Deze groep is gestopt of bestaat niet.', GROEP_VOL: 'Deze groep zit vol. Er passen 20 mensen in.' }[d.fout] || 'Dat lukt nu niet. Probeer het later nog eens.'); zet(d); return d; }

  // ---------- kaart ----------
  const laag = A.mapLayer(); let getekend = '';
  function kaart() {
    const leden = (g?.leden || []).filter(l => !l.ik && l.lat != null), nu = JSON.stringify([leden.map(l => [l.nr, l.naam, l.lat, l.lon, leeftijd(l) > 3e5]), g?.punt]); if (nu === getekend) return; getekend = nu; laag.clear();
    if (g?.punt) laag.marker(g.punt, el('span', { className: 'tr-speld vr-punt' }, ic('vr-vlag')), { size: 44, anchor: [22, 44], title: 'Afspreekpunt', top: 820, onclick: () => loop(g.punt, true) });
    for (const l of leden) laag.marker(l, el('span', { className: 'vr-op' + (leeftijd(l) > 3e5 ? ' oud' : '') }, bol(l), el('b', { textContent: l.naam, translate: false })), { size: [90, 60], anchor: [45, 22], title: l.naam, top: 830, onclick: () => loop(l) });
  }

  // ---------- de pijl ----------
  const steun = el('div'); let doel = null;
  function loop(l, punt) {
    if (!l || l.lat == null) return; const b = { id: 'vriend/' + (punt ? 'punt' : l.nr), lat: l.lat, lon: l.lon }; doel = { b, nr: l.nr, punt }; A.go('kaart');
    A.startGuide(b, { naam: punt ? 'Afspreekpunt' : l.naam, host: steun, nog: () => doel?.b === b });
  }
  A.on('guide', b => { if (b && doel && b !== doel.b || !b) doel = null; plan(); });

  // ---------- pagina ----------
  const namen = () => el('input', { type: 'text', id: 'vr-naam', value: mem.v.naam, maxLength: 16, placeholder: 'Bijvoorbeeld Sam', autocomplete: 'given-name', enterKeyHint: 'done' });
  const goedeNaam = n => /^[\p{L}\p{N}][\p{L}\p{N} '._-]{0,14}[\p{L}\p{N}.]$/u.test(n);
  // Een knop die wacht op de server en een fout eronder laat zien.
  function formulier(naam, tekst, icoon, job) {
    const mis = el('p', { className: 'fout', role: 'alert' }), knop = btn(tekst, icoon, async () => {
      const n = naam.value.trim().replace(/\s+/g, ' '); mis.textContent = ''; if (!goedeNaam(n)) { mis.textContent = 'Kies een naam van 2 tot 16 letters of cijfers.'; return naam.focus(); }
      knop.disabled = true; mem.v.naam = n; mem.v.deel = true; mem.save();
      try { A.locate().catch(() => {}); await job(n); A.go('vrienden'); haal(); } catch (e) { mis.textContent = e.message; } knop.disabled = false;
    }, 'hoofd'); return [mis, knop];
  }
  const weten = () => el('ul', { className: 'vr-weten' }, [['slot', 'Alleen je groep ziet waar je bent, en alleen je laatste plek.'], ['klok', 'De groep stopt vanzelf. Je kunt er altijd eerder uit.'], ['telefoon', 'Je vrienden zien je bewegen zolang Pinloo open op je scherm staat. Daarna zien ze je laatste plek.']].map(([i, t]) => el('li', {}, ic(i), el('span', { textContent: t }))));
  // Tot de volgende ochtend 6 uur, hooguit 24 uur. Is het al bijna ochtend, dan minstens 3 uur.
  function totOchtend() { const nu = new Date(), e = new Date(nu); e.setHours(6, 0, 0, 0); while (e - nu < 3 * 36e5) e.setDate(e.getDate() + 1); return Math.min(24, Math.ceil((e - nu) / 36e5)); }
  function maak() {
    const avond = totOchtend(), nacht = new Date().getHours() < 6; let uren = avond, soort = 0;
    A.openPage('Maak een groep', v => {
      const naam = namen(), keus = el('div', { className: 'keuze', role: 'group', 'aria-label': 'Hoe lang?' }, [[avond, nacht ? 'Vannacht' : 'Vanavond'], [24, '24 uur'], [72, '3 dagen']].map(([u, t], i) => el('button', { type: 'button', 'aria-pressed': String(i === soort), onclick: e => { if (u > 24 && !P.heeft()) return P.open(); uren = u; soort = i; keus.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === e.currentTarget))); stopt(); } }, el('span', { textContent: t }), u > 24 && !P.heeft() ? P.label() : ''))), tot = el('p', { className: 'u-klein vr-tot', role: 'status' }), stopt = () => { tot.textContent = `De groep stopt ${tijd(Date.now() + uren * 36e5)}.`; }; stopt();
      v.append(el('label', { className: 'u-label', htmlFor: 'vr-naam', textContent: 'Hoe noemen je vrienden je?' }), el('div', { className: 'veld' }, naam), el('p', { className: 'u-label', textContent: 'Hoe lang?' }), keus, tot, ...formulier(naam, 'Maak de groep', 'vr', n => doe('_maak', { p_naam: n, p_uren: uren })), weten());
    });
  }
  function meedoen(code) {
    A.openPage(code ? 'Doe mee met de groep' : 'Meedoen met een code', v => {
      const naam = namen(), veld = el('input', { type: 'text', id: 'vr-code', value: code || '', maxLength: 9, placeholder: 'ABCD2345', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false });
      v.append(code ? el('p', { className: 'uitleg', textContent: 'Je vrienden willen je kunnen terugvinden. Jij ziet hen dan ook.' }) : '', ...(code ? [] : [el('label', { className: 'u-label', htmlFor: 'vr-code', textContent: 'De code van je groep' }), el('div', { className: 'veld' }, veld)]),
        el('label', { className: 'u-label', htmlFor: 'vr-naam', textContent: 'Hoe noemen je vrienden je?' }), el('div', { className: 'veld' }, naam), ...formulier(naam, 'Doe mee', 'check', n => doe('_erbij', { p_code: code || veld.value, p_naam: n })), weten());
    });
  }
  const link = () => `${location.origin}${location.pathname}#groep=${g.code}`;
  const nodig = () => A.send('Doe mee met mijn groep, dan vinden we elkaar terug:', link());
  function vul() { if (doos?.isConnected) { const y = doos.closest('.view').scrollTop, a = doos.contains(document.activeElement) ? document.activeElement.dataset.k : ''; doos.replaceChildren(...inhoud()); doos.closest('.view').scrollTop = y; if (a) [...doos.querySelectorAll('[data-k]')].find(x => x.dataset.k === a)?.focus({ preventScroll: true }); } }
  const ververs = () => { if (doos?.isConnected && g && !doos.querySelector('.vr-stop:not([hidden])')) vul(); };
  let stopOpen = false;
  function regel(l) {
    const m = A.me, d = m && l.lat != null ? PB.distance(m, l) : null, kan = l.lat != null && !l.ik;
    return el('li', {}, el(kan ? 'button' : 'div', { ...(kan && { type: 'button', onclick: () => loop(l), 'data-k': 'l' + l.nr }), className: 'item' + (leeftijd(l) > 3e5 && !l.ik ? ' vr-oud' : '') }, bol(l), el('span', { className: 't' }, el('b', {}, el('span', { translate: false, textContent: l.naam }), l.ik ? el('span', { textContent: ' (jij)' }) : ''), el('small', { textContent: l.ik ? mem.v.deel ? 'Je deelt je plek' : 'Je deelt je plek nu niet' : [gezien(l), d != null && PB.wind(PB.bearing(m, l))].filter(Boolean).join(', ') })), !l.ik && d != null && el('span', { className: 'm', textContent: PB.formatDistance(d) }), kan && el('span', { className: 'vr-ga' }, ic('gaan'))));
  }
  function inhoud() {
    if (M.nieuw === false) return [el('div', { className: 'tr-leeg vr-begin' }, el('div', { className: 'vr-drie', 'aria-hidden': 'true' }, bol({ nr: 0, naam: 'Sa' }), bol({ nr: 1, naam: 'No' }), bol({ nr: 2, naam: 'Li' })), el('h3', { textContent: 'Komt er bijna aan' }), el('p', { textContent: 'Straks vind je hier je vrienden terug.' }))];   // de database loopt nog achter
    if (!mem.v.code) return [el('div', { className: 'tr-leeg vr-begin' }, el('div', { className: 'vr-drie', 'aria-hidden': 'true' }, bol({ nr: 0, naam: 'Sa' }), bol({ nr: 1, naam: 'No' }), bol({ nr: 2, naam: 'Li' })), el('h3', { textContent: 'Elkaar kwijt?' }), el('p', { textContent: 'Maak een groep voor vanavond of voor het festival. Je ziet waar iedereen is en de pijl brengt je naar elkaar toe.' }), btn('Maak een groep', 'plus', maak, 'hoofd'), el('p', { className: 'u-klein', textContent: 'Gratis en zonder account.' }), btn('Ik heb een code', null, () => meedoen(''))), el('ol', { className: 'u-regels' }, ['Maak een groep en stuur de link naar je vrienden.', 'Ze tikken op de link en vullen hun naam in. Klaar.', 'Tik op een vriend. De pijl brengt je ernaartoe.'].map(x => el('li', {}, el('span', { textContent: x }))))];
    if (!g) return [fout ? el('div', { className: 'leegvak' }, el('p', { textContent: fout }), btn('Probeer opnieuw', 'volgende', haal, 'hoofd')) : A.skelet(3)];
    const anderen = g.leden.filter(l => !l.ik).sort((a, b) => (A.me && a.lat != null ? PB.distance(A.me, a) : 1e9) - (A.me && b.lat != null ? PB.distance(A.me, b) : 1e9)), ik = g.leden.find(l => l.ik);
    const stop = el('div', { className: 'u-stop vr-stop', hidden: !stopOpen }, el('p', { textContent: 'De groep stopt voor iedereen. Alle plekken worden gewist.' }), btn('Nee, blijf', null, () => { stopOpen = false; vul(); }), btn('Ja, stop de groep', 'kruis', () => weg(true), 'knop-rood'));
    return [el('p', { className: 'uitleg', textContent: `De groep stopt ${tijd(g.tot)}.` }), btn('Ga uit de groep', 'uit-deur', () => weg(false), 'knop-weg'), fout && el('p', { className: 'let', textContent: fout }),
      anderen.length ? el('ul', { className: 'lijst' }, [...anderen, ik].filter(Boolean).map(regel)) : el('div', { className: 'leegvak' }, el('b', { textContent: 'Nu je vrienden nog' }), el('p', { textContent: 'Stuur de link. Je vrienden hoeven niets te installeren.' })),
      btn('Nodig vrienden uit', 'deel', nodig, anderen.length ? '' : 'hoofd'), el('p', { className: 'vr-code' }, el('span', { textContent: 'Of geef de code door' }), el('b', { translate: false, textContent: g.code.replace(/(.{4})/, '$1 ') })),
      el('h3', { textContent: 'Afspreekpunt' }), el('ul', { className: 'lijst' }, g.punt ? [A.action('vr-vlag', 'Loop naar het afspreekpunt', A.me ? PB.formatDistance(PB.distance(A.me, g.punt)) : 'Volg de pijl', () => loop(g.punt, true)), A.action('wis', 'Haal het weg', 'Voor de hele groep', () => doe('_punt', {}).catch(e => A.toast(e.message)))] : [A.action('vr-vlag', 'Spreek hier af', 'De plek waar jij nu bent', async () => { try { const m = await A.locate(); await doe('_punt', { p_lat: m.lat, p_lon: m.lon }); A.toast('Iedereen ziet nu het afspreekpunt.'); } catch (e) { A.toast(e.message); } })]),
      el('h3', { textContent: 'Jouw plek' }), el('div', { className: 'in-groep' }, A.schakelrij('Deel mijn plek', 'Alleen met deze groep', mem.v.deel, aan => { mem.v.deel = aan; mem.save(); if (aan) { A.locate().catch(e => A.toast(e.message)); haal(); } else call('', { p_stil: true }).then(zet, e => A.toast(e.message)); })),
      el('ul', { className: 'lijst xl-los' }, A.action('kaart', 'Bekijk iedereen op de kaart', 'Met jou erbij', () => { A.go('kaart'); A.home(); const l = g.leden.filter(x => x.lat != null && !x.ik); if (A.me) l.push(A.me); if (g.punt) l.push(g.punt); if (l.length) A.show(l, 17); }), g.baas && A.action('kruis', 'Stop de groep voor iedereen', 'Alle plekken worden gewist', () => { stopOpen = !stopOpen; vul(); doos.querySelector('.vr-stop').scrollIntoView({ block: 'nearest' }); })), g.baas && stop].filter(Boolean);
  }
  // Een tik: uit de groep en terug naar de kaart. Is de groep er nog, dan kun je met een tik weer terug.
  let gaat = false;
  async function weg(alles) {
    if (gaat || !g) return; gaat = true; const { code } = g, naam = g.leden.find(l => l.ik)?.naam, over = !alles && g.leden.length > 1;
    try { await uit(alles); A.go('kaart'); A.home(); A.toast(alles ? 'Je groep is gestopt.' : 'Je bent uit de groep.', over && 'Ga terug', () => doe('_erbij', { p_code: code, p_naam: naam }).then(() => { haal(); A.go('vrienden'); }, e => A.toast(e.message))); } catch (e) { A.toast(e.message); } gaat = false;
  }
  async function uit(alles = !!g?.baas) { if (!mem.v.code) return; await call('_uit', { p_alles: !!alles }); mem.v.code = ''; mem.save(); g = null; stopOpen = false; clearTimeout(klok); kaart(); vul(); A.freshStart(); }
  A.addTab(A.tabs.length - 1, 'vrienden', 'Vrienden', 'vr', v => { doos = el('div', { className: 'vr' }); v.append(el('h2', { textContent: 'Vrienden' }), doos); vul(); if (mem.v.code) { if (mem.v.deel && !A.me) A.locate().catch(() => {}); haal(); } });
  addEventListener('binloo-plus', vul); addEventListener('binloo-nieuw', vul); setInterval(() => { if (g && !document.hidden) { kaart(); ververs(); } }, 30000);

  function uitLink() {
    const m = /^#groep=([A-Za-z0-9]{8})$/.exec(location.hash); if (!m) return; history.replaceState(null, '', location.pathname + location.search); const c = m[1].toUpperCase();
    A.go('vrienden'); if (c !== mem.v.code) meedoen(c);
  }
  addEventListener('hashchange', uitLink); Promise.resolve(A.ready).catch(() => {}).then(() => setTimeout(uitLink)); if (mem.v.code) { if (mem.v.deel && A.pref('gps')) A.locate().catch(() => {}); haal(); }
  // De derde grote knop op de kaart. Zit je in een groep, dan staat erop met hoeveel vrienden.
  A.addStart(20, () => {
    if (M.nieuw === false) return null; const n = g ? g.leden.filter(l => !l.ik).length : 0;
    return el('button', { type: 'button', className: 'start-vr', onclick: () => A.go('vrienden') }, ic('vr'), el('span', { textContent: n > 1 ? `${n} vrienden` : n ? '1 vriend' : mem.v.code ? 'Mijn groep' : 'Vrienden vinden' }));
  });
  addEventListener('binloo-nieuw', () => A.freshStart());
  P.erbij({ icoon: 'vr', titel: 'Een groep voor 3 dagen', uitleg: 'Voor een heel festivalweekend', open: () => A.go('vrienden') });
  window.PBVrienden = { uit, maak, get groep() { return g; } };
})();
