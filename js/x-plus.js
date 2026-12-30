// Pinloo Plus: wie heeft het, en de pagina die uitlegt wat je krijgt. Of je Plus hebt, staat op de server (private.plus). Hier onthouden we het, zodat het ook zonder internet werkt.
// Andere delen gebruiken PBPlus.heeft() en luisteren naar 'binloo-plus'.
(function () {
  'use strict';
  const A = window.PBApp, S = window.PBSessie, M = window.PBMens; if (!A || !S || !M) return;
  const { el, btn, ic } = A, NAAM = 'Pinloo Plus', PRIJS = '€ 2,99';
  const mem = A.data('plus', { id: '', aan: false }); let host = null; const extra = [];
  A.addIcon('pl-ster', '<path d="m12 3 2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L12 16.800l-5.400 2.900 1.100-6.100-4.500-4.200 6.100-.8z"/>');
  const heeft = () => !!S.user && mem.v.id === S.user.id && mem.v.aan === true;
  const meld = () => { dispatchEvent(new Event('binloo-plus')); vul(); if (A.tab === 'meer' && !A.depth) A.render(); };
  async function kijk() {
    const id = S.user?.id, was = heeft(); if (!id) { if (mem.v.id) { mem.v.id = ''; mem.v.aan = false; mem.save(); meld(); } return; }
    let aan; try { aan = await M.call('binloo_plus') === true; } catch { return; }   // geen internet: wat we al wisten
    if (S.user?.id !== id) return; mem.v.id = id; mem.v.aan = aan; mem.save(); if (was !== aan) meld();
  }
  // ---------- kopen ---------- via de Edge Function `betaal` en Creem. De knop gaat vanzelf aan zodra de server zegt dat het mag.
  let winkel = null, melding = '';   // winkel: { koop, test }
  const FOUT = { NIET_INGELOGD: 'Log opnieuw in.', HEEFT_AL: 'Je hebt al Plus.', TE_VAAK: 'Je hebt dit te vaak geprobeerd. Wacht een uur en probeer het opnieuw.', NIET_TE_KOOP: 'Plus is nog niet te koop.' };
  async function kassa(actie, extra) {
    const at = await S.token(); let r; try { r = await fetch(S.BASE + '/functions/v1/betaal', { method: 'POST', headers: { apikey: S.KEY, 'Content-Type': 'application/json', ...(at && { Authorization: 'Bearer ' + at }) }, body: JSON.stringify({ actie, ...extra }), signal: AbortSignal.timeout(20000), referrerPolicy: 'no-referrer', credentials: 'omit' }); } catch { throw new Error('Dat lukt nu niet. Controleer je internet.'); }
    const d = await r.json().catch(() => null); if (r.ok && d) return d; throw new Error(FOUT[d?.fout] || 'Dat lukt nu niet. Probeer het later nog eens.');
  }
  const vraagWinkel = () => kassa('stand').then(d => { winkel = { koop: d.koop === true, test: d.test === true }; vul(); }, () => {});
  function koopknop(tekst) {
    const mis = el('p', { className: 'xa-fout', role: 'alert' }), vink = el('input', { type: 'checkbox', id: 'pl-akkoord' }), knop = el('button', { type: 'button', className: 'knop hoofd', textContent: tekst, onclick: async () => {
      mis.textContent = ''; if (!vink.checked) { mis.textContent = 'Zet eerst het vinkje aan.'; return vink.focus(); }
      knop.disabled = true; try { const { link } = await kassa('koop', { akkoord: true }); if (!/^https:\/\/([a-z0-9-]+\.)*creem\.io\//.test(link)) throw new Error('Dat lukt nu niet. Probeer het later nog eens.'); location.href = link; } catch (e) { mis.textContent = e.message; knop.disabled = false; }
    } });
    return [el('label', { className: 'pl-akkoord', htmlFor: 'pl-akkoord' }, vink, el('span', { textContent: 'Ik wil Plus meteen gebruiken. Ik weet dat ik de koop dan niet meer binnen 14 dagen kan annuleren.' })), mis, knop, el('p', { className: 'u-klein', textContent: 'Je betaalt veilig via Creem, in Nederland ook met iDEAL. Creem is de verkoper en staat op je bon.' }), el('p', { className: 'u-klein' }, el('a', { href: 'voorwaarden.html', textContent: 'Lees de voorwaarden' }))];
  }
  // Terug van Creem. Zij plakken zelf nog nummers achter het adres; die halen we weg. Soms duurt het een paar tellen voordat de betaling binnen is.
  async function terug() {
    const q = new URLSearchParams(location.search); if (!q.has('betaald')) return; for (const k of ['betaald', 'request_id', 'checkout_id', 'order_id', 'customer_id', 'subscription_id', 'product_id', 'signature']) q.delete(k); history.replaceState(history.state, '', location.pathname + (q.size ? '?' + q : '') + location.hash);
    A.go('meer'); melding = 'Even kijken of je betaling binnen is…'; open(); let d = null;
    for (let i = 0; i < 6; i++) { try { d = await kassa('kijk'); } catch { d = null; } if (d?.stand && d.stand !== 'open') break; await new Promise(ok => setTimeout(ok, 2500)); }
    if (d?.stand === 'betaald' && !d.test) await kijk();
    melding = d?.stand === 'betaald' ? d.test ? 'De testbetaling is gelukt. Er is geen geld betaald.' : 'Je betaling is gelukt. Plus staat aan!' : d?.stand === 'mislukt' ? 'Er is niet betaald. Je kunt het nog eens proberen.' : 'Je betaling is nog niet binnen. Kijk hier over een paar minuten nog eens.'; vul();
  }
  function vul() {
    if (!host?.isConnected) return; const ja = heeft();
    host.replaceChildren(el('div', { className: 'pl-kop' }, el('span', { className: 'pl-ster', 'aria-hidden': 'true' }, ic('pl-ster')), el('h3', { textContent: ja ? 'Je hebt Plus' : 'Haal meer uit Pinloo' }), el('p', { textContent: ja ? 'Bedankt! Alles hieronder staat voor je aan.' : 'Eén keer betalen, geen abonnement.' })), melding ? el('p', { className: 'pl-melding', role: 'status', textContent: melding }) : '',
      el('ul', { className: 'lijst' + (ja ? ' pijlen' : '') }, extra.map(x => ja ? A.action(x.icoon, x.titel, x.uitleg, x.open) : el('li', { className: 'item' }, el('span', { className: 'bol' }, ic(x.icoon)), el('span', { className: 't' }, el('b', { textContent: x.titel }), el('small', { textContent: x.uitleg }))))),
      ja ? winkel?.test ? el('div', { className: 'pl-koop' }, koopknop('Doe een testbetaling')) : '' : el('div', { className: 'pl-koop' }, el('p', { className: 'pl-prijs' }, el('b', { textContent: PRIJS }), ' ', el('span', { textContent: 'eenmalig' })), ...(!winkel?.koop ? [el('button', { type: 'button', className: 'knop hoofd', disabled: true, textContent: 'Binnenkort te koop' })] : S.user ? koopknop('Koop Plus') : [btn('Log in om te kopen', 'persoon', () => A.openAccount?.(), 'hoofd')]),
        S.user || winkel?.koop ? '' : btn('Heb je al Plus? Log in', 'persoon', () => A.openAccount?.()), el('p', { className: 'u-klein', textContent: 'Toiletten zoeken, één plek onthouden en een groep tot 24 uur blijven gratis.' })));
  }
  const open = () => A.openPage(NAAM, v => { host = el('div', { className: 'pl' }); v.append(host); vul(); kijk(); vraagWinkel(); window.PBTel?.plus(); });
  window.PBPlus = { heeft, kijk, open, erbij(x) { extra.push(x); }, label: () => el('span', { className: 'pl-label', textContent: 'Plus', translate: false }) };
  A.addMore(15.6, () => [el('ul', { className: 'lijst pijlen' }, A.action('pl-ster', NAAM, heeft() ? 'Staat aan' : 'Extra functies, eenmalig betalen', open))]);
  addEventListener('binloo-account', kijk);
  Promise.resolve(A.ready).catch(() => {}).then(() => S.back).then(async () => { await kijk(); terug(); });
})();
