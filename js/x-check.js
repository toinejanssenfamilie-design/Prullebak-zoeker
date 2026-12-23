// "Staat hij er nog?" onder in het kaartje van een bak of toilet. Vragen doen we alleen als je er echt bij staat.
(function () {
  'use strict';
  const A = window.PBApp; if (!A) return;
  const { el, btn } = A, CLOSE = 50;
  const isNear = b => A.me && A.me.acc <= CLOSE && PB.distance(A.me, b) <= CLOSE;
  const day = d => { const t = new Date(d); return isNaN(t) ? '' : t.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }); };
  let open = null, busy = false;
  // m: { pending, mine } bij een plek van een gebruiker; b.seen: { er, weg, on, mine } bij stemmen
  function fill(o) {
    const { b, box, done } = o, m = b.mens, s = b.seen, near = isNear(b), state = [m?.pending, m?.mine, s?.er, s?.weg, s?.mine, near, busy].join(); if (o.state === state) return; o.state = state;
    const act = (label, job, thanks, gone) => btn(label, null, async () => {
      if (busy) return; busy = true; box.querySelectorAll('button').forEach(x => { x.disabled = true; });
      try { await job(); A.toast(thanks); if (gone) return done(); } catch (e) { A.toast(e.message); } finally { busy = false; o.state = ''; if (box.isConnected) fill(o); }
    });
    const text = t => el('span', { className: 'check-t', textContent: t }), out = [];
    if (m?.mine) out.push(text(m.pending ? 'Door jou toegevoegd. Nog niet bevestigd door iemand anders.' : 'Door jou toegevoegd en bevestigd. Bedankt!'), m.pending && act('Haal weg', () => PBMens.remove(b), 'Weggehaald.', true));
    else if (m?.pending) out.push(text(near ? 'Nieuw. Klopt deze plek?' : 'Nieuw: nog niet bevestigd door iemand anders.'), near && act('Ja', () => PBMens.confirm(b, A.me), 'Bedankt! Nu is hij voor iedereen bevestigd.'), near && act('Nee', () => PBMens.vote(b, true, A.me), 'Bedankt voor het doorgeven.', true));
    else if (s?.mine) out.push(text(s.mine === 'er' ? 'Jij zei: hij staat er nog. Bedankt!' : 'Jij zei: hij is weg.'), near && act(s.mine === 'er' ? 'Toch weg' : 'Toch niet', () => PBMens.vote(b, s.mine === 'er', A.me), 'Aangepast.'));
    else if (near && PBMens.can(b)) out.push(text('Staat hij er nog?'), act('Ja', () => PBMens.vote(b, false, A.me), 'Bedankt! Zo blijft de kaart kloppen.'), act('Weg', () => PBMens.vote(b, true, A.me), 'Bedankt voor het doorgeven.', true));
    else if (s?.weg > s?.er) out.push(text('Iemand zei dat hij weg is.'));
    else if (s?.er) out.push(text(`Gezien op ${day(s.on)}.`));
    box.hidden = !out.length; box.replaceChildren(...out.filter(Boolean));
  }
  function block(b, done) { const box = el('div', { className: 'check' }); open = { b, box, done, state: '' }; fill(open); return box; }
  A.addCard(4, b => b.source === 'eigen' ? null : block(b, () => A.home()));
  const again = () => { if (open?.box.isConnected || open && !open.box.parentNode) fill(open); };
  A.on('place', again); PBLijst.on(() => setTimeout(again));
  window.PBCheck = { block };
  if (A.chosen) A.choose(A.chosen, true, true);
})();
