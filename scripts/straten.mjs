// Alleen Nederland. Zoekt bij elke plek zonder adres het dichtstbijzijnde adres op, bij het Kadaster (PDOK Locatieserver). Zo heet een toilet 'Grote Markt' en niet alleen 'Toilet'.
// Wat we al weten staat in werk/straten.json. Lukt het niet, dan gaat de bouw gewoon door zonder straat.
import { readFile, writeFile } from 'node:fs/promises';
const URL_ = 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/reverse?type=adres&rows=1&distance=150&fl=straatnaam,huis_nlt,woonplaatsnaam,afstand', TEKST = /^[^<>{}]{2,60}$/;
export function lees(d) {
  const x = d?.response?.docs?.[0]; if (!Array.isArray(d?.response?.docs)) throw new Error('onbekend antwoord'); if (!x || !TEKST.test(x.straatnaam || '')) return null;
  return [x.straatnaam + (/^\d[\w -]{0,8}$/.test(x.huis_nlt || '') ? ' ' + x.huis_nlt : ''), TEKST.test(x.woonplaatsnaam || '') ? x.woonplaatsnaam : ''].filter(Boolean).join(', ');
}
export async function straten(rows, { dir = 'werk', tijd = 5 * 60000, tegelijk = 8, headers = {} } = {}) {
  const file = dir + '/straten.json'; let kent = {}; try { kent = JSON.parse(await readFile(file, 'utf8')); } catch { /* nog niets */ }
  const sleutel = r => r[0].toFixed(5) + ',' + r[1].toFixed(5), nodig = rows.filter(r => !r[4].p), eerst = nodig.filter(r => !Object.hasOwn(kent, sleutel(r))).sort((a, b) => (b[2] === 'wc') - (a[2] === 'wc')), stop = Date.now() + tijd;
  let i = 0, mis = 0, nieuw = 0;
  await Promise.all(Array.from({ length: tegelijk }, async () => {
    while (i < eerst.length && mis < 20 && Date.now() < stop) {
      const r = eerst[i++];
      try { const a = await fetch(`${URL_}&lat=${r[0]}&lon=${r[1]}`, { headers, signal: AbortSignal.timeout(10000) }); if (!a.ok) throw new Error(a.status); kent[sleutel(r)] = lees(await a.json()); mis = 0; nieuw++; } catch { mis++; await new Promise(ok => setTimeout(ok, 500)); }
    }
  }));
  const uit = {}; let n = 0; for (const r of nodig) { const k = sleutel(r); if (Object.hasOwn(kent, k)) { uit[k] = kent[k]; if (kent[k]) { r[4].p = kent[k]; r[4].q = 1; n++; } } }
  await writeFile(file, JSON.stringify(uit)); console.log(`straten: ${n} van ${nodig.length} zonder adres kregen er een, ${nieuw} nieuw opgezocht` + (mis >= 20 ? ', gestopt door fouten' : ''));
}
