// Snel starten, werken zonder internet, nieuwe versies en snelknoppen. Hoort bij sw.js. Uitleg: OFFLINE.md.
(function () {
  'use strict';
  const A = window.PBApp; if (!A) return;
  const { el, btn, action, toast, map } = A, SW = navigator.serviceWorker;
  const los = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const basis = location.origin + location.pathname.replace(/[^/]*$/, '');
  A.addIcon('ververs', '<path d="M20 11a8 8 0 0 0-14.500-3.500L3 10M3 4.500V10h5.500M4 13a8 8 0 0 0 14.500 3.500L21 14M21 19.500V14h-5.500"/>');
  A.addIcon('wolkuit', '<path d="M7.500 18.500H17a4 4 0 0 0 2.900-6.700M16.300 9A5.500 5.500 0 0 0 9 5.700M6.300 9.800A4.400 4.400 0 0 0 7.500 18.500M4 4l16 16"/>');
  A.addIcon('bliksem', '<path d="M13 2.500 5 13.500h6l-1 8 8-11h-6z"/>');

  // ---------- strook onder de zoekbalk ----------
  const nieuwKnop = el('button', { type: 'button', className: 'snelpil nieuw', hidden: true, onclick: neemOver }, A.ic('ververs'), el('span', { textContent: 'Nieuwe versie klaar' }));
  const offTekst = el('span'), offPil = el('p', { className: 'snelpil uit', hidden: true }, A.ic('wolkuit'), offTekst);
  document.getElementById('top').append(el('div', { id: 'snel', role: 'status' }, offPil, nieuwKnop));

  // ---------- internet ----------
  let weg = false, tegelFouten = 0;
  function toonNet(tekst, kort) { offTekst.replaceChildren(el('span', { className: 'lang', textContent: tekst || '' }), el('span', { className: 'kort', textContent: kort || '' })); offPil.hidden = !tekst; }
  // HEAD gaat altijd echt naar internet, nooit naar de bewaarde versie.
  const bereik = () => fetch('manifest.webmanifest', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(8000) }).then(() => true, () => false);
  function isWeg() { if (!weg) { weg = true; A.ready.then(() => { if (weg) toonNet(A.bins.length ? 'Geen internet. Bakken waar je al eerder keek, werken wel.' : 'Geen internet. Er zijn nog geen bakken bewaard.', 'Geen internet'); }); } }
  function isTerug() {
    toonNet(''); if (weg) toast('Je hebt weer internet.'); weg = false;
    if (tegelFouten) { tegelFouten = 0; map.eachLayer(l => { if (l instanceof L.TileLayer) l.redraw(); }); }
  }
  let bezig = false;
  async function kijkNet() { if (bezig) return; bezig = true; const ok = await bereik(); bezig = false; if (!ok) isWeg(); else if (weg || !tegelFouten) isTerug(); else if (tegelFouten > 2) toonNet('De kaart laadt nu niet goed.', 'Kaart laadt niet'); }
  addEventListener('offline', isWeg); addEventListener('online', kijkNet);
  const volgKaart = l => { if (l instanceof L.TileLayer) l.on('tileerror', () => { if (++tegelFouten === 3 && !weg) kijkNet(); }).on('tileload', () => { if (!weg && tegelFouten) { tegelFouten = 0; toonNet(''); } }); };
  map.eachLayer(volgKaart); map.on('layeradd', e => volgKaart(e.layer));
  if (navigator.onLine === false) isWeg();
  setInterval(() => { if (weg && !document.hidden) kijkNet(); }, 20000);

  // ---------- nieuwe versie ----------
  const d = A.data('snel', { mislukt: 0 }); let reg = null, wacht = null, gevraagd = false, laatst = Date.now();
  const had = !!SW?.controller;
  let herstelNodig = false;
  function klaar(w) { wacht = w; herstelNodig = false; nieuwKnop.querySelector('span:last-child').textContent = 'Nieuwe versie klaar'; nieuwKnop.hidden = false; }
  function herlaad() { if (herlaad.al) return; herlaad.al = true; location.reload(); }
  function neemOver() {
    if (herstelNodig) return A.openPage('App herstellen', herstelPagina);
    gevraagd = true; nieuwKnop.disabled = true;
    if (wacht && wacht.state === 'installed') { wacht.postMessage('neem-over'); setTimeout(herlaad, 4000); } else herlaad();
  }
  function volg(w) {
    let klaargezet = false;
    w.addEventListener('statechange', () => {
      if (w.state === 'installed') { klaargezet = true; d.v.mislukt = 0; d.save(); if (reg.active) meld(w); }
      else if (w.state === 'redundant' && !klaargezet && navigator.onLine !== false) {
        d.v.mislukt++; d.save();   // steeds mis, bijvoorbeeld door een vol toestel: bied een uitweg
        if (d.v.mislukt >= 3 && !wacht) { herstelNodig = true; nieuwKnop.querySelector('span:last-child').textContent = 'Vernieuwen lukt niet'; nieuwKnop.hidden = false; }
      }
    });
  }
  // Van de allereerste versie (die altijd van internet laadde) stil overstappen. Je hebt de nieuwe pagina dan al.
  async function meld(w) { if (await caches.has('prullenbak-v2').catch(() => false)) { stil = true; w.postMessage('neem-over'); } else klaar(w); }
  let stil = false;
  async function zoekNieuw() { laatst = Date.now(); try { await reg?.update(); return true; } catch { return false; } }
  if (SW) {
    SW.addEventListener('controllerchange', () => { if (gevraagd) herlaad(); else if (had && !stil) klaar(null); stil = false; });
    SW.register('sw.js').then(r => {
      reg = r; if (r.installing) volg(r.installing); if (r.waiting && r.active) meld(r.waiting);
      r.addEventListener('updatefound', () => { if (r.installing) volg(r.installing); });
    }).catch(() => {});
    // Op de iPhone blijft een app soms dagen openstaan. Kijk daarom ook als je terugkomt.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - laatst > 36e5) zoekNieuw(); });
  }
  const versie = () => new Promise(ok => {
    if (!SW?.controller) return ok(''); const k = new MessageChannel(); k.port1.onmessage = e => ok(String(e.data || '')); SW.controller.postMessage('versie', [k.port2]); setTimeout(ok, 1500, '');
  });

  async function herstel(e) {
    const k = e.currentTarget; k.disabled = true;
    if (!await bereik()) { k.disabled = false; return toast('Dit kan alleen met internet.'); }
    try {
      for (const r of await SW?.getRegistrations() || []) if (r.scope === basis) await r.unregister();
      for (const n of await caches.keys()) if (n.startsWith('prullenbak-')) await caches.delete(n);
    } catch { /* geen opslag */ }
    d.v.mislukt = 0; d.save(); location.replace(basis + '?opnieuw=' + Date.now());
  }
  function herstelPagina(v) {
    v.append(el('div', { className: 'snelvak' }, el('p', { textContent: 'Werkt iets niet? Dan halen we alles opnieuw op van internet.' }), el('p', { textContent: 'Je bewaarde bakken, je teller en je instellingen blijven staan.' }), btn('Herstel nu', 'ververs', herstel, 'hoofd')));
  }

  // ---------- acties in de link: ?doe=zoek ----------
  const SOORT = { zoek: 'straat', prullenbak: 'straat', glas: 'glas', papier: 'papier', plastic: 'plastic', container: 'container' };
  function doe(wat) {
    if (Object.hasOwn(SOORT, wat)) return A.ready.then(() => A.find(SOORT[wat]));
    if (wat === 'afval') A.go('hulp'); else if (wat === 'dichtbij') A.go('dichtbij');
  }
  const u = new URL(location.href), wat = u.searchParams.get('doe');
  if (wat != null || u.searchParams.has('opnieuw')) {
    u.searchParams.delete('doe'); u.searchParams.delete('opnieuw');
    history.replaceState(null, '', u.pathname + u.search + u.hash);   // opnieuw laden doet het niet nog eens
    if (wat && !u.hash) doe(wat);
  }
  // Open je de snelknop later weer, dan zoekt hij opnieuw.
  let verborgen = 0;
  if (los && Object.hasOwn(SOORT, wat || '')) document.addEventListener('visibilitychange', () => {
    if (document.hidden) verborgen = Date.now(); else if (verborgen && Date.now() - verborgen > 18e4 && !A.guiding) doe(wat);
  });

  // ---------- uitleg snelknop ----------
  const stappen = l => el('ol', { className: 'snelstappen' }, l.map(t => el('li', { textContent: t })));
  const kopie = (tekst, pad) => btn(tekst, 'deel', () => A.copy(basis + pad, 'Link gekopieerd.'));
  function snelPagina(v) {
    v.append(el('p', { className: 'uitleg', textContent: 'Eén tik en je ziet de dichtstbijzijnde prullenbak.' }),
      el('h3', { textContent: 'Op je iPhone-beginscherm' }), el('div', { className: 'snelvak' },
        stappen([los ? 'Kopieer de link en plak hem in Safari.' : 'Open de snelknop-pagina in Safari.', 'Tik op de deelknop. Zie je die niet? Tik eerst op de drie puntjes.', 'Kies Zet op beginscherm.', 'Laat Open als webapp aan staan.', 'Tik op Voeg toe.']),
        los ? kopie('Kopieer de link', 'snelknop.html') : el('a', { className: 'knop hoofd', href: 'snelknop.html' }, A.ic('bliksem'), el('span', { textContent: 'Open snelknop-pagina' }))),
      el('h3', { textContent: 'In de app Opdrachten' }), el('div', { className: 'snelvak' },
        stappen(['Kopieer een link hieronder.', 'Open Opdrachten en tik op de plus.', 'Zoek op URL en kies Open URL’s.', 'Plak de link en bewaar de opdracht.', 'Tik bij Details op Zet op beginscherm.']),
        el('div', { className: 'snelrij' }, kopie('Prullenbak', '?doe=zoek'), kopie('Glasbak', '?doe=glas'), kopie('Afvalhulp', '?doe=afval'))),
      el('h3', { textContent: 'Op Android' }), el('div', { className: 'snelvak' }, el('p', { textContent: 'Installeer de app. Houd daarna het icoon ingedrukt om te kiezen.' })));
  }

  // ---------- Meer ----------
  if (window.PBIphone) return;   // in de iPhone-app regelt de App Store updates, en een snelknop is daar niet nodig
  A.addMore(95, () => {
    const kop = el('b', { textContent: 'Zonder internet' }), sub = el('small', { textContent: 'Even kijken…' });
    versie().then(x => { sub.textContent = x ? 'Werkt ook offline, behalve de kaart' : 'Nog niet klaar. Open de app nog eens met internet.'; });
    return el('ul', { className: 'lijst' },
      action('bliksem', 'Maak een snelknop', 'Zoek met één tik', () => A.openPage('Snelknop', snelPagina)),
      el('li', { className: 'item' }, el('span', { className: 'bol' }, A.ic('wolkuit')), el('span', { className: 't' }, kop, sub)),
      action('ververs', 'Controleer op updates', 'Gebeurt ook automatisch', async () => {
        toast('Even kijken…'); if (!await zoekNieuw()) return toast('Controleren lukt nu niet. Controleer je internet.');
        if (reg?.waiting || wacht) { toast('Nieuwe versie klaar.'); A.go('kaart'); } else toast(reg?.installing ? 'Er komt een nieuwe versie aan.' : 'Je hebt de nieuwste versie.');
      }),
      action('fout', 'App herstellen', 'Als iets niet werkt', () => A.openPage('App herstellen', herstelPagina)));
  });
})();
