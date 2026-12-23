// Engels voor toeristen. Laadt in <head>, vóór app.js, en haalt js/taal-en.js alleen op als de taal Engels is. Zie de uitleg boven in js/taal-en.js.
// De app zelf blijft Nederlands: deze laag vertaalt elke tekst zodra hij op de pagina komt, nog voor hij getekend wordt.
(function (root) {
  'use strict';
  const doc = root.document, KEY = 'pb_x_taal', CHOICES = ['nl', 'en'];

  // ---------- welke taal ----------
  const read = f => { try { return f(); } catch { return null; } };
  const wish = doc && new URLSearchParams(location.search).get('taal'), debug = wish === 'debug';
  const saved = doc && read(() => JSON.parse(localStorage.getItem(KEY)).keuze);
  const browser = doc ? [...(navigator.languages?.length ? navigator.languages : [navigator.language || 'nl'])] : ['en'];
  const auto = browser.some(l => /^(nl|fy|li)\b/i.test(l)) ? 'nl' : 'en';
  const lang = debug ? 'en' : [wish, saved].find(x => CHOICES.includes(x)) || auto;

  // ---------- vertalen ----------
  const MONTHS = { januari: 'January', februari: 'February', maart: 'March', april: 'April', mei: 'May', juni: 'June', juli: 'July', augustus: 'August', september: 'September', oktober: 'October', november: 'November', december: 'December' };
  const DAYS = { maandag: 'Monday', dinsdag: 'Tuesday', woensdag: 'Wednesday', donderdag: 'Thursday', vrijdag: 'Friday', zaterdag: 'Saturday', zondag: 'Sunday' };
  const HOURS = { ma: 'Mon', di: 'Tue', wo: 'Wed', do: 'Thu', vr: 'Fri', za: 'Sat', zo: 'Sun', jan: 'Jan', feb: 'Feb', mrt: 'Mar', apr: 'Apr', mei: 'May', jun: 'Jun', jul: 'Jul', aug: 'Aug', sep: 'Sep', okt: 'Oct', nov: 'Nov', dec: 'Dec', tot: 'to', feestdagen: 'public holidays', schoolvakantie: 'school holidays', dicht: 'closed', zonsopgang: 'sunrise', zonsondergang: 'sunset' };
  const either = o => Object.keys(o).map(w => `[${w[0]}${w[0].toUpperCase()}]${w.slice(1)}`).join('|');
  const PART = { n: '(\\d[\\d.,]*)', d: `((?:(?:${either(DAYS)}) )?\\d{1,2} (?:${either(MONTHS)})(?: \\d{4})?|(?:${either(MONTHS)}) \\d{4})`, t: '(.+?)', x: '(.+?)', h: '(.+)' };
  const HOLE = /\{([ndtxh]\d?)\}/g;
  let words = new Map(), patterns = [], keep = [], cache = new Map();
  const missing = new Set(), made = new Set();
  // Een tekst met gaten wordt een patroon: { re, names, en, size }.
  function pattern(nl, en) {
    const names = [...nl.matchAll(HOLE)].map(m => m[1]);
    const source = nl.split(HOLE).map((s, i) => i % 2 ? PART[s[0]] : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');
    return { re: new RegExp(`^${source}$`), names, en, size: nl.replace(HOLE, '').length };
  }
  function add(list) {
    for (const [nl, en] of Object.entries(list)) {
      if (nl.search(HOLE) < 0) { words.set(nl, en); continue; }
      patterns.push(pattern(nl, en));
    }
    patterns.sort((a, b) => b.size - a.size);   // de meest precieze eerst
    cache = new Map();
  }
  const fill = {
    n: s => s.replace(',', '.'),   // 1,2 km -> 1.2 km; een tweede keer verandert er niets meer
    d: s => s.replace(/[a-z]+/gi, m => MONTHS[m.toLowerCase()] || DAYS[m.toLowerCase()]),
    h: s => s.replace(/\p{L}+/gu, m => Object.hasOwn(HOURS, m) ? HOURS[m] : m),
    t: s => lookup(s),
    x: s => s
  };
  function lookup(s) {
    if (words.has(s)) return words.get(s);
    const up = s[0].toUpperCase() + s.slice(1);   // 'glasbak' vindt ook 'Glasbak'
    if (up !== s && words.has(up)) { const w = words.get(up); return w[0].toLowerCase() + w.slice(1); }
    for (const p of patterns) {
      const m = p.re.exec(s); if (!m) continue;
      const v = {}; let ok = true;
      p.names.forEach((name, i) => { if (ok && (v[name] = fill[name[0]](m[i + 1])) == null) ok = false; });
      if (ok) return p.en.replace(HOLE, (_, name) => v[name]);
    }
    return null;
  }
  const stays = s => keep.some(p => p.re.test(s.replace(/\s+/g, ' ').trim()));   // blijft met opzet Nederlands
  // Geeft de Engelse tekst, of null als die er niet is.
  function find(text) {
    const s = text.replace(/\s+/g, ' ').trim();
    if (!/\p{L}/u.test(s)) return null;
    let en = cache.get(s);
    if (en === undefined) {
      en = lookup(s);
      if (cache.size > 3000) cache.clear();
      cache.set(s, en);
      if (debug) { if (en != null) made.add(en); else if (!made.has(s) && !missing.has(s) && !stays(s)) { missing.add(s); console.info('[taal] geen Engels voor:', s); } }
    }
    return en;
  }
  const t = text => lang === 'en' && find(String(text)) || String(text);
  const api = root.PBTaal = { lang, t, add(list) { add(list); if (busy) walk(doc.documentElement); }, start, find, stays, get missing() { return [...missing]; } };

  // ---------- de pagina ----------
  const ATTRS = ['aria-label', 'title', 'placeholder', 'alt', 'aria-valuetext', 'aria-description'];
  // Namen van straten en eigen teksten: helemaal afblijven. In code en tekstvakken alleen de inhoud niet.
  const NAMES = '[translate=no],.notranslate,#results button>span', INSIDE = 'script,style,textarea,[contenteditable],svg', SKIP = `${NAMES},${INSIDE}`;
  let busy = false, observer;
  function text(n) { const en = find(n.data); if (en != null) { const now = n.data.match(/^\s*/)[0] + en + n.data.match(/\s*$/)[0]; if (now !== n.data) n.data = now; } }
  function attr(e, name) { const v = e.getAttribute(name); if (v) { const en = find(v); if (en != null && en !== v) e.setAttribute(name, en); } }
  function walk(node) {
    if (node.nodeType === 3) return text(node);
    if (node.nodeType !== 1 || node.matches(NAMES)) return;
    for (const name of ATTRS) if (node.hasAttribute(name)) attr(node, name);
    if (node.matches(INSIDE)) return;
    for (let k = node.firstChild; k; k = k.nextSibling) walk(k);
  }
  const free = (e, where = SKIP) => e && !e.closest(where);
  function changed(records) {
    for (const r of records) {
      if (r.type === 'childList') { if (r.addedNodes.length && free(r.target)) r.addedNodes.forEach(n => { if (n.parentNode === r.target) walk(n); }); }
      else if (r.type === 'attributes') { if (free(r.target, NAMES)) attr(r.target, r.attributeName); }
      else if (free(r.target.parentElement)) text(r.target);
    }
    observer.takeRecords();   // onze eigen wijzigingen niet nog eens bekijken
  }
  function start(list) {
    if (lang !== 'en') return;
    add(list.teksten); keep = list.blijft.map(s => pattern(s));
    if (!doc || busy) return;
    busy = true;
    doc.documentElement.lang = 'en';
    observer = new MutationObserver(changed);
    observer.observe(doc.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    walk(doc.documentElement);
    outside();
    // Zoeken in de Afvalhulp werkt met Nederlandse woorden: zet de Engelse erbij.
    const help = () => { if (Array.isArray(root.AFVAL)) for (const a of root.AFVAL) if (Array.isArray(a) && typeof a[3] === 'string') a[3] += ` ${find(a[0]) || ''} ${list.zoekwoorden[a[0]] || ''}`; };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', help); else help();
  }
  // Teksten die niet op de pagina komen: delen, kopiëren en vragen van de browser.
  function outside() {
    const said = s => { if (typeof s !== 'string') return s; const m = /^([\s\S]+?)( https?:\/\/\S+)$/.exec(s); return m ? t(m[1]) + m[2] : t(s); };
    if (navigator.share) { const old = navigator.share.bind(navigator); read(() => { navigator.share = d => old({ ...d, ...(d?.text && { text: said(d.text) }), ...(d?.title && { title: said(d.title) }) }); }); }
    if (navigator.clipboard?.writeText) { const old = navigator.clipboard.writeText.bind(navigator.clipboard); read(() => { navigator.clipboard.writeText = s => old(said(s)); }); }
    for (const n of ['alert', 'confirm', 'prompt']) { const old = root[n].bind(root); root[n] = (s, ...r) => old(said(s), ...r); }
  }
  if (!doc) return;
  if (lang === 'en') {
    // Schrijven terwijl de pagina laadt: zo is de woordenlijst er vóór het eerste beeld. Met defer kan dat niet en komt hij iets later.
    const me = doc.currentScript;
    if (me && !me.defer && !me.async && doc.readyState === 'loading') doc.write('<script src="js/taal-en.js"></' + 'script>');
    else doc.head.append(Object.assign(doc.createElement('script'), { src: 'js/taal-en.js' }));
  }

  // ---------- keuze bij Instellingen (volgorde 80 en hoger) ----------
  const BACK = 'pb_taal_terug';
  function pick(code) {
    if (code === lang) return;
    read(() => localStorage.setItem(KEY, JSON.stringify({ keuze: code }))); read(() => sessionStorage.setItem(BACK, '1'));
    history.replaceState(null, '', location.pathname + (read(() => localStorage.getItem(KEY)) ? '' : '?taal=' + code)); location.reload();
  }
  doc.addEventListener('DOMContentLoaded', () => {
    const A = root.PBApp; if (!A) return;
    A.addMore(90, () => [
      A.el('h3', { id: 'taal', translate: false, textContent: 'Taal / Language' }),
      A.el('div', { className: 'keuze twee', role: 'group', 'aria-label': 'Taal / Language', translate: false }, [['nl', 'Nederlands'], ['en', 'English']].map(([code, name]) => A.el('button', { type: 'button', lang: code, 'aria-pressed': String(code === lang), textContent: name, onclick: () => pick(code) })))]);
    if (read(() => sessionStorage.getItem(BACK))) { read(() => sessionStorage.removeItem(BACK)); if (A.openSettings) A.openSettings(); else A.go('meer'); addEventListener('load', () => doc.getElementById('taal')?.scrollIntoView({ block: 'center' })); }
  });
})(globalThis);
