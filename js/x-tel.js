// Telt bezoek, zonder mensen te volgen: één keer per toestel per dag gaat er één woord naar onze database, namelijk hoe je hier kwam. Geen nummer, geen plek, geen cookie.
// Een link met ?van=tiktok telt als 'tiktok'. Zo zien we welke reclame werkt. Zet je in je browser 'niet volgen' aan, dan telt er niets.
// Hier staat ook de uitleg om de vraag naar je locatie op een iPhone maar één keer te krijgen.
(function () {
  'use strict';
  const A = window.PBApp, M = window.PBMens; if (!A || !M) return;
  const { el, action } = A, d = A.data('tel', { dag: '', plus: '', keer: 0, tip: false }), vandaag = () => new Date().toLocaleDateString('sv-SE');
  const q = new URLSearchParams(location.search), van = (q.get('van') || '').toLowerCase().slice(0, 20), hash = location.hash;
  if (q.has('van')) { q.delete('van'); history.replaceState(history.state, '', location.pathname + (q.size ? '?' + q : '') + location.hash); }
  function bron() {
    if (van) return van; if (/^#(groep|samen)=/.test(hash)) return 'vrienden';
    let h = ''; try { h = new URL(document.referrer).hostname; } catch { /* rechtstreeks */ }
    if (h === location.hostname) return 'gids'; if (/^#plek=/.test(hash)) return 'gedeeld';
    if (/(^|\.)(google|bing|duckduckgo|ecosia)\./.test(h)) return 'google'; if (/tiktok/.test(h)) return 'tiktok'; if (/instagram|facebook/.test(h)) return 'instagram';
    return navigator.standalone || matchMedia('(display-mode: standalone)').matches ? 'app' : h ? 'site' : 'direct';
  }
  const mag = () => !navigator.globalPrivacyControl && navigator.doNotTrack !== '1' && !window.PBBaas?.ben();
  function tel(k, wat) { if (!mag() || d.v[k] === vandaag()) return; d.v[k] = vandaag(); d.save(); M.call('binloo_tel', { p_bron: wat }).catch(() => {}); }
  const b = bron(); Promise.resolve(A.ready).catch(() => {}).then(() => setTimeout(() => tel('dag', b), 2500));
  window.PBTel = { plus: () => tel('plus', 'plus-bekeken') };

  // ---------- locatie maar één keer vragen (iPhone) ----------
  const ios = /iPhone|iPad/.test(navigator.userAgent), pagina = () => A.openPage('Locatie maar één keer vragen', v => v.append(el('div', { className: 'in-vak' },
    el('p', { textContent: 'Je iPhone vraagt dit bij elke website steeds opnieuw. Zo zet je dat uit voor Pinloo:' }),
    el('ol', {}, ['Open pinloo.nl in Safari.', 'Tik links in de adresbalk op het paginamenu of op aA.', 'Kies Website-instellingen. Staat dat er niet? Tik dan eerst op de drie puntjes.', 'Zet Locatie op Sta toe.', 'Sluit Pinloo en open het opnieuw.'].map(t => el('li', { textContent: t }))),
    el('p', { textContent: 'Wil je het later weer uitzetten? Dat kan op dezelfde plek.' }))));
  if (!ios) return;
  A.addMore(82.5, () => el('ul', { className: 'lijst pijlen' }, action('plek', 'Locatie maar één keer vragen', 'Zo stel je dat in op je iPhone', pagina)));
  // Eén keer een tip, als je iPhone het al op drie dagen heeft gevraagd.
  let klaar = false; addEventListener('binloo-plek', async () => {
    if (klaar || d.v.tip) return; klaar = true; const s = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null); if (!s || s.state === 'granted' || d.v.dagp === vandaag()) return;
    d.v.dagp = vandaag(); d.v.keer++; if (d.v.keer >= 3 && !A.guiding) { d.v.tip = true; setTimeout(() => A.toast('Vraagt je iPhone steeds om je locatie?', 'Zet dat uit', pagina), 1500); } d.save();
  });
})();
