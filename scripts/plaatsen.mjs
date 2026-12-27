// Plaatsnamen buiten Nederland (OpenStreetMap) om op te zoeken. Eén bestand per eerste twee letters: data/p/lo.json.
// Rij: [naam, lat, lon, land, rang (0 stad, 1 plaats, 2 dorp of wijk), stad in de buurt].
import '../js/basis.js';
import '../js/zoek.js';
const RANG = { city: 0, town: 1, village: 2, suburb: 2 }, goed = s => typeof s === 'string' && s.trim() && s.length <= 60 && !/[<>{}]/.test(s) ? s.trim() : null;
// GeoJSON-regel -> [naam, lat, lon, rang, inwoners, andere namen]
export function uitRegel(regel) {
  const f = JSON.parse(regel.replace(/^\x1e/, '')), t = f.properties || {}, c = f.geometry?.type === 'Point' && f.geometry.coordinates, naam = goed(t.name); if (!c || !naam || !Object.hasOwn(RANG, t.place) || !PB.inGebied({ lat: c[1], lon: c[0] })) return null;   // van Portugal alleen Madeira
  const rang = RANG[t.place], anders = rang > 1 ? [] : [...new Set(['nl', 'en', 'de', 'fr'].map(l => goed(t['name:' + l])).filter(n => n && PBZoek.kaal(n) !== PBZoek.kaal(naam)))];
  return [naam, +c[1].toFixed(4), +c[0].toFixed(4), rang, parseInt(t.population, 10) || 0, anders];
}
export function plaatsen(landen) {
  const uit = {}; for (const a of 'abcdefghijklmnopqrstuvwxyz') for (const b of 'abcdefghijklmnopqrstuvwxyz') uit[a + b] = [];   // altijd elk bestand, dan geeft zoeken nooit een fout
  for (const { z, plaats = [] } of landen) {
    const steden = plaats.filter(p => p[3] === 0);
    for (const p of [...plaats].sort((a, b) => a[3] - b[3] || b[4] - a[4])) {
      const hier = { lat: p[1], lon: p[2] }, stad = p[3] ? dichtbij(steden, hier) : null;
      for (const n of [p[0], ...p[5]]) { const f = PBZoek.bestand(n); if (f) uit[f].push([n, p[1], p[2], z, p[3], ...(stad && stad !== n ? [stad] : [])]); }
    }
  }
  for (const l of Object.values(uit)) l.sort((a, b) => a[4] - b[4]);
  return uit;
}
// De dichtstbijzijnde stad binnen 40 km, zodat je twee dorpen met dezelfde naam uit elkaar houdt.
function dichtbij(steden, p) { let best = null, d = 40000; for (const s of steden) { if (Math.abs(s[1] - p.lat) > .4) continue; const x = PB.distance(p, { lat: s[1], lon: s[2] }); if (x < d) { d = x; best = s[0]; } } return best; }
