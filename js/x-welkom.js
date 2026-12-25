// Korte uitleg bij het eerste gebruik, en één keer een tip om de app op het beginscherm te zetten.
(function () {
  'use strict';
  const A = window.PBApp; if (!A) return;
  const { el, ic, btn } = A, $ = id => document.getElementById(id);
  const d = A.data('welkom', { gezien: false, uitleg: false, tip: false });
  const zet = k => { if (!d.v[k]) { d.v[k] = true; d.save(); } };

  // ---------- welk toestel, welke browser ----------
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  const isApp = () => navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some(m => matchMedia(`(display-mode: ${m})`).matches);
  // Een browser binnen een andere app, zoals Instagram. Op iPhone mist daar het woord Safari.
  const binnen = !isApp() && (/Instagram|FBAN|FBAV|FB_IAB|Messenger|Snapchat|TikTok|musical_ly|Bytedance|LinkedInApp|Pinterest|Twitter|\bLine\//i.test(ua) || /; wv\)/.test(ua) || (/iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua)));
  const safari = ios && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|GSA\//.test(ua), nieuw = +(/Version\/(\d+)/.exec(ua)?.[1] || 0) >= 26;
  const chrome = android && /Chrome\//.test(ua) && !/SamsungBrowser|EdgA|OPR\/|Firefox|DuckDuckGo/.test(ua);
  const echt = ios ? 'Safari' : android ? 'Chrome' : 'je browser';

  // Een gedeeld toilet, een gedeelde plek of een groep gaat voor de uitleg.
  // app.js haalt de link even weg tijdens het laden. Daarom ook kijken zodra de lijst er is.
  const isLink = u => /#(plek|samen|groep)(=|%3D)/i.test(u || '');
  let gedeeld = false;
  try { gedeeld = isLink(location.hash) || isLink(performance.getEntriesByType('navigation')[0]?.name); } catch { /* onbekend */ }
  addEventListener('hashchange', () => { if (isLink(location.hash)) { gedeeld = true; tipWeg(); } });

  // ---------- installeren ----------
  let vraag = null;   // Android: hiermee kan een knop meteen installeren
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); vraag = e; vulStappen(); });
  addEventListener('appinstalled', () => { vraag = null; zet('tip'); tipWeg(); vulStappen(); });
  if (isApp()) zet('tip');
  async function installeer() {
    const v = vraag; if (!v) return toonStappen();
    vraag = null;   // mag maar één keer gebruikt worden
    try { await v.prompt(); await v.userChoice; } catch { /* afgebroken */ }
    vulStappen();
  }

  A.addIcon('puntjes', '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.5"/>');
  A.addIcon('puntjesop', '<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3.5"/>');
  A.addIcon('plusvak', '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>');
  A.addIcon('kompasrond', '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>');

  function stappen() {
    if (binnen) return { stap: [['puntjes', 'Tik op de puntjes', 'Vaak rechtsboven in beeld'], ['kompasrond', 'Kies openen in je browser', `Er staat bijvoorbeeld “Openen in externe browser” of “Open in ${echt}”`]], noot: `Zie je dat niet? Kopieer de link en plak hem in ${echt}.` };
    if (ios) return { stap: [
      safari && nieuw ? ['puntjes', 'Tik op de puntjes en dan op Deel', 'De puntjes staan naast de adresbalk. Zie je de deelknop al? Tik daar dan op.'] : ['deel', 'Tik op de deelknop', safari ? 'Het vierkant met de pijl omhoog' : 'Het vierkant met de pijl, bij de adresbalk'],
      ['plusvak', 'Kies “Zet op beginscherm”', 'Veeg de lijst omhoog als je het niet ziet'], ['check', 'Tik op “Voeg toe”', safari && nieuw ? 'Laat “Open als webapp” aan staan' : null]] };
    if (android) return { stap: chrome
      ? [['puntjesop', 'Tik op de puntjes', 'Rechtsboven in Chrome'], ['telefoon', 'Kies “Installeren en snelkoppeling maken”', 'Of “App installeren” of “Toevoegen aan startscherm”'], ['check', 'Tik op “Installeren”']]
      : [['meer', 'Open het menu van je browser'], ['telefoon', 'Kies installeren of toevoegen aan startscherm'], ['check', 'Bevestig je keuze']] };
    return { stap: [['meer', 'Open het menu van je browser'], ['telefoon', 'Kies installeren'], ['check', 'Bevestig je keuze']] };
  }
  const stapTitel = () => binnen ? `Open eerst in ${echt}` : 'Zet op je beginscherm';
  const stapTekst = () => binnen ? 'Je kijkt nu binnen een andere app. Je locatie en installeren werken hier soms niet.' : 'Dan open je hem met één tik, net als een gewone app.';

  function stapVak() { const v = el('div', { className: 'w-stapvak' }); vulVak(v); return v; }
  const vulStappen = () => document.querySelectorAll('.w-stapvak').forEach(vulVak);
  function vulVak(v) {
    if (vraag && !binnen) return v.replaceChildren(btn('Installeren', 'telefoon', installeer, 'hoofd'));
    const s = stappen(), noot = el('p', { className: 'w-noot', textContent: s.noot || '', role: 'status' });
    v.replaceChildren(el('ol', { className: 'w-stappen' }, s.stap.map(([i, t, u]) => el('li', {}, el('span', { className: 'w-bol' }, ic(i)), el('span', {}, el('b', { textContent: t }), u && el('small', { textContent: u }))))));
    if (s.noot) v.append(noot);
    if (binnen) v.append(btn('Kopieer de link', 'deel', async () => {
      const u = location.origin + location.pathname + (isLink(location.hash) ? location.hash : '');
      try { await Promise.race([navigator.clipboard.writeText(u), new Promise((_, nee) => setTimeout(nee, 1500))]); noot.textContent = `Gekopieerd. Open ${echt} en plak de link in de adresbalk.`; } catch { noot.textContent = 'Kopiëren lukt hier niet. Gebruik de puntjes van de app.'; }
    }));
  }

  // ---------- tekeningen (eigen, vaste tekst) ----------
  const teken = (naam, svg, vak = '0 0 320 220') => {
    const s = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vak}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${svg}</svg>`, 'image/svg+xml').documentElement;
    return el('div', { className: 'w-beeld ' + naam, 'aria-hidden': 'true' }, document.importNode(s, true));
  };
  const STRATEN = '<g class="w-blok"><rect x="-90" y="-190" width="262" height="132" rx="10"/><rect x="190" y="-190" width="220" height="132" rx="10"/><rect x="-90" y="282" width="152" height="120" rx="10"/><rect x="80" y="282" width="330" height="120" rx="10"/><rect x="-90" y="-40" width="152" height="102" rx="10"/><rect x="80" y="-40" width="92" height="102" rx="10"/><rect x="190" y="-40" width="220" height="102" rx="10"/><rect x="-90" y="80" width="152" height="76" rx="10"/><rect x="190" y="80" width="78" height="76" rx="10"/><rect x="286" y="80" width="140" height="76" rx="10"/><rect x="-90" y="174" width="262" height="90" rx="10"/><rect x="190" y="174" width="220" height="90" rx="10"/></g><rect class="w-park" x="80" y="80" width="92" height="76" rx="10"/><g class="w-boom"><circle cx="104" cy="106" r="11"/><circle cx="146" cy="128" r="13"/><circle cx="136" cy="98" r="8"/></g>';
  const beeldWat = () => teken('w-wat', STRATEN + '<path class="w-pad" d="M71 165H181V71H262"/><circle class="w-gloed" cx="71" cy="165" r="22"/><circle class="w-stip" cx="71" cy="165" r="10"/>' + speld(262, 66, 1.1, 'w-paars', WC));
  // Het beginscherm: eigen tekening van een kaart, met een fiets, een toilet en twee vrienden.
  const SPELD = 'M0 0C-6.500-8.100-17.200-15.700-17.200-26.500a17.200 17.200 0 0 1 34.400 0C17.200-15.700 6.500-8.100 0 0z';
  const WC = 'translate(-11.500 -38.100) scale(.960)"><path d="M4 0h6.500v10.500H4zM4 12h17c0 4.300-2.700 7-6 8v4H7v-4.500C5 18 4 15.500 4 12z"/>', FIETS = 'translate(-12 -38.500)"><g fill="none" stroke="#2b1000" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.500" cy="16" r="3.700"/><circle cx="18.500" cy="16" r="3.700"/><path d="M5.500 16 9 8.500h6.500l3 7.500M9 8.500l3.500 7.500H5.500M12.500 16l3-7.500M7.500 6.500h3M15.500 8.500 14.800 6H17"/></g>';
  const speld = (x, y, k, naam, vorm) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse class="w-schim" cy="1" rx="11" ry="3.400"/><g class="w-speld ${naam}"><path d="${SPELD}"/><g transform="${vorm}</g></g></g>`;
  const vriend = (x, y, letter, kleur) => `<g class="w-vriend" transform="translate(${x} ${y})"><circle r="21" fill="${kleur}" stroke="#fff" stroke-width="4"/><text y="6.500" text-anchor="middle" fill="#fff" font-size="18" font-weight="700" font-family="ui-rounded,-apple-system,system-ui,sans-serif">${letter}</text></g>`;
  const beeldStart = () => teken('w-start-beeld', `<g transform="rotate(-11 200 200)"><path class="w-gracht" d="M-120 34C40 6 96 74 214 48S420-20 560 6"/><g class="w-blok"><rect x="-90" y="92" width="150" height="74" rx="12"/><rect x="82" y="92" width="86" height="74" rx="12"/><rect x="314" y="92" width="170" height="74" rx="12"/><rect x="-90" y="188" width="150" height="88" rx="12"/><rect x="190" y="188" width="102" height="88" rx="12"/><rect x="314" y="188" width="170" height="88" rx="12"/><rect x="-90" y="298" width="258" height="80" rx="12"/><rect x="190" y="298" width="294" height="80" rx="12"/><rect x="-90" y="400" width="150" height="120" rx="12"/><rect x="82" y="400" width="210" height="120" rx="12"/><rect x="314" y="400" width="170" height="120" rx="12"/><rect x="-60" y="-110" width="250" height="100" rx="12"/><rect x="212" y="-120" width="250" height="90" rx="12"/></g><rect class="w-park" x="82" y="188" width="86" height="88" rx="12"/><rect class="w-park" x="190" y="92" width="102" height="74" rx="12"/><g class="w-boom"><circle cx="106" cy="214" r="10"/><circle cx="142" cy="246" r="13"/><circle cx="112" cy="252" r="7"/><circle cx="216" cy="118" r="9"/><circle cx="262" cy="136" r="12"/></g><path class="w-pad" d="M179 287V177H282"/></g><circle class="w-gloed" cx="196" cy="289" r="30"/><circle class="w-stip" cx="196" cy="289" r="12"/>`
    + speld(92, 150, 1.5, 'w-paars', WC) + vriend(320, 262, 'S', '#d6336c') + vriend(288, 292, 'N', '#0b7285') + speld(276, 160, 2.3, 'w-oranje', FIETS), '0 0 400 400');
  const beeldFiets = () => teken('w-wat', STRATEN + '<path class="w-pad" d="M71 165H181V71H262"/><circle class="w-gloed" cx="71" cy="165" r="22"/><circle class="w-stip" cx="71" cy="165" r="10"/>' + speld(262, 66, 1.1, 'w-oranje', FIETS));
  const beeldVrienden = () => teken('w-wat', STRATEN + '<circle class="w-gloed" cx="160" cy="165" r="22"/><circle class="w-stip" cx="160" cy="165" r="10"/>' + vriend(80, 72, 'S', '#d6336c') + vriend(250, 118, 'N', '#0b7285') + vriend(196, 60, 'L', '#b35c00'));
  const beeldPlek = () => teken('w-plek', STRATEN + '<g class="w-ringen"><circle cx="160" cy="110" r="84"/><circle cx="160" cy="110" r="54"/></g><circle class="w-stip" cx="160" cy="110" r="17"/>');
  const beeldScherm = () => el('div', { className: 'w-beeld w-scherm' + (binnen ? ' w-binnen' : ''), 'aria-hidden': 'true' }, el('div', { className: 'w-tel' }, Array.from({ length: 8 }, (_, i) => i !== 5 ? el('i') : binnen ? el('span', { className: 'w-app' }, ic('kompasrond')) : el('img', { className: 'w-app', src: 'icons/icon-180.png', alt: '' }))));

  // ---------- venster met kaartjes ----------
  let venster = null, isAuto = false;
  const rustig = () => document.documentElement.hasAttribute('data-rustig') || matchMedia('(prefers-reduced-motion:reduce)').matches;
  const sluit = () => venster?.close();
  function open(kaarten, { knop, klaar, sluitTekst, ook }) {
    if (venster) return;
    let nu = 0;
    const baan = el('div', { className: 'w-baan' }, kaarten.map(k => el('section', { className: 'w-kaart' }, k.beeld?.(), el('div', { className: 'w-tekst' }, el('h2', { textContent: k.titel }), el('p', { textContent: k.tekst }), k.extra?.()))));
    const stippen = el('div', { className: 'w-stippen', 'aria-hidden': 'true' }, kaarten.length > 1 && kaarten.map(() => el('i')));
    const stand = el('p', { className: 'weg', 'aria-live': 'polite' });
    const verder = btn('', null, () => { if (nu < kaarten.length - 1) naar(nu + 1); else { sluit(); klaar?.(); } }, 'hoofd');
    const terug = el('button', { type: 'button', className: 'w-terug', 'aria-label': 'Vorige', onclick: () => naar(nu - 1) }, ic('terug'));
    const naar = i => baan.scrollTo({ left: i * baan.clientWidth, behavior: rustig() ? 'auto' : 'smooth' });
    const toon = i => {
      nu = i; [...baan.children].forEach((k, j) => { k.inert = j !== i; k.classList.toggle('w-nu', j === i); }); [...stippen.children].forEach((s, j) => s.classList.toggle('aan', j === i));
      verder.lastChild.textContent = i < kaarten.length - 1 ? 'Verder' : knop; terug.hidden = !i;
      if (kaarten.length > 1) stand.textContent = `${i + 1} van ${kaarten.length}: ${kaarten[i].titel}`;
      kaarten[i].gezien?.();
    };
    baan.onscroll = () => { const i = Math.max(0, Math.min(kaarten.length - 1, Math.round(baan.scrollLeft / (baan.clientWidth || 1)))); if (i !== nu) toon(i); };
    const over = el('button', { type: 'button', className: 'w-over', textContent: sluitTekst, onclick: sluit });
    venster = el('dialog', { id: 'welkom', className: ook ? 'w-start' : '', tabIndex: -1, 'aria-label': kaarten.length > 1 ? 'Uitleg' : kaarten[0].titel },
      ...(ook ? [baan, el('div', { className: 'w-onder' }, verder, ook, over)] : [el('div', { className: 'w-boven' }, stippen, stand, over), baan, el('div', { className: 'w-onder' }, terug, verder)]));
    // Bij draaien van het toestel blijft hetzelfde kaartje staan.
    let breed = 0; const kijk = new ResizeObserver(() => { const w = baan.clientWidth; if (w && w !== breed) { breed = w; baan.scrollLeft = nu * w; } }); kijk.observe(baan);
    venster.onclose = () => { if (isAuto && !gedeeld) zet('gezien'); kijk.disconnect(); venster.remove(); venster = null; isAuto = false; };
    document.body.append(venster); toon(0); venster.showModal(); venster.focus({ preventScroll: true });
  }

  // ---------- het filmpje ---------- (img/uitleg.mp4, 35 seconden, echte opnames van de app)
  A.addIcon('speel', '<path fill="currentColor" d="M8 5.500v13l10.500-6.500z"/>');
  function film() {
    if ($('film')) return; const v = el('video', { src: 'img/uitleg.mp4', poster: 'img/uitleg.jpg', controls: true, autoplay: true, playsInline: true, 'aria-label': 'Filmpje: zo werkt Pinloo' });
    const d = el('dialog', { id: 'film', 'aria-label': 'Filmpje: zo werkt Pinloo' }, v, el('button', { type: 'button', className: 'rond', 'aria-label': 'Sluiten', onclick: () => d.close() }, ic('kruis')));
    v.onerror = () => { d.close(); A.toast('Het filmpje laadt niet. Controleer je internet.'); }; d.onclick = e => { if (e.target === d) d.close(); };
    d.onclose = () => { v.onerror = null; v.pause(); v.removeAttribute('src'); v.load(); d.remove(); }; document.body.append(d); d.showModal(); v.play?.().catch(() => {});   // mag de telefoon niet zelf starten, dan staat de knop er
  }
  const filmKnop = () => el('button', { type: 'button', className: 'w-film', onclick: film }, ic('speel'), el('span', { textContent: 'Bekijk het filmpje' }), el('small', { textContent: '35 seconden' }));

  // Eerste keer: één scherm, en meteen zoeken. De locatie vraagt de telefoon pas na een tik.
  function begin() {
    isAuto = true;
    open([{ titel: 'Uit met vrienden?', tekst: 'Vind snel een toilet, je fiets en elkaar. In de stad en op een festival. Je telefoon vraagt straks om je locatie.', beeld: beeldStart, gezien: () => zet('uitleg'),
      extra: () => el('div', {}, filmKnop(), binnen && el('p', { className: 'w-noot', textContent: `Werkt je locatie niet? Tik op de puntjes en open in ${echt}.` })) }],
    { knop: 'Zoek een toilet', klaar: () => A.find('wc'), sluitTekst: 'Eerst rondkijken',
      ook: btn('Maak een vriendengroep', null, () => { sluit(); A.go('vrienden'); window.PBVrienden?.maak(); }, 'w-vr') });
  }
  function uitleg() {
    const lijst = [{ titel: 'Toilet zoeken', tekst: 'Tik op de paarse knop en je ziet het dichtstbijzijnde toilet. Een pijl wijst je de weg.', beeld: beeldWat }];
    lijst.push({ titel: 'Je fiets terugvinden', tekst: 'Tik op de oranje knop als je hem neerzet. Later wijst de pijl je de weg terug.', beeld: beeldFiets }, { titel: 'Je vrienden terugvinden', tekst: 'Maak gratis een groep en stuur de link. Je ziet elkaar op de kaart, tot de groep stopt.', beeld: beeldVrienden });
    if (!isApp()) lijst.push({ titel: stapTitel(), tekst: stapTekst(), beeld: beeldScherm, extra: stapVak });
    lijst.push({ titel: 'Waarom je locatie?', tekst: 'Alleen zo weten we welk toilet dichtbij is. We bewaren niet waar je bent geweest.', beeld: beeldPlek, gezien: () => zet('uitleg'),
      extra: () => el('ul', { className: 'w-stappen' }, [['plek', 'Je telefoon vraagt eerst of het mag', 'Kies dan voor toestaan'], ['zoek', 'Liever niet?', 'Zoek dan bovenin een straat']].map(([i, t, u]) => el('li', {}, el('span', { className: 'w-bol' }, ic(i)), el('span', {}, el('b', { textContent: t }), el('small', { textContent: u }))))) });
    open(lijst, { knop: 'Klaar', sluitTekst: 'Sluiten' });
  }
  const toonStappen = () => open([{ titel: stapTitel(), tekst: stapTekst(), beeld: binnen ? null : beeldScherm, extra: stapVak }], { knop: 'Klaar', sluitTekst: 'Sluiten' });

  // ---------- uitleg over locatie als je de kaartjes niet zag ----------
  let recht = '';
  navigator.permissions?.query({ name: 'geolocation' }).then(s => { recht = s.state; s.onchange = () => { recht = s.state; }; }, () => {});
  document.addEventListener('click', e => {
    if (d.v.uitleg || A.me || recht === 'granted' || recht === 'denied') return;
    const k = e.target.closest?.('#locate, #card .hoofd, #view .hoofd'); if (!k || (A.from && !k.closest('#locate, .kaartje'))) return;
    zet('uitleg'); setTimeout(() => A.toast('Je telefoon vraagt om je locatie. Die is alleen nodig om te zien wat dichtbij is.'));
  }, true);
  // In een browser binnen een andere app mislukt de locatie vaak. Dan helpt openen in Safari of Chrome.
  if (binnen && navigator.geolocation) {
    const g = navigator.geolocation, echte = g.getCurrentPosition.bind(g); let geholpen = false;
    try { g.getCurrentPosition = (ok, nee, o) => echte(ok, e => { nee?.(e); if (!geholpen) { geholpen = true; toonStappen(); } }, o); } catch { /* mag niet */ }
  }

  // ---------- tip, één keer, pas als je iets hebt gevonden ----------
  let tip = null, wacht = 0;
  const mag = () => !d.v.tip && !isApp() && !gedeeld && (binnen || ios || !!vraag || (android && !chrome));   // Chrome zonder vraag: waarschijnlijk al geïnstalleerd
  function tipWeg() { clearTimeout(wacht); wacht = 0; tip?.remove(); tip = null; }
  function gelukt() { if (!wacht && !tip && !d.v.tip) wacht = setTimeout(toonTip, 4500); }   // eerst de felicitatie
  function toonTip() {
    wacht = 0; if (!mag()) return;
    if (A.tab !== 'kaart' || A.guiding || A.chosen || document.hidden || document.querySelector('dialog[open]')) { wacht = setTimeout(toonTip, 3000); return; }
    zet('tip');
    const direct = vraag && !binnen;
    tip = el('section', { id: 'w-tip', 'aria-label': 'Tip' },
      el('div', { className: 'kop' }, el('img', { src: 'icons/icon-180.png', alt: '' }), el('div', {}, el('h2', { textContent: binnen ? `Werkt beter in ${echt}` : 'Volgende keer sneller?' }), el('p', { textContent: binnen ? 'Daar kun je hem ook op je beginscherm zetten.' : 'Zet deze app op je beginscherm.' }))),
      el('div', { className: 'rij' }, btn('Niet nu', null, tipWeg), btn(direct ? 'Installeren' : 'Laat zien', null, () => { tipWeg(); direct ? installeer() : toonStappen(); }, 'w-ja')));
    $('card').before(tip);
  }
  // Je was er en sluit daarna de wijzer.
  let er = false;
  new MutationObserver(() => { const g = $('guide'); if (g.hidden) { if (er) { er = false; gelukt(); } } else er = er || g.classList.contains('er'); }).observe($('guide'), { attributes: true, attributeFilter: ['class', 'hidden'] });

  // ---------- Meer ----------
  A.addMore(65, () => [el('h3', { textContent: 'Uitleg' }), el('ul', { className: 'lijst' },
    A.action('speel', 'Bekijk het filmpje', 'Zo werkt Pinloo, in 35 seconden', film),
    A.action('hulp', 'Bekijk de uitleg opnieuw', 'Korte uitleg van de app', uitleg),
    !isApp() && A.action('telefoon', stapTitel(), 'Stap voor stap', () => toonStappen()))]);
  A.installeer = installeer;

  // ---------- start ----------
  let eerder = false;   // wie de app al gebruikte, krijgt de uitleg niet vanzelf
  try { const o = JSON.parse(localStorage.getItem('pb_v3')); eerder = !!o?.saved?.length; } catch { /* geen opslag */ }
  const doel = new URLSearchParams(location.search).has('doe');   // een snelknop zoekt meteen
  if (!d.v.gezien && !gedeeld && !doel && !eerder) begin();
  A.ready.then(() => { if (isLink(location.hash) && !A.guiding && isAuto) { gedeeld = true; sluit(); } else if (isAuto) zet('gezien'); });
  if (isAuto) addEventListener('pagehide', () => { if (!gedeeld) zet('gezien'); }, { once: true });
})();
