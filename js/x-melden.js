// Vol of kapot melden: zoekt de gemeente, maakt een tekst en wijst de officiële weg. Verstuurt zelf niets.
(function () {
  'use strict';
  const A = window.PBApp; if (!A) return;
  const { el, btn, link, ic } = A;
  A.addIcon('bel', '<path d="M6.500 3.500h3l1.500 4.500-2 1.500a12 12 0 0 0 5.500 5.500l1.500-2 4.500 1.500v3a2 2 0 0 1-2.200 2A17 17 0 0 1 4.500 5.700a2 2 0 0 1 2-2.200z"/>');
  A.addIcon('kopie', '<rect x="8.500" y="8.500" width="12" height="12" rx="2.500"/><path d="M15.500 5.500v-1a1.500 1.500 0 0 0-1.500-1.500H5A1.500 1.500 0 0 0 3.500 4.500V14A1.500 1.500 0 0 0 5 15.500h.500"/>');

  // Nagekeken op de eigen website van elke gemeente (veld bron). Niet kunnen lezen = geen meldweg, alleen de gewone website.
  const CHECKED = '23 december 2026';
  const MEERLANDEN = { tel: '0297381717', toon: '0297 381 717' };
  const WAYS = {
    Haarlem: { bron: 'https://haarlem.nl/contact-iets-melden-klacht-idee', web: ['Open Melding doen', 'https://haarlem.nl/melding-doen'], bel: { tel: '14023', toon: '14 023' }, uitleg: 'Kies op de website voor afval. Bellen kan op werkdagen van 8.30 tot 16.30 uur.' },
    Heemstede: { bron: 'https://www.heemstede.nl/melding-doen/afval-melden', web: ['Open Meerlanden', 'https://www.meerlanden.nl/contact'], bel: MEERLANDEN, uitleg: 'In Heemstede meld je dit bij afvalbedrijf Meerlanden.' },
    Bloemendaal: { bron: 'https://www.bloemendaal.nl/melding-doen/afval-melden', kies: straat => straat
      ? { web: ['Open het formulier', 'https://eloket.bloemendaal.nl/mozard/!suite09.scherm1089?mWfr=2308&CAT=50700'], uitleg: 'Dit is het formulier van de gemeente voor zwerfafval en volle prullenbakken.' }
      : { bel: MEERLANDEN, uitleg: 'Containers in Bloemendaal meld je bij afvalbedrijf Meerlanden.' } },
    Hillegom: { bron: 'https://hillegom.nl/diensten-en-informatie/bouwen-wonen-mobiliteit/afval/melding-openbare-ruimte/', web: ['Open BuitenBeter', 'https://buitenbeter.nl/web/#/hltsamen?lang=nl'], uitleg: 'Hillegom gebruikt BuitenBeter voor meldingen op straat.' },
    Beverwijk: { bron: 'https://www.beverwijk.nl/melding-openbare-ruimte', web: ['Open Fixi', 'https://fixi.nl#/issue/new+map'], bel: { tel: '0251256256', toon: '0251 256 256' }, uitleg: 'Beverwijk gebruikt Fixi voor meldingen op straat.' },
    Haarlemmermeer: { site: 'https://haarlemmermeergemeente.nl/' },
    Velsen: { site: 'https://www.velsen.nl/' },
    Zandvoort: { site: 'https://zandvoort.nl/' }
  };
  const OTHER = 'Andere gemeente', NEAR = 150, STREET = 60;   // meters

  // Alleen na een tik. Stuurt de plek van de bak, niet die van jou.
  async function lookup(b) {
    const u = new URLSearchParams({ lat: b.lat.toFixed(6), lon: b.lon.toFixed(6), distance: NEAR, rows: 50 });
    u.append('type', 'gemeente'); u.append('type', 'weg');
    const r = await fetch('https://api.pdok.nl/bzk/locatieserver/search/v3_1/reverse?' + u, { signal: AbortSignal.timeout(9000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const docs = ((await r.json()).response?.docs || []).filter(d => typeof d.weergavenaam === 'string').sort((x, y) => (x.afstand ?? 0) - (y.afstand ?? 0));
    const names = docs.filter(d => d.type === 'gemeente').map(d => d.weergavenaam.replace(/^gemeente\s+/i, '').trim().slice(0, 60)).filter(Boolean);
    const road = docs.find(d => d.type === 'weg' && Number(d.afstand) <= STREET);
    return { names: [...new Set(names)], street: road ? road.weergavenaam.trim().slice(0, 90) : '' };
  }

  function report(b) {
    const plek = `https://www.openstreetmap.org/?mlat=${b.lat.toFixed(5)}&mlon=${b.lon.toFixed(5)}#map=19/${b.lat.toFixed(5)}/${b.lon.toFixed(5)}`;
    const s = { wat: 'vol', street: '', town: '', near: [], state: '', text: '' };
    const zin = () => `De ${A.typeName(b).toLowerCase()}${s.street ? ` bij ${s.street}` : ''} ${b.types.length > 1 && !b.dog ? 'zijn' : 'is'} ${s.wat}.`;
    let line = zin();
    s.text = `Hallo,\n\n${line} Kunt u ernaar kijken?\n\nPlek op de kaart:\n${plek}\n\nAlvast bedankt.`;
    // Alleen onze eigen zin verandert mee. Wat je zelf typt, blijft staan.
    const change = f => { f(); const n = zin(); s.text = s.text.replace(line, () => n); line = n; };

    A.openPage('Vol of kapot', v => {
      const what = el('div', { className: 'keuze twee', role: 'group', 'aria-label': 'Wat is er met de bak?' });
      const area = el('textarea', { className: 'x-meld-tekst', rows: 9, value: s.text, 'aria-label': 'Je bericht', oninput: () => { s.text = area.value; } });
      const town = el('div', { className: 'x-meld-vak' }), way = el('div', { className: 'x-meld-vak' });
      const update = f => { change(f); area.value = s.text; };

      function drawWhat() {
        what.replaceChildren(...[['vol', 'Vol'], ['kapot', 'Kapot']].map(([id, t]) => el('button', { type: 'button', textContent: t, 'aria-pressed': String(s.wat === id), onclick: () => { update(() => { s.wat = id; }); drawWhat(); what.children[id === 'vol' ? 0 : 1].focus(); } })));
      }
      function pick(name) { s.town = name; drawTown(); drawWay(); }
      function drawTown() {
        const names = [...new Set([...Object.keys(WAYS), ...s.near, ...(s.town && s.town !== OTHER ? [s.town] : [])])].sort((x, y) => x.localeCompare(y, 'nl'));
        const list = el('select', { className: 'x-meld-kies', 'aria-label': 'Gemeente', onchange: () => pick(list.value) },
          el('option', { value: '', textContent: 'Kies je gemeente' }), [...names, OTHER].map(n => el('option', { value: n, textContent: n })));
        list.value = s.town;
        const say = { zoekt: 'Gemeente zoeken…', fout: 'Zoeken lukt nu niet. Kies de gemeente zelf.', leeg: 'Geen gemeente gevonden. Kies hem zelf.', grens: 'De bak staat vlak bij een grens. Welke gemeente is het?', klaar: 'Gevonden. Klopt het niet? Kies zelf een andere.' }[s.state];
        const b1 = btn(s.state === 'zoekt' ? 'Even geduld…' : 'Zoek gemeente en straat', 'zoek', search); b1.disabled = s.state === 'zoekt';
        town.replaceChildren(...[
          !/^(klaar|grens)$/.test(s.state) && b1,
          el('p', { role: 'status', className: 'x-meld-klein', textContent: say || 'We sturen dan de plek van de bak naar PDOK, een dienst van de overheid. Jouw eigen plek niet.' }),
          s.state === 'grens' && el('div', { className: 'x-meld-grens' }, s.near.map(n => { const k = btn(n, '', () => pick(n), s.town === n ? 'hoofd' : ''); k.setAttribute('aria-pressed', String(s.town === n)); return k; })),
          list].filter(Boolean));
      }
      async function search() {
        s.state = 'zoekt'; drawTown();
        try {
          const r = await lookup(b);
          s.near = r.names; s.state = r.names.length > 1 ? 'grens' : r.names.length ? 'klaar' : 'leeg';
          if (r.names.length === 1) s.town = r.names[0]; else if (r.names.length > 1) s.town = '';
          change(() => { s.street = r.street; });
        } catch { s.state = 'fout'; }
        s.redraw();
      }
      function drawWay() {
        const w = WAYS[s.town], c = w && (w.kies ? w.kies(b.dog || b.types.includes('straat')) : w), kids = [];
        if (!s.town) kids.push(el('p', { className: 'x-meld-klein', textContent: 'Kies eerst de gemeente. Dan zie je hier waar je het meldt.' }));
        else if (w?.bron) {
          kids.push(el('p', { textContent: c.uitleg }));
          if (c.web) kids.push(link(c.web[0], 'gaan', c.web[1]));
          if (c.bel) kids.push(el('a', { className: 'knop', href: 'tel:' + c.bel.tel }, ic('bel'), el('span', { textContent: 'Bel ' + c.bel.toon })));
          kids.push(el('p', { className: 'x-meld-klein' }, `Nagekeken op ${CHECKED}. `, el('a', { href: w.bron, target: '_blank', rel: 'noopener', textContent: `Bron: gemeente ${s.town}` })));
        } else {
          kids.push(el('p', { textContent: `${s.town === OTHER ? 'Voor deze gemeente' : `Voor ${s.town}`} hebben we de meldpagina niet kunnen controleren. Zoek op de website van de gemeente naar "melding doen".` }));
          if (w) kids.push(link(`Website ${s.town}`, 'gaan', w.site));
        }
        way.replaceChildren(...kids);
      }
      s.redraw = () => { area.value = s.text; drawTown(); drawWay(); };

      drawWhat(); drawTown(); drawWay();
      v.append(
        el('h3', { textContent: '1. Wat is er?' }), what,
        el('h3', { textContent: '2. Welke gemeente?' }), town,
        el('h3', { textContent: '3. Je bericht' }), el('div', { className: 'x-meld-vak' }, area,
          el('p', { className: 'x-meld-klein', textContent: 'Klopt de straat? Je kunt de tekst aanpassen.' }),
          btn('Kopieer bericht', 'kopie', () => A.copy(s.text, 'Gekopieerd. Plak het in je melding.'), 'hoofd'),
          navigator.share && btn('Deel bericht', 'deel', () => navigator.share({ text: s.text }).catch(() => {}))),
        el('h3', { textContent: '4. Melden' }), way,
        el('p', { className: 'x-meld-klein x-meld-slot', textContent: 'De app verstuurt niets. Jij doet de melding zelf.' }));
    });
  }
  A.report = report;
})();
