// Alleen in de iPhone-app. Laadt als eerste en laat de website de echte iPhone gebruiken:
// locatie, trillen, delen en 'scherm blijft aan'. De website zelf weet hier bijna niets van.
(function () {
  'use strict';
  const C = window.Capacitor, LIVE = 'https://toinejanssenfamilie-design.github.io/Prullebak-zoeker/';
  if (!C?.nativePromise) return;
  window.PBIphone = true;   // x-snel.js laat dan de knoppen weg die alleen bij een website horen
  const roep = (plugin, wat, x = {}) => C.nativePromise(plugin, wat, x), zet = (o, k, value) => { try { Object.defineProperty(o, k, { value, configurable: true, writable: true }); } catch { /* mag niet */ } };
  zet(navigator, 'standalone', true);

  // ---------- locatie: één vraag van de iPhone zelf, zonder tweede vraag van de browser ----------
  const fout = e => ({ code: /0003|0007|0008/.test(e?.code) ? 1 : /0010/.test(e?.code) ? 3 : 2, message: String(e?.message || ''), PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
  const kijkers = new Map(); let nr = 0;
  zet(navigator, 'geolocation', {
    getCurrentPosition(ok, nee, o) { roep('Geolocation', 'getCurrentPosition', { ...o }).then(ok, e => nee?.(fout(e))); },
    watchPosition(ok, nee, o) { const id = ++nr; kijkers.set(id, C.nativeCallback('Geolocation', 'watchPosition', { ...o }, (p, e) => { if (!kijkers.has(id)) return; if (e) nee?.(fout(e)); else if (p?.coords) ok(p); })); return id; },
    clearWatch(id) { const k = kijkers.get(id); if (!kijkers.delete(id)) return; Promise.resolve(k).then(x => roep('Geolocation', 'clearWatch', { id: String(x) })).catch(() => {}); }
  });

  // ---------- bakken en toiletten komen van internet; zonder internet de laatst bewaarde ----------
  const haal = window.fetch.bind(window);
  window.fetch = (u, o) => {
    if (typeof u !== 'string' || !/^(data\/|manifest\.webmanifest)/.test(u)) return haal(u, o);
    return haal(LIVE + u, o).catch(e => { if (!u.startsWith('data/')) throw e; return haal(LIVE + u, { cache: 'force-cache' }); });
  };

  // ---------- delen, kopiëren, trillen, scherm aan ----------
  const echt = s => typeof s === 'string' ? s.replaceAll(/capacitor:\/\/localhost\/?/g, LIVE) : s;
  zet(navigator, 'share', d => roep('Share', 'share', { title: d?.title, text: echt(d?.text), url: echt(d?.url) }).then(() => {}, e => { throw new DOMException(String(e?.message || ''), /cancel/i.test(e?.message) ? 'AbortError' : 'NotAllowedError'); }));
  if (navigator.clipboard?.writeText) { const oud = navigator.clipboard.writeText.bind(navigator.clipboard); zet(navigator.clipboard, 'writeText', s => oud(echt(s))); }
  zet(navigator, 'vibrate', () => { roep('Haptics', 'notification', { type: 'SUCCESS' }).catch(() => {}); return true; });
  zet(navigator, 'wakeLock', { request: async () => { await roep('KeepAwake', 'keepAwake'); return { release: () => roep('KeepAwake', 'allowSleep').then(() => {}) }; } });

  // ---------- klok en batterij bovenin leesbaar houden, startscherm weg zodra de app er staat ----------
  const h = document.documentElement, balk = () => roep('StatusBar', 'setStyle', { style: h.dataset.theme === 'dark' ? 'DARK' : h.dataset.theme === 'light' ? 'LIGHT' : 'DEFAULT' }).catch(() => {});
  new MutationObserver(balk).observe(h, { attributes: true, attributeFilter: ['data-theme'] }); balk();
  addEventListener('DOMContentLoaded', () => setTimeout(() => roep('SplashScreen', 'hide', { fadeOutDuration: 200 }).catch(() => {}), 150));
})();
