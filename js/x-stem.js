// Stem in de wijzer, grotere letters en meer contrast. Letters en contrast werken ook op privacy.html (zonder PBApp).
(function (root) {
  'use strict';

  // ---------- wat zegt de stem, en wanneer (puur rekenwerk, los te testen) ----------
  const STAPPEN = [4000, 3000, 2000, 1500, 1000, 750, 500, 300, 200, 100, 50, 25];
  const PAUZE = 12000, WEG_PAUZE = 45000;
  function afstand(m) {
    if (m >= 950) { const km = (m / 1000).toFixed(1).replace('.', ',').replace(',0', ''); return `${km} kilometer`; }
    return `${Math.max(5, m >= 100 ? Math.round(m / 10) * 10 : Math.round(m / 5) * 5)} meter`;
  }
  // draai: graden tussen waar je heen kijkt en waar de bak staat. null = geen kompas.
  function kant(draai, wind) {
    if (draai == null) return `De bak is in het ${wind}.`;
    const r = ((draai % 360) + 540) % 360 - 180, a = Math.abs(r), z = r < 0 ? 'links' : 'rechts';
    return a <= 25 ? 'De bak is recht voor je.' : a <= 70 ? `De bak is schuin ${z} voor je.` : a <= 115 ? `De bak is ${z} van je.` : a <= 155 ? `De bak is schuin ${z} achter je.` : 'De bak is achter je.';
  }
  const ER = 'Je bent er. Kijk om je heen.';
  // s = { d: meters, acc: meters, er: bool, draai, wind }. Geeft { tekst, nu } of null (stil).
  function planner() {
    let laatst = null, laagst = 0, laatstD = 0, grens = 40, klaar = false;
    const zin = s => `Nog ${afstand(s.d)}. ${kant(s.draai, s.wind)}`;
    const onthoud = (s, t) => { laatst = t; laatstD = laagst = s.d; };
    return {
      // Nu iets zeggen omdat iemand erom vraagt (knop aan, of de vorige keer bleef het stil).
      vraag(s, t) { onthoud(s, t); if (s.er) klaar = true; return s.er ? ER : zin(s); },
      stap(s, t) {
        if (klaar) return null;
        if (s.er) { klaar = true; onthoud(s, t); return { tekst: ER, nu: true }; }
        if (laatst == null) { onthoud(s, t); return { tekst: zin(s) }; }
        laagst = Math.min(laagst, s.d);
        if (s.acc > Math.max(30, s.d) || t - laatst < PAUZE) return null;   // meting te grof, of net iets gezegd
        // Een stap die vlak na de vorige zin komt, slaan we over.
        if (STAPPEN.some(x => s.d <= x && x < laatstD * .8)) { grens = 40; onthoud(s, t); return { tekst: zin(s) }; }
        if (s.d > laagst + Math.max(grens, 2 * s.acc) && t - laatst >= WEG_PAUZE) {
          grens *= 2; onthoud(s, t); return { tekst: `Je loopt verder weg. ${zin(s)}` };
        }
        return null;
      }
    };
  }
  root.PBStem = { planner, afstand, kant };
  if (typeof document === 'undefined') return;

  // ---------- instellingen op dit toestel ----------
  const KEY = 'pb_x_stem', v = { stem: false, tekst: 'gewoon', contrast: 'auto' };
  try {
    const o = JSON.parse(localStorage.getItem(KEY)) || {};
    v.stem = o.stem === true;
    if (['groot', 'extra'].includes(o.tekst)) v.tekst = o.tekst;
    if (['gewoon', 'hoog'].includes(o.contrast)) v.contrast = o.contrast;
  } catch { /* geen opslag */ }
  const bewaar = () => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* vol of uit */ } };

  // ---------- letters en contrast ----------
  // Zet elke vaste lettermaat uit onze eigen stylesheets om naar maat x --letters. Zo groeien ook schermen van andere uitbreidingen mee.
  const klaarMet = new WeakSet();
  function maten(regels) {
    for (const r of regels) {
      if (r.style && /^[\d.]+px$/.test(r.style.fontSize)) r.style.setProperty('font-size', `calc(${r.style.fontSize} * var(--letters, 1))`, r.style.getPropertyPriority('font-size'));
      if (r.cssRules && !/keyframes/i.test(r.constructor.name)) maten(r.cssRules);
    }
  }
  function letters() {
    for (const s of document.styleSheets) if (!klaarMet.has(s) && !/\/vendor\//.test(s.href || '')) { try { maten(s.cssRules); klaarMet.add(s); } catch { /* nog niet geladen */ } }
  }
  const meer = matchMedia('(prefers-contrast: more)');
  function weergave() {
    const d = document.documentElement.dataset;
    if (v.tekst === 'gewoon') delete d.tekst; else d.tekst = v.tekst;
    if (v.contrast === 'hoog' || (v.contrast === 'auto' && meer.matches)) d.contrast = 'hoog'; else delete d.contrast;
    root.dispatchEvent(new Event('resize'));
  }
  letters(); weergave(); addEventListener('load', letters);
  meer.addEventListener?.('change', weergave);

  const A = root.PBApp;
  if (!A) return;
  const { el, ic, toast } = A;
  A.addIcon('stem', '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>');
  A.addIcon('stil', '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>');

  // ---------- de stem van de telefoon ----------
  const synth = root.speechSynthesis, kan = !!(synth && root.SpeechSynthesisUtterance);
  let stem = null, stemmen = [], ontgrendeld = false, bezig = null, wacht = 0, start = 0, gemeld = false;
  // Stemmen komen soms pas later binnen. Niet elke iPhone meldt dat, dus we kijken ook vlak voor het praten.
  function kies() {
    if (!kan) return;
    stemmen = [...synth.getVoices()];
    const nl = stemmen.filter(s => /^nl([-_]|$)/i.test(s.lang || ''));
    // Liefst een stem die op het toestel zelf werkt, en dan Nederlands uit Nederland.
    const punten = s => (s.localService ? 4 : 0) + (/^nl[-_]NL/i.test(s.lang) ? 2 : 0) + (/premium|enhanced|verbeterd/i.test(s.name) ? 1 : 0);
    stem = nl.sort((a, b) => punten(b) - punten(a))[0] || null;
  }
  const geenNl = () => { kies(); return stemmen.length > 0 && !stem; };
  function stop() {
    clearTimeout(wacht); clearTimeout(start); bezig = null;
    if (kan) { try { synth.cancel(); } catch { /* niets te stoppen */ } }
  }
  function vast(u) {   // de telefoon hield de stem tegen: wacht op een nieuwe tik
    if (bezig !== u) return;
    stop(); ontgrendeld = false; blok = true;
    if (!gemeld) { gemeld = true; toast('De stem bleef stil. Tik ergens op het scherm om het nog eens te proberen.'); }
  }
  let blok = false;
  // Moet bij een tik meteen worden aangeroepen, zonder wachten ertussen: anders blijft een iPhone stil.
  function zeg(tekst) {
    if (!kan || geenNl()) return;
    const u = new SpeechSynthesisUtterance(tekst);
    u.lang = stem ? stem.lang.replace('_', '-') : 'nl-NL'; if (stem) u.voice = stem;
    bezig = u;   // vasthouden, anders gooien sommige browsers hem halverwege weg
    const einde = () => { if (bezig === u) { bezig = null; clearTimeout(wacht); } };
    u.onstart = () => { if (bezig !== u) return; clearTimeout(wacht); ontgrendeld = true; blok = false; wacht = setTimeout(() => { if (bezig === u) stop(); }, 15000); };
    u.onend = einde;
    u.onerror = e => { if (e.error === 'interrupted' || e.error === 'canceled') einde(); else vast(u); };
    clearTimeout(wacht); wacht = setTimeout(() => vast(u), 4000);
    try { synth.resume(); synth.speak(u); } catch { vast(u); }
  }
  function onderbreek(tekst) {   // meteen na cancel praten gaat op sommige telefoons mis
    if (!bezig && !synth.speaking && !synth.pending) return zeg(tekst);
    stop(); start = setTimeout(() => { if (actief()) zeg(tekst); }, 120);
  }
  if (kan) { kies(); try { synth.addEventListener('voiceschanged', kies); } catch { synth.onvoiceschanged = kies; } }

  // ---------- in de wijzer ----------
  const guide = document.getElementById('guide');
  let plan = null, doel = null, klok = 0, begin = 0;
  const open = () => A.guiding && !guide.hidden, actief = () => v.stem && open() && !document.hidden;
  function stand() {
    const me = A.me, b = A.chosen; if (!me || !b) return null;
    const naar = PB.bearing(me, b);
    return { d: PB.distance(me, b), acc: me.acc || 0, er: guide.classList.contains('er'), draai: A.heading ? naar - A.heading.deg : null, wind: PB.wind(naar), oud: Date.now() - me.at > 30000 };
  }
  function tel() {
    if (!actief() || blok) return;
    const s = stand(); if (!s || s.oud) return;
    if (doel !== A.chosen) { doel = A.chosen; plan = planner(); begin = Date.now(); }
    if (!s.er && s.draai == null && Date.now() - begin < 2000) return;   // geef het kompas even tijd
    if ((bezig || start) && !s.er) return;                              // nooit zinnen opsparen
    const z = plan.stap(s, Date.now()); if (!z) return;
    if (z.nu) onderbreek(z.tekst); else zeg(z.tekst);
  }
  function vertel(voor = '') {
    const s = stand(); if (!s) return;
    if (doel !== A.chosen || !plan) { doel = A.chosen; plan = planner(); begin = Date.now(); }
    zeg(voor + (s.oud ? '' : plan.vraag(s, Date.now())));
  }
  function zet(aan) {
    if (aan && geenNl()) { toast('Je telefoon heeft geen Nederlandse stem. Voeg die toe bij de instellingen van je telefoon.'); return false; }
    v.stem = aan; bewaar(); gemeld = blok = false; stop(); knop(); return true;
  }
  function knop() {
    if (!kan || !open()) return;
    let k = guide.querySelector('.stemknop');
    if (!k) {
      k = el('button', { type: 'button', className: 'stemknop', onclick: () => { if (zet(!v.stem) && v.stem) vertel('Stem aan. '); } });
      const boven = guide.querySelector('.boven');
      if (boven) boven.insertBefore(k, boven.querySelector('.rond:last-child')); else guide.prepend(k);
    }
    k.setAttribute('aria-pressed', String(v.stem)); k.setAttribute('aria-label', 'Stem');
    k.replaceChildren(ic(v.stem ? 'stem' : 'stil'), el('span', { textContent: v.stem ? 'Stem aan' : 'Stem uit' }));
  }
  let was = false;
  function kijk() {
    const nu = open();
    if (nu && !guide.querySelector('.stemknop')) knop();
    if (nu === was) return; was = nu;
    if (nu) { plan = doel = null; gemeld = blok = false; clearInterval(klok); klok = setInterval(tel, 500); tel(); }
    else { clearInterval(klok); stop(); plan = doel = null; }
  }
  new MutationObserver(kijk).observe(guide, { attributes: true, attributeFilter: ['hidden'], childList: true });
  A.on('place', () => { if (was) tel(); });

  // Een iPhone laat de stem pas praten na een tik. De eerste tik (bijvoorbeeld op Start) zet hem stil klaar.
  document.addEventListener('click', e => {
    if (!v.stem || !kan || ontgrendeld || e.target.closest?.('.stemknop, .stemkeuze')) return;
    if (blok && open()) { blok = false; return vertel(); }
    if (bezig) return;
    const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'nl-NL'; u.onstart = u.onend = () => { ontgrendeld = true; };
    try { synth.speak(u); } catch { /* dan bij de volgende tik */ }
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { stop(); ontgrendeld = false; } });
  addEventListener('pagehide', stop);

  // ---------- instellingen in Meer ----------
  const keuze = (naam, nu, opties, doe, cls = '') => [el('h3', { textContent: naam }), el('div', { className: `keuze ${cls}${opties.length === 2 ? ' twee' : ''}`, role: 'group', 'aria-label': naam },
    opties.map(([w, t]) => el('button', { type: 'button', 'aria-pressed': String(nu === w), textContent: t, onclick: () => {
      doe(w); const view = document.getElementById('view'), y = view.scrollTop; A.render(); view.scrollTop = y;
      [...view.querySelectorAll('.keuze')].find(k => k.getAttribute('aria-label') === naam)?.children[opties.findIndex(o => o[0] === w)]?.focus({ preventScroll: true });
    } })))];
  A.addMore(80, () => [
    ...(kan ? [...keuze('Stem in de route', v.stem, [[false, 'Uit'], [true, 'Aan']], w => { if (w === v.stem) return; if (zet(w) && w) zeg('De stem staat aan.'); }, 'stemkeuze'),
      el('p', { className: 'uitleg stemuitleg', textContent: 'Zegt hoe ver de bak is en aan welke kant. Hoor je niets? Zet het geluid harder en de stille stand uit.' })]
      : [el('h3', { textContent: 'Stem in de route' }), el('p', { className: 'uitleg stemuitleg', textContent: 'Deze browser kan niet voorlezen.' })])
  ]);
  A.addMore(87, () => [
    ...keuze('Grootte van de letters', v.tekst, [['gewoon', 'Gewoon'], ['groot', 'Groot'], ['extra', 'Extra groot']], w => { v.tekst = w; bewaar(); weergave(); }),
    ...keuze('Contrast', v.contrast, [['auto', 'Automatisch'], ['gewoon', 'Gewoon'], ['hoog', 'Hoog']], w => { v.contrast = w; bewaar(); weergave(); })
  ]);
})(globalThis);
