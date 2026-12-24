// Jouw resultaten: grafiek, badges en je eigen gegevens. Alles blijft op dit toestel.
// We bewaren per keer alleen de tijd en de soort bak. Nooit welke bak of welke plek.
(function () {
  'use strict';
  const A = window.PBApp; if (!A) return;
  const { el, ic, btn, tile, addIcon } = A, NAME = 'Jouw resultaten', MAIN = 'pb_v2', NOTE = 'pb_x_badges_melding';
  const mine = A.data('badges', { soort: {} });
  if (!mine.v.soort || typeof mine.v.soort !== 'object' || Array.isArray(mine.v.soort)) mine.v.soort = {};
  // Hoe vaak je de kaart beter maakte. Alleen een aantal, op dit toestel.
  const mee = mine.v.mee = Object.fromEntries(['erbij', 'check', 'meld'].map(k => [k, Number.isInteger(mine.v.mee?.[k]) ? mine.v.mee[k] : 0]));
  const KINDS = { ...Object.fromEntries(PB.TYPE_IDS.map(t => [t, PB.TYPES[t].name])), hond: 'Hondenpoepbak' };
  const known = k => typeof k === 'string' && Object.hasOwn(KINDS, k);
  const kindOf = t => { const k = mine.v.soort[t]; return known(k) ? k : null; };
  const times = n => n === 1 ? '1 keer' : `${n} keer`;

  // ---------- datums ----------
  // Rekent met kalenderdagen, niet met blokken van 24 uur. Zo klopt het ook als de klok verspringt.
  const say = (d, o) => d.toLocaleDateString('nl-NL', o), big = s => s[0].toUpperCase() + s.slice(1);
  function buckets(kind, log, now) {
    const n = kind === 'dagen' ? 7 : 12, y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
    const start = i => kind === 'dagen' ? new Date(y, m, d - n + 1 + i) : new Date(y, m - n + 1 + i, 1);
    return Array.from({ length: n }, (_, i) => {
      const a = start(i), b = start(i + 1);
      return { n: log.filter(t => t >= a.getTime() && t < b.getTime()).length, now: i === n - 1,
        short: say(a, kind === 'dagen' ? { weekday: 'short' } : { month: 'short' }).replace('.', ''),
        long: big(say(a, kind === 'dagen' ? { weekday: 'long', day: 'numeric', month: 'long' } : { month: 'long', year: 'numeric' })) };
    });
  }

  // ---------- badges ----------
  // step(lijst) geeft hoe ver je bent. De badge is van jou zodra dat het doel is.
  const count = f => l => l.filter(f).length, uniq = f => l => new Set(l.map(f).filter(x => x != null)).size;
  const BADGES = [
    ['eerste', 'Eerste worp', 'Gooi 1 keer iets weg', 1, count(() => true), '<path d="M7 10h10l-1 10H8zM5.500 10h13M12 2.500v4.500M9.800 5 12 7.200 14.200 5"/>'],
    ['tien', 'Lekker bezig', 'Gooi 10 keer iets weg', 10, count(() => true), '<path d="M7 11v9H4v-9zM7 11l4-7.500a2 2 0 0 1 2 2V9h5a2 2 0 0 1 2 2.300l-1.200 7A2 2 0 0 1 16.800 20H7"/>'],
    ['vijftig', 'Vaste gast', 'Gooi 50 keer iets weg', 50, count(() => true), '<path d="M4 11.500 12 4l8 7.500M6.500 10v10h11V10M12 17.500s-2.500-1.500-2.500-3a1.300 1.300 0 0 1 2.500-.6 1.300 1.300 0 0 1 2.500.6c0 1.500-2.500 3-2.500 3z"/>'],
    ['honderd', 'Honderd keer', 'Gooi 100 keer iets weg', 100, count(() => true), '<path d="M4 8.500 6 7v10M12 7a2.500 2.500 0 0 0-2.500 2.500v5a2.500 2.500 0 0 0 5 0v-5A2.500 2.500 0 0 0 12 7zM19 7a2.500 2.500 0 0 0-2.500 2.500v5a2.500 2.500 0 0 0 5 0v-5A2.500 2.500 0 0 0 19 7z"/>'],
    ['glas', 'Rinkelaar', 'Ga 5 keer naar een glasbak', 5, count(x => x.k === 'glas'), '<path d="M10 2.500h4M10.500 2.500v5L8 11v9.500h8V11l-2.500-3.500v-5M8 14.500h8"/>'],
    ['papier', 'Papierheld', 'Ga 5 keer naar een papierbak', 5, count(x => x.k === 'papier'), '<path d="M3 11.500 21 4l-5 16-4.500-6zM11.500 14 21 4"/>'],
    ['plastic', 'Flessenvanger', 'Ga 5 keer naar een plasticbak', 5, count(x => x.k === 'plastic'), '<path d="M10 3h4v3l2 3v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V9l2-3zM8 12.500h8M8 16.500h8"/>'],
    ['mix', 'Sorteerder', 'Gebruik 3 soorten bakken', 3, uniq(x => x.k === 'onbekend' ? null : x.k), '<circle cx="12" cy="7" r="3.500"/><path d="M3.500 13.500h7v7h-7zM17.500 13l4 7.500h-8z"/>'],
    ['ochtend', 'Vroege vogel', 'Gooi iets weg tussen 5 en 9 uur', 1, count(x => x.h >= 5 && x.h < 9), '<path d="M3 18.500h18M6.500 18.500a5.500 5.500 0 0 1 11 0M12 5v4M4.500 10l2.500 2M19.500 10 17 12"/>'],
    ['weekend', 'Weekendwandelaar', 'Gooi iets weg in het weekend', 1, count(x => x.w === 0 || x.w === 6), '<path d="M4 16.500V8.500c2 2 4 1.500 5.500 0 1 3 3.500 4 8 4.700 1.700.3 2.500 1.500 2.500 3.300zM4 19.500h16"/>'],
    ['seizoen', 'Vier seizoenen', 'Gooi iets weg in elk seizoen', 4, uniq(x => Math.floor((x.m + 1) % 12 / 3)), '<path d="M5 19c0-9 5-14 15-14 0 10-5 15-14 14M5 20.500 13 12"/>'],
    ['veel', 'Bakkenkenner', 'Gooi 250 keer iets weg', 250, count(() => true), '<path d="m12 3 2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L12 16.800l-5.400 2.900 1.100-6.100-4.500-4.200 6.100-.8z"/>'],
    ['maker', 'Kaartmaker', 'Voeg 1 bak of toilet toe', 1, () => mee.erbij, '<path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM12 6.500v6M9 9.500h6"/>'],
    ['bouwer', 'Kaartbouwer', 'Voeg 10 bakken of toiletten toe', 10, () => mee.erbij, '<path d="M4 20V10l8-6 8 6v10M4 20h16M12 10v6M9 13h6"/>'],
    ['speurder', 'Speurder', 'Kijk 10 keer of een bak er nog staat', 10, () => mee.check, '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5.500 5.500M8 10.500l2 2 3-3.500"/>'],
    ['melder', 'Buurtheld', 'Meld 3 keer een volle of kapotte bak', 3, () => mee.meld, '<path d="M12 3l7 3v5.500c0 4.500-3 7.700-7 9.500-4-1.800-7-5-7-9.500V6zM12 8v5M12 16v.1"/>']
  ].map(([id, name, goal, need, step, icon]) => { addIcon('xb-' + id, icon); return { id, name, goal, need, step }; });
  const rows = log => log.map(t => { const d = new Date(t); return { k: kindOf(t), h: d.getHours(), w: d.getDay(), m: d.getMonth() }; });
  const state = log => { const r = rows(log); return BADGES.map(b => { const n = Math.min(b.need, b.step(r)); return { b, n, got: n >= b.need }; }); };
  addIcon('xb-grafiek', '<path d="M4 20h16M7 16v-4M12 16V5M17 16V9"/>');
  addIcon('xb-kopie', '<rect x="8" y="8" width="12" height="12.500" rx="2.500"/><path d="M16 8V5.500A2 2 0 0 0 14 3.500H6a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2h2"/>');
  addIcon('xb-wis', '<path d="M4 7h16M9 7V4h6v3M6.500 7l1 13.500h9l1-13.500M10 11v5.500M14 11v5.500"/>');
  // Elke badge is een kroonkurk met 21 tandjes.
  const teeth = Array.from({ length: 84 }, (_, i) => { const a = i * Math.PI / 42, r = 11.2 + .75 * Math.cos(i * Math.PI / 2); return `${(12 + r * Math.sin(a)).toFixed(2)} ${(12 - r * Math.cos(a)).toFixed(2)}`; });
  addIcon('xb-dop', `<path fill="currentColor" stroke="none" d="M${teeth.join('L')}z"/>`);
  const cap = (id, got) => el('span', { className: 'xb-dop' + (got ? ' heb' : ''), 'aria-hidden': 'true' }, ic('xb-dop'), ic('xb-' + id));

  // ---------- pagina ----------
  let range = 'dagen';
  function chart(host) {
    const log = A.log, list = buckets(range, log, new Date()), max = Math.max(1, ...list.map(x => x.n)), sum = list.reduce((s, x) => s + x.n, 0);
    const title = range === 'dagen' ? 'in de laatste 7 dagen' : 'in de laatste 12 maanden';
    const num = el('b', { textContent: times(sum) }), sub = el('span', { textContent: title });
    const cols = list.map(x => { const bar = el('i'); bar.style.height = `calc((100% - 20px) * ${x.n / max})`; return el('div', { className: 'xb-kolom' + (x.now ? ' nu' : '') }, el('div', { className: 'xb-ruimte' }, x.n > 0 && el('em', { textContent: x.n }), bar), el('span', { textContent: x.short })); });
    let on = -1;
    const pick = e => {
      const r = plot.getBoundingClientRect(), i = Math.max(0, Math.min(list.length - 1, Math.floor((e.clientX - r.left) / r.width * list.length)));
      on = on === i ? -1 : i; cols.forEach((c, j) => c.classList.toggle('kies', j === on));
      num.textContent = times(on < 0 ? sum : list[on].n); sub.textContent = on < 0 ? title : list[on].long;
    };
    const plot = el('div', { className: `xb-plot ${range}${sum ? '' : ' nul'}`, role: 'img', 'aria-label': `Staafgrafiek: ${times(sum)} ${title}. De lijst staat eronder.`, onclick: pick }, cols);
    const choice = [['dagen', '7 dagen'], ['maanden', '12 maanden']].map(([v, t]) => el('button', { type: 'button', 'aria-pressed': String(range === v), textContent: t, onclick: () => { range = v; chart(host); host.querySelector('[aria-pressed=true]').focus({ preventScroll: true }); } }));
    host.replaceChildren(el('div', { className: 'keuze twee', role: 'group', 'aria-label': 'Kies de periode' }, choice),
      el('div', { className: 'xb-vak' }, el('p', { className: 'xb-som', 'aria-live': 'polite' }, num, ' ', sub), plot,
        sum > 0 && el('p', { className: 'xb-klein', textContent: 'Tik op een staaf voor de datum.' }),
        el('details', {}, el('summary', { textContent: 'Bekijk als lijst' }), el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col', textContent: range === 'dagen' ? 'Dag' : 'Maand' }), el('th', { scope: 'col', textContent: 'Aantal' }))), el('tbody', {}, [...list].reverse().map(x => el('tr', {}, el('th', { scope: 'row', textContent: x.long }), el('td', { textContent: x.n }))))))));
  }
  function kinds() {
    const n = new Map(); for (const t of A.log) { const k = kindOf(t); n.set(k, (n.get(k) || 0) + 1); }
    const list = [...n].filter(x => x[0]).sort((a, b) => b[1] - a[1]), rest = n.get(null) || 0, max = Math.max(1, ...n.values());
    if (rest) list.push([null, rest]);
    return [el('ul', { className: 'lijst xb-soorten' }, list.map(([k, c]) => {
      const bar = el('i'); bar.style.width = c / max * 100 + '%';
      return el('li', { className: 'item' }, tile(k === 'hond' ? 'straat' : k || 'onbekend'), el('span', { className: 't' }, el('b', { textContent: k ? KINDS[k] : 'Niet bijgehouden' }), el('span', { className: 'xb-baan', 'aria-hidden': 'true' }, bar)), el('span', { className: 'm', textContent: c }));
    })), rest > 0 && el('p', { className: 'xb-klein', textContent: 'Niet bijgehouden: toen telden we de soort nog niet mee.' })];
  }
  function badges() {
    const all = state(A.log);
    return [el('p', { className: 'uitleg', textContent: `Je hebt er ${all.filter(x => x.got).length} van de ${all.length}.` }),
      el('ul', { className: 'xb-badges' }, all.map(({ b, n, got }) => el('li', { className: got ? 'heb' : '' }, cap(b.id, got), el('b', { textContent: b.name }), el('small', { textContent: b.goal }), el('span', { className: 'xb-stand' }, got ? [ic('check'), 'Gehaald'] : `${n} van ${b.need}`))))];
  }

  // ---------- je gegevens ----------
  const readMain = () => { try { const o = JSON.parse(localStorage.getItem(MAIN)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
  const okId = s => typeof s === 'string' && /^(node|way|relation|bgt|heemstede|gemeente|mens)\/\d{1,16}$/.test(s);
  const okTime = t => Number.isInteger(t) && t > 1577836800000 && t < Date.now() + 86400000;
  const okWhere = w => Array.isArray(w) && w.length === 2 && w.every(Number.isFinite);
  const okMee = m => Object.fromEntries(Object.keys(mee).map(k => { const n = m?.[k]; return [k, Number.isInteger(n) && n >= 0 && n <= 100000 ? n : 0]; }));   // oude kopieën hebben dit nog niet
  const moreMee = m => Object.fromEntries(Object.keys(mee).map(k => [k, Math.max(mee[k], m[k])]));
  const savedNow = () => { const s = readMain().saved; return Array.isArray(s) ? s.filter(okId) : []; };
  const exportText = () => JSON.stringify({ app: 'prullenbak-zoeker', versie: 1, weggegooid: A.log.map(t => [t, kindOf(t)]), bewaard: savedNow(), waar: Object.fromEntries(Object.entries(readMain().where || {}).filter(([id, w]) => okId(id) && okWhere(w))), mee: { ...mee } });
  function readText(text) {
    if (!text.trim()) throw new Error('Plak eerst je tekst in het vak.');
    let o; try { o = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { throw new Error('Deze tekst is niet compleet. Kopieer alles en probeer het nog eens.'); }
    if (o?.app !== 'prullenbak-zoeker' || o.versie !== 1 || !Array.isArray(o.weggegooid) || !Array.isArray(o.bewaard) || o.weggegooid.length > 50000 || o.bewaard.length > 5000) throw new Error('Deze tekst komt niet uit deze app.');
    return { log: o.weggegooid.filter(x => Array.isArray(x) && okTime(x[0])), saved: o.bewaard.filter(okId), where: Object.fromEntries(Object.entries(o.waar && typeof o.waar === 'object' ? o.waar : {}).filter(([id, w]) => okId(id) && okWhere(w)).slice(0, 5000)), mee: okMee(o.mee) };
  }
  // Voor je account: lezen, controleren en live terugzetten.
  window.PBKopie = {
    read: () => JSON.parse(exportText()),
    clean(o) { try { const d = readText(JSON.stringify(o)); return { app: 'prullenbak-zoeker', versie: 1, weggegooid: d.log.map(([t, k]) => [t, known(k) ? k : null]), bewaard: d.saved, waar: d.where, mee: d.mee }; } catch { return { app: 'prullenbak-zoeker', versie: 1, weggegooid: [], bewaard: [], waar: {}, mee: okMee() }; } },
    put(o) { for (const [t, k] of o.weggegooid) if (k) mine.v.soort[t] = k; Object.assign(mee, moreMee(okMee(o.mee))); mine.save(); A.setOwn({ log: o.weggegooid.map(x => x[0]), saved: o.bewaard, where: o.waar }); },
    get badges() { return state(A.log).filter(x => x.got).length; },
    wipe: done => wipe(done)
  };
  // app.js houdt de telling in het geheugen. Daarom laden we na wissen of terugzetten opnieuw.
  function restart(message) {
    try { sessionStorage.setItem(NOTE, message); } catch { /* dan zonder melding */ }
    history.replaceState(null, '', location.pathname + location.search); location.reload();
  }
  function bringBack(text) {
    const add = readText(text), main = readMain(), log = new Set(A.log), saved = new Set(savedNow()), n = log.size, s = saved.size;
    const kind = { ...mine.v.soort };
    for (const [t, k] of add.log) { log.add(t); if (known(k) && !known(kind[t])) kind[t] = k; }
    add.saved.forEach(id => saved.add(id));
    try {
      localStorage.setItem(MAIN, JSON.stringify({ ...main, log: [...log].sort((a, b) => a - b), saved: [...saved], where: { ...add.where, ...main.where } }));
      localStorage.setItem('pb_x_badges', JSON.stringify({ ...mine.v, soort: kind, mee: moreMee(add.mee) }));
    } catch { throw new Error('Opslaan lukt niet op dit toestel.'); }
    const a = log.size - n, b = saved.size - s;
    restart(a || b ? `Klaar. Erbij: ${times(a)} weggegooid en ${b} bewaarde ${b === 1 ? 'bak' : 'bakken'}.` : 'Alles uit deze tekst stond er al.');
  }
  // Eerst uitloggen: anders blijft de sessie bij Supabase bestaan. Wat in je account staat, blijft daar.
  async function wipe(done = () => restart('Je gegevens zijn gewist.')) {
    await window.PBSessie?.logout();
    try { await window.PBMens?.wipe(); } catch (e) { return A.toast(e.message); }   // ook wat je in de database zette
    try { Object.keys(localStorage).filter(k => k === MAIN || k.startsWith('pb_x_')).forEach(k => localStorage.removeItem(k)); } catch { return A.toast('Wissen lukt niet op dit toestel.'); }
    if (window.caches) for (const n of ['prullenbak-kaart', 'prullenbak-data']) await caches.delete(n).catch(() => {});   // laat zien waar je keek
    done();
  }
  function dataPart() {
    const box = el('div', { className: 'xb-doos' });
    const back = i => { menu(); box.querySelectorAll('button')[i].focus(); };
    const panel = (title, ...kids) => { const h = el('h4', { textContent: title, tabIndex: -1 }); box.replaceChildren(el('div', { className: 'xb-vak' }, h, ...kids)); h.focus({ preventScroll: true }); box.scrollIntoView({ block: 'nearest' }); };
    const menu = () => box.replaceChildren(el('ul', { className: 'lijst' },
      A.action('xb-kopie', 'Maak een kopie', 'Handig bij een nieuwe telefoon', () => {
        const t = el('textarea', { readOnly: true, rows: 4, value: exportText(), 'aria-label': 'Jouw gegevens als tekst', onclick: () => t.select() });
        panel('Jouw gegevens als tekst', el('p', { textContent: 'Kopieer de tekst en bewaar hem, bijvoorbeeld in Notities. Je telling, badges en bewaarde bakken zitten erin. Je instellingen niet.' }), t, btn('Kopieer de tekst', 'xb-kopie', () => { t.select(); A.copy(t.value, 'Gekopieerd. Bewaar de tekst op een veilige plek.'); }, 'hoofd'), btn('Klaar', null, () => back(0)));
      }),
      A.action('terug', 'Zet een kopie terug', 'Plak je bewaarde tekst', () => {
        const t = el('textarea', { rows: 4, placeholder: 'Plak hier je tekst', 'aria-label': 'Plak hier je tekst', autocomplete: 'off', spellcheck: false }), err = el('p', { className: 'xb-fout', role: 'alert' });
        panel('Zet een kopie terug', el('p', { textContent: 'We voegen de kopie toe. Wat je al hebt, blijft staan.' }), t, err, btn('Zet terug', 'check', () => { try { err.textContent = ''; bringBack(t.value); } catch (e) { err.textContent = e.message; } }, 'hoofd'), btn('Annuleer', null, () => back(1)));
      }),
      A.action('xb-wis', 'Wis mijn gegevens', 'Verwijder alles van dit toestel', () => panel('Alles wissen?', el('p', { textContent: 'Je telling, badges, bewaarde bakken, onthouden plekken en instellingen gaan weg van dit toestel. Je kunt dit niet terugdraaien. Maak eerst een kopie als je ze later nog wilt. Plekken van Breng me terug zitten niet in de kopie.' }), window.PBSessie?.user && el('p', { textContent: 'Je wordt ook uitgelogd. Wat in je account staat, blijft daar.' }), btn('Nee, bewaar alles', null, () => back(2)), btn('Ja, wis alles', 'xb-wis', () => wipe(), 'xb-rood')))));
    menu(); return box;
  }
  function page(v) {
    if (A.log.length) { const host = el('div'); chart(host); v.append(host, el('h3', { textContent: 'Per soort bak' }), ...kinds().filter(Boolean)); }
    else v.append(el('div', { className: 'leegvak xb-leeg' }, el('b', { textContent: 'Begin met je eerste bak' }), el('p', { textContent: 'Loop naar een bak en tik daar op Weggegooid. Dan zie je hier je telling.' }), btn('Zoek een bak', 'gaan', () => A.find(), 'hoofd')));
    v.append(el('h3', { textContent: 'Badges' }), ...badges(), el('h3', { textContent: 'Jouw gegevens' }), el('p', { className: 'uitleg', textContent: window.PBSessie?.user ? 'Dit staat op dit toestel en in je account. Per keer bewaren we de tijd en de soort bak, niet de plek.' : 'Alles staat alleen op dit toestel. Per keer bewaren we de tijd en de soort bak, niet de plek.' }), dataPart());
  }
  const open = () => { A.go('meer'); A.openPage(NAME, page); };
  // Bovenaan Meer: hoe vaak je iets weggooide en hoe ver je bent met de badges.
  A.addMore(15, () => {
    const all = state(A.log), got = all.filter(x => x.got), next = all.filter(x => !x.got && x.n).sort((a, b) => b.n / b.b.need - a.n / a.b.need)[0] || all.find(x => !x.got), bar = el('i'); bar.style.width = Math.round((next ? next.n / next.b.need : 1) * 100) + '%';
    return el('button', { type: 'button', className: 'xb-held', onclick: open },
      el('span', { className: 'xb-getal' }, el('b', { textContent: String(A.log.length) }), el('small', { textContent: 'keer' })),
      el('span', { className: 't' }, el('b', { textContent: NAME }), el('small', { textContent: `${got.length} van de ${all.length} badges` }), el('span', { className: 'xb-balk', 'aria-hidden': 'true' }, bar), next && el('small', { textContent: `Volgende: ${next.b.name}` })));
  });

  // Bij Instellingen: rechtstreeks naar kopie, terugzetten en wissen.
  A.addMore(95, () => el('ul', { className: 'lijst' }, A.action('xb-kopie', 'Mijn gegevens', 'Kopie maken of wissen', () => A.openPage('Mijn gegevens', v => v.append(dataPart())))));

  // ---------- nieuwe badge ----------
  const party = el('div', { id: 'xb-feest', role: 'status' }); document.body.append(party);
  let timer; const stop = () => { clearTimeout(timer); party.replaceChildren(); };
  function celebrate(list) {
    if (A.pref('feest') === 'uit') return;   // Instellingen: Badge-meldingen
    const still = PBKaart.rustig(), b = list[0];
    const bits = still ? [] : Array.from({ length: 12 }, (_, i) => { const s = el('i', { className: 'xb-snip' }), a = i * Math.PI / 6; s.style.setProperty('--x', Math.round(Math.cos(a) * 58) + 'px'); s.style.setProperty('--y', Math.round(Math.sin(a) * 46) + 'px'); return s; });
    party.replaceChildren(el('div', { className: 'xb-kaart' + (still ? '' : ' beweeg') }, el('span', { className: 'xb-midden', 'aria-hidden': 'true' }, bits, cap(b.id, true)),
      el('div', {}, el('small', { textContent: list.length > 1 ? `${list.length} nieuwe badges` : 'Nieuwe badge' }), el('b', { textContent: list.map(x => x.name).join(' en ') })), A.round('Sluiten', 'kruis', stop),
      btn('Bekijk je badges', null, () => { stop(); open(); const h = [...document.querySelectorAll('#view h3')].find(x => x.textContent === 'Badges'); h?.scrollIntoView(); })));
    clearTimeout(timer); const weg = () => { if (party.contains(document.activeElement)) timer = setTimeout(weg, 4000); else stop(); }; timer = setTimeout(weg, 10000);
  }
  A.on('choose', stop);
  A.on('thrown', b => {
    const log = A.log, t = log.at(-1); if (t == null) return;
    const before = new Set(state(log.slice(0, -1)).filter(x => x.got).map(x => x.b.id));
    // Bij een bak met meer soorten telt de soort die je zocht.
    const k = b?.dog ? 'hond' : b?.types?.includes(A.filter) ? A.filter : b?.types?.[0];
    if (known(k)) { mine.v.soort[t] = k; mine.save(); }
    const fresh = state(log).filter(x => x.got && !before.has(x.b.id)).map(x => x.b);
    if (fresh.length) celebrate(fresh);
  });

  addEventListener('binloo-mee', e => {
    if (!Object.hasOwn(mee, e.detail)) return; const have = () => state(A.log).filter(x => x.got).map(x => x.b), before = new Set(have().map(b => b.id));
    mee[e.detail]++; mine.save(); const fresh = have().filter(b => !before.has(b.id)); if (fresh.length) setTimeout(celebrate, 1500, fresh);   // na de melding 'bedankt'
  });

  // Na wissen of terugzetten: terug naar deze pagina, met een melding.
  try { const m = sessionStorage.getItem(NOTE); if (m) { sessionStorage.removeItem(NOTE); open(); A.toast(m); } } catch { /* geen opslag */ }
})();
