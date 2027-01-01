// Gewone pagina's per plaats, zodat mensen Pinloo via Google vinden. Draait na bouw.mjs: node scripts/steden.mjs _site [werk]
// Nederland: toiletten/<plaats>/, de plaats komt uit het adres. Daarbuiten (GEBIED): steden en stadjes uit werk/osm-<land>.json, met de toiletten er vlakbij.
// Alleen toiletten die er zeker zijn en voor iedereen. Geen scripts op de pagina's.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import '../js/basis.js';
import { GIDS } from './gidsen.mjs';

const SITE = 'https://pinloo.nl/', MIN = 3, MIN_OVER = 8, FEITEN = 4, TOP = 100, STRAAL = [6000, 3000];   // STRAAL: stad, stadje (meters)
const NL = { code: 'nl', map: 'toiletten', dagen: ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo', 'feestdagen', 'dicht'], alle: 'Alle plaatsen', lijst: 'Openbare toiletten per plaats', gratis: 'Gratis', betaald: 'Betaald', altijd: 'Altijd open', open: 'Open: ', rolstoel: 'Rolstoeltoegankelijk', urinoir: 'Alleen urinoir', seizoen: 'Niet het hele jaar', wc: 'Openbaar toilet', kaart: 'Toon op de kaart', knop: 'Vind het dichtstbijzijnde toilet',
  titel: (n, a) => `Openbaar toilet in ${n}: ${a} wc's | Pinloo`, kop: n => `Openbaar toilet in ${n}`, tel: (n, a, g) => `${a} openbare toiletten in en rond ${n}${g ? `, waarvan ${g} zeker gratis` : ''}.`, top: 'Dit zijn de 100 het dichtst bij het centrum.', extra: 'Met adres, openingstijden en prijs waar bekend.',
  voet: 'Gegevens: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-bijdragers</a> (ODbL), open data van gemeenten en het RIVM, BGT (Kadaster). Controleer ter plekke: tijden en prijzen kunnen veranderen.' };
const EN = { code: 'en', map: 'en/public-toilets', dagen: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'holidays', 'closed'], alle: 'All places', lijst: 'Public toilets by place', gratis: 'Free', betaald: 'Paid', altijd: 'Always open', open: 'Open: ', rolstoel: 'Wheelchair accessible', urinoir: 'Urinal only', seizoen: 'Not open all year', wc: 'Public toilet', kaart: 'Show on the map', knop: 'Find the nearest toilet',
  titel: (n, a) => `Public toilets in ${n}: ${a} places | Pinloo`, kop: n => `Public toilets in ${n}`, tel: (n, a, g) => `${a} public toilets in and around ${n}${g ? `, ${g} of them known to be free` : ''}.`, top: 'These are the 100 closest to the centre.', extra: 'With opening times and prices where known.',
  voet: 'Data: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL) and <a href="https://www.toiletmap.org.uk/dataset">Toilet Map</a> (CC BY 4.0). Check on site: times and prices can change.' };
const DE = { code: 'de', map: 'de/toiletten', dagen: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So', 'Feiertage', 'geschlossen'], alle: 'Alle Orte', lijst: 'Öffentliche Toiletten nach Ort', gratis: 'Kostenlos', betaald: 'Kostenpflichtig', altijd: 'Immer geöffnet', open: 'Geöffnet: ', rolstoel: 'Rollstuhlgerecht', urinoir: 'Nur Urinal', seizoen: 'Nicht ganzjährig', wc: 'Öffentliche Toilette', kaart: 'Auf der Karte zeigen', knop: 'Nächste Toilette finden',
  titel: (n, a) => `Öffentliche Toiletten in ${n}: ${a} WCs | Pinloo`, kop: n => `Öffentliche Toiletten in ${n}`, tel: (n, a, g) => `${a} öffentliche Toiletten in und um ${n}${g ? `, davon ${g} sicher kostenlos` : ''}.`, top: 'Das sind die 100, die dem Zentrum am nächsten liegen.', extra: 'Mit Öffnungszeiten und Preisen, soweit bekannt.',
  voet: 'Daten: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-Mitwirkende</a> (ODbL) und offene Daten von Städten. Bitte vor Ort prüfen: Zeiten und Preise können sich ändern.' };
const GEBIED = [['gb', EN], ['pt', { ...EN, map: 'en/madeira' }], ['de', DE], ['be', { ...NL, map: 'be/toiletten', voet: NL.voet.replace('gemeenten en het RIVM, BGT (Kadaster)', 'steden') }]];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const plaats = i => { const d = String(i.p || '').split(','); return d.length > 1 ? d.at(-1).trim().replace(/^\d{4}\s?[A-Z]{2}\s+/, '') : ''; };
const prijs = (i, T) => i.f === 'no' ? T.gratis : i.f === 'yes' ? T.betaald + (i.c ? ` (${i.c})` : '') : '';
const DAG = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su', 'PH', 'off'];
const tijden = (h, T) => !h ? '' : h === '24/7' ? T.altijd : T.open + String(h).replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|off)\b/g, d => T.dagen[DAG.indexOf(d)]);

// Een toilet in een gebouw (café, winkel) heet hier niet openbaar, tenzij de stad het zelf op zijn lijst zet.
const openbaar = r => r.types.includes('wc') && !r.restricted && (!r.i.v || r.source === 'gemeente');
export function groepeer(rows) {
  const uit = new Map(), gezien = new Set();
  for (const b of PB.clean(rows, Infinity)) {
    const r = PB.open(b), naam = plaats(r.i);
    if (!openbaar(r) || r.i.z || !PB.inNL(r) || gezien.has(r.id) || !slug(naam)) continue;
    gezien.add(r.id);
    const s = slug(naam); if (!uit.has(s)) uit.set(s, { naam, slug: s, wc: [] }); uit.get(s).wc.push(r);
  }
  return [...uit.values()].filter(p => p.wc.length >= MIN).sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
}

// Buiten Nederland: elk toilet hoort bij de dichtstbijzijnde stad of het dichtstbijzijnde stadje, als dat dichtbij genoeg is.
export function rondom(rows, plaatsen, land) {
  const vak = new Map(), k = (y, x) => Math.floor(y * 10) + '_' + Math.floor(x * 5), uit = new Map(), gezien = new Set();
  for (const [naam, lat, lon, rang, inwoners] of plaatsen) if (rang <= 1 && slug(naam)) { const s = k(lat, lon); if (!vak.has(s)) vak.set(s, []); vak.get(s).push({ naam, slug: slug(naam), lat, lon, rang, inwoners: inwoners || 0, wc: [] }); }
  for (const rij of rows) {
    if (rij[4]?.z !== land || !PB.clean([rij]).length) continue; const r = PB.open(rij); if (!openbaar(r) || gezien.has(r.id)) continue; gezien.add(r.id);
    let best = null, score = 1; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) for (const p of vak.get(k(r.lat + y / 10, r.lon + x / 5)) || []) { const m = PB.distance(r, p), d = m / STRAAL[p.rang]; if (d < score) { score = d; best = p; r.m = m; } }
    if (best) best.wc.push(r);
  }
  // Twee plaatsen met dezelfde naam: de grootste krijgt de pagina.
  for (const p of [...vak.values()].flat().sort((a, b) => b.inwoners - a.inwoners || b.wc.length - a.wc.length)) if (!uit.has(p.slug) && p.wc.length >= MIN_OVER && p.wc.filter(r => r.i.h || r.i.f || r.i.n || r.i.p).length >= FEITEN) uit.set(p.slug, p);
  return [...uit.values()].sort((a, b) => a.naam.localeCompare(b.naam));
}

// Verwijst van elke pagina naar de uitleg in dezelfde taal (Duits krijgt Engels).
const meer = (code, pad) => { const l = GIDS.filter(g => g.code === (code === 'nl' ? 'nl' : 'en') && g.pad !== pad); return `\n<h2>${code === 'nl' ? 'Ook handig als je uit bent' : code === 'de' ? 'Auch praktisch' : 'Also useful when you are out'}</h2><ul>${l.map(g => `<li><a href="/${g.pad}">${esc(g.kort)}</a></li>`).join('')}</ul>`; };
const gids = g => blad(g.code === 'nl' ? NL : EN, g.titel, g.uitleg, g.pad, `<h1>${esc(g.kop)}</h1>${g.stuk.map(([k, x], i) => (k ? `<h2>${esc(k)}</h2>` : '') + (Array.isArray(x) ? (i === 1 ? '<ol>' : '<ul class="tips">') + x.map(y => `<li>${esc(y)}</li>`).join('') + (i === 1 ? '</ol>' : '</ul>') : `<p>${esc(x)}</p>`) + (i === 1 ? `<p><a class="knop" href="/?van=${g.van}">${esc(g.knop)}</a></p>` : '')).join('\n')}`);

const blad = (T, titel, uitleg, pad, inhoud) => `<!doctype html>
<html lang="${T.code}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titel)}</title><meta name="description" content="${esc(uitleg)}"><link rel="canonical" href="${SITE}${pad}"><link rel="icon" href="/icons/icon-192.png" type="image/png" sizes="192x192"><link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
<meta property="og:type" content="website"><meta property="og:site_name" content="Pinloo"><meta property="og:title" content="${esc(titel)}"><meta property="og:description" content="${esc(uitleg)}"><meta property="og:url" content="${SITE}${pad}"><meta property="og:image" content="${SITE}icons/deel.png?v=3"><meta name="twitter:card" content="summary_large_image">
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:0 auto;padding:16px}a{color:light-dark(#372bb0,#b9b2ff)}ul{padding:0;list-style:none}li{padding:12px 0;border-bottom:1px solid #8884}.knop{display:inline-block;background:#4033c7;color:#fff;padding:12px 16px;border-radius:12px;text-decoration:none}small{opacity:.75}ul.plaatsen li{display:inline-block;margin-right:16px;border:0;padding:4px 0}ol li,ul.tips li{border:0;padding:4px 0}ul.tips{list-style:disc;padding-left:1.4em}h1{line-height:1.2}</style>
</head><body><p><a href="/">Pinloo</a> · <a href="/${T.map}/">${T.alle}</a></p>${inhoud}${meer(T.code, pad)}
<p><small>${T.voet}</small></p></body></html>
`;

function stadsblad(p, T) {
  const gratis = p.wc.filter(r => r.i.f === 'no').length, over = p.lat !== undefined;
  const wie = over ? [...p.wc].sort((a, b) => a.m - b.m).slice(0, TOP) : [...p.wc].sort((a, b) => String(a.i.p).localeCompare(String(b.i.p), 'nl', { numeric: true }));
  const rijen = wie.map(r => {
    const i = r.i, straat = over ? i.p || '' : i.p.split(',').slice(0, -1).join(',').trim(), bij = i.q && straat ? 'Bij ' + straat : straat, kop = i.n || bij || T.wc;
    const meer = [i.n && straat ? (i.q ? 'bij ' : '') + straat : '', prijs(i, T), tijden(i.h, T), i.w === 'yes' ? T.rolstoel : '', i.u ? T.urinoir : '', i.s ? T.seizoen : ''].filter(Boolean);
    return `<li><strong>${esc(kop)}</strong><br>${meer.map(esc).join(' · ')}${meer.length ? '<br>' : ''}<a href="/#plek=${esc(r.id)}@${r.lat.toFixed(4)},${r.lon.toFixed(4)}">${T.kaart}</a></li>`;
  }).join('\n');
  const tel = over ? T.tel(p.naam, p.wc.length, gratis) : `${p.wc.length} toiletten${gratis ? `, waarvan ${gratis} gratis` : ''}.`;
  return blad(T, T.titel(p.naam, p.wc.length), `${over ? tel : `${p.wc.length} openbare toiletten in ${p.naam}${gratis ? `, waarvan ${gratis} gratis` : ''}.`} ${T.extra}`, `${T.map}/${p.slug}/`,
    `<h1>${esc(T.kop(p.naam))}</h1><p>${esc(tel)}${p.wc.length > wie.length ? ' ' + T.top : ''}</p><p><a class="knop" href="/">${T.knop}</a></p><ul>\n${rijen}\n</ul>`);
}

async function schrijf(uit, lijst, T) {
  if (!lijst.length) return [];
  for (const p of lijst) { await mkdir(`${uit}/${T.map}/${p.slug}`, { recursive: true }); await writeFile(`${uit}/${T.map}/${p.slug}/index.html`, stadsblad(p, T)); }
  await writeFile(`${uit}/${T.map}/index.html`, blad(T, T.lijst + ' | Pinloo', `${T.lijst} (${lijst.length}).`, T.map + '/', `<h1>${T.lijst}</h1><ul class="plaatsen">\n${lijst.map(p => `<li><a href="/${T.map}/${p.slug}/">${esc(p.naam)}</a> <small>${p.wc.length}</small></li>`).join('\n')}\n</ul>`));
  return [T.map + '/', ...lijst.map(p => `${T.map}/${p.slug}/`)];
}

export async function maak(rows, uit, werk = 'werk') {
  const paden = [''], tel = {}, nl = groepeer(rows); paden.push(...await schrijf(uit, nl, NL)); tel.nl = nl.length;
  for (const [land, T] of GEBIED) {
    let plaats = []; try { plaats = JSON.parse(await readFile(`${werk}/osm-${land}.json`, 'utf8')).plaats || []; } catch { console.log('::warning::geen plaatsen voor ' + land); }
    const l = rondom(rows, plaats, land); paden.push(...await schrijf(uit, l, T)); tel[land] = l.length;
  }
  for (const g of GIDS) { await mkdir(uit + '/' + g.pad, { recursive: true }); await writeFile(`${uit}/${g.pad}index.html`, gids(g)); paden.push(g.pad); }
  await writeFile(uit + '/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paden.map(x => `<url><loc>${SITE}${x}</loc></url>`).join('\n')}\n</urlset>\n`);
  await writeFile(uit + '/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`);
  return tel;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const uit = process.argv[2] || '_site', dir = uit + '/data/v';
  const rows = []; for (const f of await readdir(dir).catch(() => [])) if (f.endsWith('.json')) { const d = JSON.parse(await readFile(`${dir}/${f}`, 'utf8')); rows.push(...(Array.isArray(d) ? d : d.p || [])); }
  console.log(`steden: ${JSON.stringify(await maak(rows, uit, process.argv[3]))} plaatspagina's uit ${rows.length} rijen`);
}
