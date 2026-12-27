// Breng me terug (eigen tab "Mijn plek"): onthoud waar je fiets, auto of tent staat en laat de pijl je terugbrengen.
// Alles staat alleen op dit toestel. Alleen als je zelf een plek deelt, staat hij in de link (achter het hekje, dus de server ziet hem niet).
(function () {
  'use strict';
  const A = window.PBApp, P = window.PBPlus; if (!A || !P) return;
  const { el, btn, ic } = A, NAAM = 'Breng me terug', MAX = 10, ruimte = () => plekken.length < (P.heeft() ? MAX : 1), $ = id => document.getElementById(id);
  const S = { fiets: ['Fiets', 'Je fiets'], auto: ['Auto', 'Je auto'], tent: ['Tent', 'Je tent'], kluis: ['Kluisje', 'Je kluisje'], slapen: ['Slaapplek', 'Je slaapplek'], afspreken: ['Afspreekpunt', 'Jullie afspreekpunt'], anders: ['Andere plek', 'Je plek'] };
  const NAAR = { fiets: 'Naar mijn fiets', auto: 'Naar mijn auto', tent: 'Naar mijn tent', kluis: 'Naar mijn kluisje', slapen: 'Naar mijn slaapplek', afspreken: 'Naar ons punt', anders: 'Naar mijn plek' };
  A.addIcon('tr-terug', '<path d="M9 5 4 10l5 5M4.500 10H14a5.500 5.500 0 0 1 0 11h-3"/>');
  A.addIcon('tr-fiets', '<circle cx="5.500" cy="16" r="3.700"/><circle cx="18.500" cy="16" r="3.700"/><path d="M5.500 16 9 8.500h6.500l3 7.500M9 8.500l3.500 7.500H5.500M12.500 16l3-7.500M7.500 6.500h3M15.500 8.500 14.800 6H17"/>');
  A.addIcon('tr-auto', '<path d="M3.500 17v-4.500L5.500 7A2 2 0 0 1 7.400 5.500h9.200A2 2 0 0 1 18.500 7l2 5.500V17zM3.500 12.500h17M5.500 17v2M18.500 17v2M7 14.800v.1M17 14.800v.1"/>');
  A.addIcon('tr-tent', '<path d="M12 4 2.500 20h19zM12 11l-4.500 9M12 11l4.500 9M12 4l1.500-2"/>');
  A.addIcon('tr-kluis', '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6M9 10h6M15.500 14v3"/>');
  A.addIcon('tr-slapen', '<path d="M3 5v14M3 15.500h18V19M21 15.500V13a3 3 0 0 0-3-3h-7v5.500"/><circle cx="7" cy="11.500" r="2"/>');
  A.addIcon('tr-afspreken', '<circle cx="8" cy="8" r="3"/><circle cx="16.500" cy="9" r="2.500"/><path d="M2.500 19a5.500 5.500 0 0 1 11 0M15 14.200a4.700 4.700 0 0 1 6.500 4.300"/>');
  A.addIcon('tr-anders', '<path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>');
  A.addIcon('tr-foto', '<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/>');
  const mem = A.data('terug', { plekken: [] });
  const goed = p => p && typeof p === 'object' && /^[a-z0-9]{6,20}$/.test(p.id) && Object.hasOwn(S, p.s) && Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lon) && Math.abs(p.lon) <= 180;
  const plekken = mem.v.plekken = (Array.isArray(mem.v.plekken) ? mem.v.plekken : []).filter(goed).slice(0, MAX).map(p => ({ id: p.id, s: p.s, lat: p.lat, lon: p.lon, acc: Number.isFinite(p.acc) ? p.acc : null, t: Number.isFinite(p.t) ? p.t : 0, n: typeof p.n === 'string' ? p.n.slice(0, 200) : '', f: typeof p.f === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.f) ? p.f : '' }));
  // Bewaart en kijkt of het echt is gelukt: een foto kan te groot zijn voor de opslag.
  function bewaar() { mem.save(); let ok = false; try { ok = JSON.parse(localStorage.getItem('pb_x_terug'))?.plekken?.length === plekken.length && localStorage.getItem('pb_x_terug') === JSON.stringify(mem.v); } catch { /* geen opslag */ } kaart(); return ok; }
  const ver = p => A.me ? PB.formatDistance(PB.distance(A.me, p)) : '';
  function wanneer(t) { const d = new Date(t), tijd = d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `Vandaag om ${tijd}` : d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }); }

  // ---------- op de kaart ----------
  const laag = A.mapLayer(); let gast = null, richt = null;   // gast: plek die iemand je stuurde
  // De tweede grote knop op de kaart: onthouden, of terug naar wat je onthield.
  const tegel = () => { const p = plekken[0], d = p && ver(p); return el('button', { type: 'button', className: 'start-terug', onclick: () => { if (plekken.length === 1) loop(p, S[p.s][1]); else { hoofd(); if (!p) nieuw(); } } }, ic(p ? 'tr-' + p.s : 'tr-terug'), el('span', { textContent: p ? plekken.length > 1 ? 'Mijn plekken' : NAAR[p.s] : 'Plek onthouden' }), d && plekken.length === 1 && el('b', { textContent: d })); };
  const speld = (s, k = '') => el('span', { className: 'tr-speld' + k }, ic('tr-' + s));
  function kaart() {
    laag.clear(); for (const p of plekken) if (richt?.p !== p) laag.marker(p, speld(p.s), { size: 44, anchor: [22, 44], title: S[p.s][1], top: 800, onclick: () => { hoofd(); detail(p); } });
    if (gast) laag.marker(gast, speld(gast.s, ' gast'), { size: 44, anchor: [22, 44], title: 'Gedeelde plek', top: 810, onclick: () => ontvang(gast) });
    A.freshStart();
  }
  // Loop je, dan loopt de afstand op de knop mee.
  function pilBij() { const b = document.querySelector('.start-terug b'); if (b && plekken.length === 1) b.textContent = ver(plekken[0]); else if (!b && plekken.length === 1) A.freshStart(); }
  A.on('place', pilBij);

  // ---------- de pijl ----------
  const steun = el('div', {}); let nu = null;
  const loop = (p, naam) => { nu = p; A.go('kaart'); A.startGuide({ id: 'terug/' + p.id, lat: p.lat, lon: p.lon }, { naam, host: steun, nog: () => nu === p }); };
  A.on('guide', b => {
    if (b) { if (b.id !== 'terug/' + nu?.id) { nu = null; return; } if (nu.n || nu.f) document.querySelector('#guide .knoppen')?.before(el('div', { className: 'tr-info' }, nu.f && el('img', { src: nu.f, alt: 'Jouw foto van de plek' }), nu.n && el('p', { translate: false, textContent: nu.n }))); return; }
    const p = nu; nu = null; if (!p || !plekken.includes(p) || !A.me || PB.distance(A.me, p) > 30) return;
    setTimeout(() => { hoofd(); A.openPage('Gevonden?', v => v.append(el('div', { className: 'tr-leeg' }, speld(p.s, ' groot'), el('p', { textContent: 'Heb je hem gevonden? Dan kan deze plek weg.' }), btn('Ja, haal weg', 'check', () => weghalen(p), 'hoofd'), btn('Nee, bewaar hem', null, () => A.closePage())))); });
  });
  function haalWeg(p) { const i = plekken.indexOf(p); if (i >= 0) plekken.splice(i, 1); bewaar(); }
  // Een tik: weg, en terug naar de kaart. Was het per ongeluk, dan zet je hem met een tik weer terug.
  function weghalen(p) {
    const i = plekken.indexOf(p); if (i < 0) return; haalWeg(p); A.go('kaart'); A.home();
    A.toast('De plek is weg.', 'Zet terug', () => { if (plekken.includes(p)) return; if (!ruimte()) return A.toast('Je hebt al een andere plek.'); plekken.splice(i, 0, p); A.toast(bewaar() ? 'Hij staat er weer.' : 'Bewaren lukt niet op dit toestel.'); });
  }

  // ---------- pagina's ----------
  const hoofd = () => A.go('plek');
  A.addTab(A.tabs.length - 1, 'plek', 'Mijn plek', 'tr-terug', v => {
    const box = el('div', { className: 'tr' }); v.append(el('h2', { textContent: 'Mijn plek' }), el('p', { className: 'uitleg', textContent: 'Waar staat je fiets, je tent of je kluisje?' }), box);
    if (!plekken.length) return box.append(el('div', { className: 'tr-leeg' }, speld('fiets', ' groot'), el('h3', { textContent: 'Waar laat je je fiets?' }), el('p', { textContent: 'Onthoud de plek. Straks wijst de pijl je de weg terug.' }), btn('Onthoud deze plek', 'plus', nieuw, 'hoofd')), stappen());
    box.append(...plekken.map(p => el('article', { className: 'tr-kaart' }, el('button', { type: 'button', className: 'tr-top', onclick: () => detail(p) }, p.f ? el('img', { src: p.f, alt: '' }) : speld(p.s), el('span', { className: 't' }, el('b', { textContent: S[p.s][1] }), el('small', { textContent: wanneer(p.t) }), p.n && el('small', { translate: false, className: 'tr-n', textContent: p.n })), el('span', { className: 'tr-ver', textContent: ver(p) })), btn(NAAM, 'tr-terug', () => loop(p, S[p.s][1]), 'hoofd'), btn('Weghalen', 'wis', () => weghalen(p), 'knop-weg'))));
    box.append(plekken.length >= MAX ? el('p', { className: 'u-klein', textContent: 'Je hebt er 10. Haal er eerst een weg.' }) : ruimte() ? btn('Nog een plek onthouden', 'plus', nieuw) : el('ul', { className: 'lijst pijlen' }, A.action('pl-ster', 'Meer plekken onthouden', 'Met Plus: 10 plekken, foto’s en delen', P.open)), el('p', { className: 'u-klein', textContent: 'Je plekken staan alleen op dit toestel. Zet Pinloo op je beginscherm, dan blijven ze goed bewaard.' }));
  });
  const stappen = () => el('ol', { className: 'u-regels' }, ['Zet je fiets neer en tik op Onthoud deze plek.', 'Schrijf erbij waar hij staat, zoals rek 4.', 'Wil je terug? De pijl wijst de weg, met de meters erbij.'].map(t => el('li', {}, el('span', { textContent: t }))));
  function nieuw() {
    if (!ruimte()) return P.open();
    A.openPage('Onthoud deze plek', v => {
      const stand = el('p', { className: 'uitleg', role: 'status', textContent: 'Wat laat je hier achter?' }), tegels = el('div', { className: 'tr-tegels' }, ['fiets', 'tent', 'kluis', 'auto', 'slapen', 'afspreken', 'anders'].map(s => el('button', { type: 'button', onclick: () => zet(s, stand, tegels) }, ic('tr-' + s), el('span', { textContent: S[s][0] })))); v.append(stand, tegels);
      A.locate().catch(() => {});   // vast zoeken, dan is hij straks preciezer
    });
  }
  // Bewaart meteen met de plek die we al hebben. Pas als die er niet is, wachten we op de eerste die binnenkomt, ook als die nog grof is.
  async function meet() {
    if (A.me && Date.now() - A.me.at < 60000) return A.me;
    const grof = new Promise((ok, nee) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(g => ok(meting(g)), nee, { enableHighAccuracy: false, timeout: 20000, maximumAge: 30000 }) : nee());
    try { return await Promise.any([A.locate(), grof]); } catch (e) { throw e.errors?.[0] || e; }
  }
  const meting = g => ({ lat: g.coords.latitude, lon: g.coords.longitude, acc: g.coords.accuracy, at: g.timestamp || Date.now() });
  const zetOp = (p, m) => { p.lat = +m.lat.toFixed(6); p.lon = +m.lon.toFixed(6); p.acc = Math.round(m.acc); };
  // Daarna wordt de plek op de achtergrond preciezer: 7 seconden, en bij een grove plek hooguit 20.
  let fijn = null;
  function preciezer(p, m) {
    fijn?.stop(); if (m.acc <= 8 && Date.now() - m.at < 10000 || !navigator.geolocation) return;
    let oud = Date.now() - m.at > 10000; const start = Date.now();
    const stop = () => { navigator.geolocation.clearWatch(id); clearInterval(klok); if (fijn?.p === p) { const toon = fijn.toon; fijn = null; toon?.(); } };
    const id = navigator.geolocation.watchPosition(g => {
      if (fijn?.p !== p) return; if (!plekken.includes(p)) return stop(); const n = meting(g); if (n.at < start - 2000) return;
      if (oud || n.acc < p.acc) { oud = false; zetOp(p, n); bewaar(); fijn.toon?.(); } if (p.acc <= 8) stop();
    }, () => {}, { enableHighAccuracy: true, maximumAge: 0 });
    const klok = setInterval(() => { const t = Date.now() - start; if (t > 20000 || t > 7000 && !oud && p.acc <= 25) stop(); }, 500);
    fijn = { p, stop, toon: null };
  }
  async function zet(s, stand, tegels) {
    const alle = [...tegels.children]; if (alle[0].disabled) return; alle.forEach(b => { b.disabled = true; }); stand.textContent = 'Je plek zoeken. Blijf even staan.';
    let m; try { m = await meet(); } catch (e) { if (stand.isConnected) { stand.textContent = e.message; alle.forEach(b => { b.disabled = false; }); } return; }
    if (!stand.isConnected || !ruimte()) return;   // weggegaan: dan bewaren we niets
    const p = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), s, t: Date.now(), n: '', f: '' }; zetOp(p, m);
    plekken.unshift(p); if (!bewaar()) { plekken.shift(); kaart(); stand.textContent = 'Bewaren lukt niet op dit toestel.'; alle.forEach(b => { b.disabled = false; }); return; }
    navigator.vibrate?.(60); preciezer(p, m); A.closePage(); detail(p, true);
  }
  function detail(p, net) {
    if (!plekken.includes(p)) return;
    A.openPage(S[p.s][1], v => {
      const box = el('div', { className: 'tr' }); v.append(box);
      const fotoVak = el('div', { className: 'tr-foto' }), notitie = el('textarea', { id: 'tr-notitie', rows: 2, maxLength: 200, placeholder: 'Bijvoorbeeld: rek 4, naast de boom' }); notitie.value = p.n;
      let klok; const schrijf = () => { clearTimeout(klok); if (p.n !== notitie.value.trim()) { p.n = notitie.value.trim(); if (!bewaar()) A.toast('Bewaren lukt niet op dit toestel.'); } }; notitie.addEventListener('input', () => { clearTimeout(klok); klok = setTimeout(schrijf, 400); }); notitie.addEventListener('blur', schrijf);
      const kies = el('input', { type: 'file', accept: 'image/*', className: 'weg', id: 'tr-kies', onchange: async () => { const f = kies.files[0]; kies.value = ''; if (!f) return; const oud = p.f; try { p.f = await verklein(f); if (!bewaar()) throw 0; } catch { p.f = oud; bewaar(); A.toast('Deze foto lukt niet. Probeer een andere.'); } foto(); } });
      const foto = () => !P.heeft() && !p.f ? fotoVak.replaceChildren(el('button', { type: 'button', className: 'knop', onclick: P.open }, ic('tr-foto'), el('span', { textContent: 'Foto erbij' }), P.label())) : fotoVak.replaceChildren(...(p.f ? [el('img', { src: p.f, alt: 'Jouw foto van de plek' })] : []), kies, el('div', { className: 'rij' }, el('label', { htmlFor: 'tr-kies', className: 'knop', tabIndex: 0, role: 'button', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); kies.click(); } } }, ic('tr-foto'), el('span', { textContent: p.f ? 'Andere foto' : 'Foto erbij' })), p.f && btn('Foto weg', 'wis', () => { p.f = ''; bewaar(); foto(); })));
      foto();
      const acties = el('ul', { className: 'lijst' }, A.action('plek', 'Hier staat hij nu', 'Neem de plek waar jij nu bent', async () => { try { const m = await meet(); zetOp(p, m); p.t = Date.now(); bewaar(); preciezer(p, m); A.toast('De plek is aangepast.'); A.closePage(); detail(p, true); } catch (e) { A.toast(e.message); } }), A.inArea(p) && A.action('kaart', 'Zet hem preciezer', 'Schuif de kaart tot het klopt', () => begin(p)), A.action('deel', 'Stuur naar een vriend', P.heeft() ? 'Wie de link heeft, ziet deze plek' : 'Hoort bij Plus', () => !P.heeft() ? P.open() : A.send(p.s === 'afspreken' ? 'Hier spreken we af:' : 'Dit is de plek:', `${location.origin}${location.pathname}#samen=${p.lat.toFixed(5)},${p.lon.toFixed(5)},${p.s}`)));
      const hoe = el('span', {}), toon = () => { hoe.textContent = fijn?.p === p ? 'Blijf even staan. Je plek wordt nog preciezer.' : p.acc == null ? wanneer(p.t) : p.acc > 25 ? `Let op: ongeveer ${p.acc} meter precies. Maak ook een foto.` : `Ongeveer ${p.acc} meter precies`; }; toon(); if (fijn?.p === p) fijn.toon = toon;
      box.append(el('div', { className: 'tr-stand' }, speld(p.s), el('div', { role: 'status' }, el('b', { textContent: net ? 'Onthouden!' : ver(p) || 'Bewaard' }), hoe)),
        btn(NAAM, 'tr-terug', () => { schrijf(); loop(p, S[p.s][1]); }, 'hoofd'), fotoVak, el('label', { className: 'u-label', htmlFor: 'tr-notitie', textContent: 'Waar staat hij precies?' }), notitie, acties, btn('Weghalen', 'wis', () => { clearTimeout(klok); weghalen(p); }, 'knop-weg'));
    });
  }
  // Verkleint de foto. Daarmee verdwijnt ook de verborgen informatie, zoals waar en wanneer hij is gemaakt.
  async function verklein(f) {
    const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); }), img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
    const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); for (const q of [.7, .5, .35]) { const uit = c.toDataURL('image/jpeg', q); if (uit.length < 180000 || q === .35) return uit; }
  }

  // ---------- preciezer zetten ----------
  const kruis = el('div', { id: 'terug-richt', hidden: true }, el('span', { className: 'tr-kruis', 'aria-hidden': 'true' }), el('div', { className: 'tr-balk' }, el('p', { textContent: 'Schuif de kaart tot het kruis goed staat.' }), el('div', { className: 'rij' }, btn('Annuleer', null, () => klaar(false)), btn('Hier staat hij', 'check', () => klaar(true), 'hoofd')))); $('stage').append(kruis);
  function begin(p) { if (fijn?.p === p) fijn.stop(); richt = { p }; A.home(); A.go('kaart'); A.map.setView([p.lat, p.lon], 19, { animate: false }); kruis.hidden = false; document.body.classList.add('terug-richt'); kaart(); }
  function klaar(ja) { const p = richt?.p; richt = null; kruis.hidden = true; document.body.classList.remove('terug-richt'); if (!p) return; if (ja) { const c = A.map.getCenter(); p.lat = +c.lat.toFixed(6); p.lon = +c.lng.toFixed(6); p.acc = null; bewaar(); A.toast('De plek is aangepast.'); } else kaart(); hoofd(); detail(p); }

  // ---------- een plek van iemand anders ----------
  function ontvang(p) {
    gast = p; kaart(); hoofd(); A.openPage('Gedeelde plek', v => v.append(el('div', { className: 'tr' }, el('div', { className: 'tr-leeg' }, speld(p.s, ' groot'), el('h3', { textContent: S[p.s][0] }), el('p', { textContent: 'Iemand stuurde je deze plek.' }), btn('Loop erheen', 'tr-terug', () => loop(p, 'Gedeelde plek'), 'hoofd'), btn('Op de kaart', 'kaart', () => { A.go('kaart'); A.map.setView([p.lat, p.lon], 17); }),
      ruimte() && btn('Bewaar deze plek', 'plus', () => { const q = { ...p, id: Date.now().toString(36) + 'gast', acc: null, t: Date.now(), n: '', f: '' }; plekken.unshift(q); gast = null; bewaar(); hoofd(); detail(q); })))));
  }
  function uitLink() {
    const m = /^#samen=(\d{2}\.\d{1,6}),(-?\d{1,2}\.\d{1,6}),([a-z]+)$/.exec(location.hash); if (!m) return; history.replaceState(null, '', location.pathname + location.search);
    const p = { id: 'gedeeld', lat: +m[1], lon: +m[2], s: m[3], n: '', f: '' }; if (Object.hasOwn(S, p.s) && A.inArea(p)) ontvang(p); else A.toast('Deze link klopt niet.');
  }
  addEventListener('hashchange', uitLink); Promise.resolve(A.ready).catch(() => {}).then(() => setTimeout(uitLink));

  // ---------- aansluiten ----------
  P.erbij({ icoon: 'tr-terug', titel: '10 plekken onthouden', uitleg: 'Je fiets, auto, tent en meer', open: hoofd }); P.erbij({ icoon: 'tr-foto', titel: 'Foto bij je plek', uitleg: 'Zie precies waar hij staat', open: hoofd }); P.erbij({ icoon: 'deel', titel: 'Stuur je plek naar een vriend', uitleg: 'Die loopt er dan zo naartoe', open: hoofd });
  addEventListener('binloo-plus', () => { if (A.tab === 'plek' && !A.depth) A.render(); }); A.addStart(10, tegel); kaart();
  window.PBTerug = { open: hoofd, nieuw() { hoofd(); nieuw(); } };
})();
