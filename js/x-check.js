// "Staat hij er nog?" onder in het kaartje van een bak of toilet, en "Vol" of "Kapot" in het scherm Melden. Vragen doen we alleen als je er echt bij staat.
(function () {
  'use strict';
  const A = window.PBApp; if (!A) return;
  const { el, btn } = A, CLOSE = 50;
  const isNear = b => A.me && Date.now() - A.me.at < 120000 && A.me.acc <= CLOSE && PB.distance(A.me, b) <= CLOSE;
  const day = d => { const t = new Date(d); return isNaN(t) ? '' : t.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }); };
  const when = d => { const t = new Date(); if (d === t.toLocaleDateString('sv')) return 'vandaag'; t.setDate(t.getDate() - 1); return d === t.toLocaleDateString('sv') ? 'gisteren' : 'op ' + day(d); };
  const knop = (label, doe) => btn(label, null, doe);
  // Je plek kan oud zijn als je de app net weer opent. Dan vragen we hem opnieuw; daarna komen de knoppen vanzelf.
  const vers = () => { if (A.me && Date.now() - A.me.at > 60000) A.locate().catch(() => {}); };
  let open = null, busy = false, scherm = null;
  // m: { pending, mine } bij een plek van een gebruiker; b.seen: { er, weg, on, mine } bij stemmen
  function fill(o) {
    const { box, done } = o, b = o.b = o.b.mens && [...PBLijst.bins, ...PBLijst.places].find(x => x.id === o.b.id) || o.b, m = b.mens, s = b.seen, near = isNear(b), state = [m?.pending, m?.mine, s?.er, s?.weg, s?.mine, b.meld && [b.meld.vol, b.meld.kapot, b.meld.on], near, busy].join(); if (o.state === state) return; o.state = state;
    const act = (label, job, thanks, gone) => knop(label, async () => {
      if (busy) return; busy = true; box.querySelectorAll('button').forEach(x => { x.disabled = true; });
      try { await job(); A.toast(thanks); if (gone) return done(); } catch (e) { A.toast(e.message); } finally { busy = false; o.state = ''; if (box.isConnected) fill(o); }
    });
    const text = t => el('span', { className: 'check-t', textContent: t }), out = [];
    if (m?.mine) out.push(text(m.pending ? 'Door jou toegevoegd. Nog niet bevestigd door iemand anders.' : 'Door jou toegevoegd en bevestigd. Bedankt!'), m.pending && act('Verwijder', () => PBMens.remove(b), 'Weggehaald.', true));
    else if (m?.pending) out.push(text(near ? 'Nieuw. Klopt deze plek?' : 'Nieuw: nog niet bevestigd door iemand anders.'), near && act('Ja', () => PBMens.confirm(b, A.me), 'Bedankt! Nu is hij voor iedereen bevestigd.'), near && act('Nee', () => PBMens.vote(b, true, A.me), 'Bedankt voor het doorgeven.', true));
    else if (s?.mine) out.push(text(s.mine === 'er' ? 'Jij zei: hij staat er nog. Bedankt!' : 'Jij zei: hij is weg.'), near && act(s.mine === 'er' ? 'Toch weg' : 'Toch niet', () => PBMens.vote(b, s.mine === 'er', A.me), 'Aangepast.'));
    else if (near && PBMens.can(b)) out.push(text('Staat hij er nog?'), act('Ja', () => PBMens.vote(b, false, A.me), 'Bedankt! Zo blijft de kaart kloppen.'), act('Weg', () => PBMens.vote(b, true, A.me), 'Bedankt voor het doorgeven.', true));
    else if (s?.weg > s?.er) out.push(text('Iemand zei dat hij weg is.'));
    else if (s?.er) out.push(text(`Gezien op ${day(s.on)}.`));
    // Vol of kapot: iedereen ziet de melding, melden kan alleen als je erbij staat.
    const r = b.meld, wc = b.types.includes('wc'), kapot = wc ? 'Kapot of dicht' : 'Kapot', row = [];
    if (r) row.push(text(`${r.vol >= r.kapot && r.vol ? 'Vol' : kapot}, gemeld ${when(r.on)}.`), near && act('Weer goed', () => PBMens.report(b, 'goed', A.me), 'Bedankt voor het doorgeven.'));
    const line = (l, c) => l.length && el('div', { className: 'check' + c }, l.filter(Boolean));
    box.hidden = !out.length && !row.length; box.replaceChildren(...[line(row, r ? ' let-op' : ''), line(out, '')].filter(Boolean));
  }
  // Bovenin het scherm Melden: met één tik aan andere gebruikers laten weten dat er iets is.
  function vulMeld(o) {
    const { b, box, done } = o, near = isNear(b), wc = b.types.includes('wc'); if (o.near === near) return; o.near = near;
    const act = (label, kind, thanks) => knop(label, async () => {
      if (busy) return; busy = true; box.querySelectorAll('button').forEach(x => { x.disabled = true; });
      try { await PBMens.report(b, kind, A.me); A.toast(thanks); busy = false; if (box.isConnected) done(); }
      catch (e) { A.toast(e.message); box.querySelectorAll('button').forEach(x => { x.disabled = false; }); } finally { busy = false; }
    });
    box.replaceChildren(...(near ? [el('p', { textContent: 'Laat het anderen weten' }), el('div', { className: 'kk-keus' }, !wc && !b.types.includes('water') && act('Vol', 'vol', 'Bedankt! Anderen zien nu dat hij vol is.'), act(wc ? 'Kapot of dicht' : 'Kapot', 'kapot', wc ? 'Bedankt! Anderen zien het nu.' : 'Bedankt! Anderen zien nu dat hij kapot is.'))]
      : [el('p', { textContent: wc ? 'Sta je bij het toilet? Dan kun je hier ook doorgeven dat het kapot of dicht is.' : 'Sta je erbij? Dan kun je hier ook doorgeven dat hij vol of kapot is.' })]));
  }
  function meld(b, done) {
    if (!PBMens.can(b)) return null;
    scherm = { b, box: el('div', { className: 'kk-meld' }), done }; vulMeld(scherm); vers(); return scherm.box;
  }
  function block(b, done) { vers(); const box = el('div', { className: 'checks' }); open = { b, box, done, state: '' }; fill(open); return box; }
  A.addCard(4, b => b.source === 'eigen' ? null : block(b, () => A.home()));
  const again = () => { if (open?.box.isConnected || open && !open.box.parentNode) fill(open); if (scherm?.box.isConnected) vulMeld(scherm); };
  A.on('place', again); PBLijst.on(() => setTimeout(again));
  window.PBCheck = { block, meld };
  if (A.chosen) A.choose(A.chosen, true, true);
})();
