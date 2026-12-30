// Gewone pagina's per Nederlandse plaats (toiletten/<plaats>/), zodat mensen Pinloo via Google vinden. Draait na bouw.mjs: node scripts/steden.mjs _site
// Alleen toiletten die er zeker zijn, voor iedereen, met een bekende plaats in het adres. Geen scripts op de pagina's.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import '../js/basis.js';

const SITE = 'https://pinloo.nl/', MIN = 3;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const plaats = i => { const d = String(i.p || '').split(','); return d.length > 1 ? d.at(-1).trim().replace(/^\d{4}\s?[A-Z]{2}\s+/, '') : ''; };
const prijs = i => i.f === 'no' ? 'Gratis' : i.f === 'yes' ? 'Betaald' + (i.c ? ` (${i.c})` : '') : '';
const tijden = h => !h ? '' : h === '24/7' ? 'Altijd open' : 'Open: ' + String(h).replace(/\bTu\b/g, 'di').replace(/\bWe\b/g, 'wo').replace(/\bTh\b/g, 'do').replace(/\bSu\b/g, 'zo').replace(/\bMo\b/g, 'ma').replace(/\bFr\b/g, 'vr').replace(/\bSa\b/g, 'za').replace(/\boff\b/g, 'dicht').replace(/\bPH\b/g, 'feestdagen');

export function groepeer(rows) {
  const uit = new Map(), gezien = new Set();
  for (const b of PB.clean(rows, Infinity)) {
    const r = PB.open(b), naam = plaats(r.i);
    if (!r.types.includes('wc') || r.restricted || r.i.z || !PB.inNL(r) || gezien.has(r.id) || !slug(naam)) continue;
    gezien.add(r.id);
    const s = slug(naam); if (!uit.has(s)) uit.set(s, { naam, slug: s, wc: [] }); uit.get(s).wc.push(r);
  }
  return [...uit.values()].filter(p => p.wc.length >= MIN).sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
}

const blad = (titel, uitleg, pad, inhoud) => `<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titel)}</title><meta name="description" content="${esc(uitleg)}"><link rel="canonical" href="${SITE}${pad}"><link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:0 auto;padding:16px}a{color:light-dark(#372bb0,#b9b2ff)}ul{padding:0;list-style:none}li{padding:12px 0;border-bottom:1px solid #8884}.knop{display:inline-block;background:#4033c7;color:#fff;padding:12px 16px;border-radius:12px;text-decoration:none}small{opacity:.75}ul.plaatsen li{display:inline-block;margin-right:16px;border:0;padding:4px 0}</style>
</head><body><p><a href="/">Pinloo</a> · <a href="/toiletten/">Alle plaatsen</a></p>${inhoud}
<p><small>Gegevens: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-bijdragers</a> (ODbL), open data van gemeenten en het RIVM, BGT (Kadaster). Controleer ter plekke: tijden en prijzen kunnen veranderen.</small></p></body></html>
`;

function stadsblad(p) {
  const gratis = p.wc.filter(r => r.i.f === 'no').length;
  const rijen = [...p.wc].sort((a, b) => String(a.i.p).localeCompare(String(b.i.p), 'nl', { numeric: true })).map(r => {
    const i = r.i, straat = i.p.split(',').slice(0, -1).join(',').trim(), kop = i.n || (i.q ? 'Bij ' + straat : straat);
    const meer = [i.n ? (i.q ? 'bij ' : '') + straat : '', prijs(i), tijden(i.h), i.w === 'yes' ? 'Rolstoeltoegankelijk' : '', i.u ? 'Alleen urinoir' : '', i.s ? 'Niet het hele jaar' : ''].filter(Boolean);
    return `<li><strong>${esc(kop)}</strong><br>${meer.map(esc).join(' · ')}${meer.length ? '<br>' : ''}<a href="/#plek=${esc(r.id)}@${r.lat.toFixed(4)},${r.lon.toFixed(4)}">Toon op de kaart</a></li>`;
  }).join('\n');
  return blad(`Openbaar toilet in ${p.naam}: ${p.wc.length} wc's | Pinloo`, `${p.wc.length} openbare toiletten in ${p.naam}${gratis ? `, waarvan ${gratis} gratis` : ''}. Met adres, openingstijden en prijs waar bekend.`, `toiletten/${p.slug}/`,
    `<h1>Openbaar toilet in ${esc(p.naam)}</h1><p>${p.wc.length} toiletten${gratis ? `, waarvan ${gratis} gratis` : ''}.</p><p><a class="knop" href="/">Vind het dichtstbijzijnde toilet</a></p><ul>\n${rijen}\n</ul>`);
}

export async function maak(rows, uit) {
  const lijst = groepeer(rows); if (!lijst.length) return 0;
  await mkdir(uit + '/toiletten', { recursive: true });
  for (const p of lijst) { await mkdir(`${uit}/toiletten/${p.slug}`, { recursive: true }); await writeFile(`${uit}/toiletten/${p.slug}/index.html`, stadsblad(p)); }
  await writeFile(uit + '/toiletten/index.html', blad('Openbare toiletten per plaats in Nederland | Pinloo', `Vind een openbaar toilet in ${lijst.length} plaatsen in Nederland.`, 'toiletten/',
    `<h1>Openbare toiletten per plaats</h1><ul class="plaatsen">\n${lijst.map(p => `<li><a href="/toiletten/${p.slug}/">${esc(p.naam)}</a> <small>${p.wc.length}</small></li>`).join('\n')}\n</ul>`));
  const paden = ['', 'toiletten/', ...lijst.map(p => `toiletten/${p.slug}/`)];
  await writeFile(uit + '/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paden.map(x => `<url><loc>${SITE}${x}</loc></url>`).join('\n')}\n</urlset>\n`);
  await writeFile(uit + '/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`);
  return lijst.length;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const uit = process.argv[2] || '_site', dir = uit + '/data/v';
  const rows = []; for (const f of await readdir(dir).catch(() => [])) if (f.endsWith('.json')) { const d = JSON.parse(await readFile(`${dir}/${f}`, 'utf8')); rows.push(...(Array.isArray(d) ? d : d.p || [])); }
  console.log(`steden: ${await maak(rows, uit)} plaatspagina's uit ${rows.length} rijen`);
}
