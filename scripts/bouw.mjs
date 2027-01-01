// Maakt de map _site: kopieert de website, controleert of alles er is en vult de lijst in sw.js.
// Gebruik: node scripts/bouw.mjs [map]     Noodrem: NOODREM=true node scripts/bouw.mjs
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const VAN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), UIT = path.resolve(process.argv[2] || path.join(VAN, '_site'));
const MAPPEN = ['js', 'css', 'icons', 'vendor', 'data', 'fonts', 'img'], fouten = [];
if (UIT === VAN || VAN.startsWith(UIT + path.sep)) { console.error('Kies een andere map.'); process.exit(1); }
if (existsSync(UIT) && (await readdir(UIT)).length && !existsSync(path.join(UIT, 'sw.js'))) { console.error('Map is niet leeg en niet van ons: ' + UIT); process.exit(1); }
await rm(UIT, { recursive: true, force: true }); await mkdir(UIT, { recursive: true });
for (const f of await readdir(VAN)) if (/\.(html|css|webmanifest|ico)$|^[0-9a-f]{32}\.txt$/.test(f) || f === 'sw.js' || MAPPEN.includes(f)) await cp(path.join(VAN, f), path.join(UIT, f), { recursive: true });

const alle = (await readdir(UIT, { recursive: true, withFileTypes: true })).filter(d => d.isFile()).map(d => path.relative(UIT, path.join(d.parentPath, d.name)).split(path.sep).join('/')).sort();
const er = new Set(alle), lees = f => readFile(path.join(UIT, f), 'utf8');

// ---------- controle: bestaat alles waar we naar verwijzen? ----------
const MAG_MISSEN = /^images\/(layers|layers-2x|marker-icon)\.png$/;   // plaatjes van Leaflet die wij niet gebruiken
function eis(ref, bron) {
  if (bron === 'vendor/leaflet.css' && MAG_MISSEN.test(ref)) return;
  if (!ref || /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref)) return;
  const pad = path.posix.normalize(path.posix.join(path.posix.dirname(bron), ref.split(/[?#]/)[0] || '.')).replace(/^\.\/?$/, '');
  if (pad && pad !== '..' && !er.has(pad) && !er.has(pad.replace(/\/$/, '') + '/index.html')) fouten.push(`${bron} wijst naar ${ref}, maar dat bestand is er niet`);
}
for (const f of ['index.html', 'privacy.html', 'sw.js', 'manifest.webmanifest', 'js/app.js']) if (!er.has(f)) fouten.push(f + ' ontbreekt');
for (const f of alle) {
  if (f.endsWith('.html')) for (const m of (await lees(f)).matchAll(/<[a-z][^>]*?\s(?:src|href)\s*=\s*["']([^"']*)["']/gi)) eis(m[1], f);
  if (f.endsWith('.css')) for (const m of (await lees(f)).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) eis(m[1], f);
  if (f.endsWith('.webmanifest')) try {
    const m = JSON.parse(await lees(f));
    for (const x of [m.start_url, ...(m.icons || []).map(i => i.src), ...(m.shortcuts || []).flatMap(s => [s.url, ...(s.icons || []).map(i => i.src)])]) eis(x, f);
  } catch (e) { fouten.push(f + ': ' + e.message); }
  if (f.startsWith('js/') && f.endsWith('.js')) {
    const c = spawnSync(process.execPath, ['--check', path.join(UIT, f)], { encoding: 'utf8' });
    if (c.status) fouten.push(`${f} heeft een schrijffout: ${c.stderr.split('\n').find(r => /Error/.test(r)) || ''}`);
    // Paden in de code, ook met een ingevuld stuk zoals `icons/${t}.svg`. data/ mag ontbreken.
    for (const m of (await lees(f)).matchAll(/(["'`])((?:js|css|icons|vendor|fonts|img)\/(?:\$\{[^}]*\}|[\w./-])+\.\w+|[\w-]+\.(?:html|webmanifest))(?:[?#][^"'`]*)?\1/g)) {
      const re = new RegExp('^' + m[2].split(/\$\{[^}]*\}/).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+') + '$');
      if (!alle.some(a => re.test(a))) fouten.push(`${f} gebruikt ${m[2]}, maar dat bestand is er niet`);
    }
  }
}
if (er.has('index.html')) { const h = await lees('index.html'); for (const f of alle) if (/^(js|css)\/x-[^/]+\.(js|css)$/.test(f) && !h.includes(`"${f}"`) && !(await Promise.all(alle.filter(a => a !== 'index.html' && a !== f && /\.(html|js)$/.test(a)).map(lees))).some(t => t.includes(f))) console.log(`::warning::${f} wordt nergens geladen`); }
// Elke soort plek heeft twee plaatjes nodig.
if (er.has('js/basis.js')) try { await import('file://' + path.join(UIT, 'js/basis.js')); for (const t of globalThis.PB.TYPE_IDS) for (const f of [`icons/${t}.svg`, `icons/tile-${t}.svg`]) if (!er.has(f)) fouten.push(f + ' ontbreekt'); } catch (e) { fouten.push('js/basis.js: ' + e.message); }
if (er.has('data/gebied.json')) try {
  const d = JSON.parse(await lees('data/gebied.json')), blok = {}; let n = 0; const mist = [];
  for (const [h, x] of Object.entries(d.hok)) { const [y, w] = h.split('_').map(v => v * 5); for (let i = 0; i < 25; i++) if ((x[3] | x[4]) >> i & 1) { const k = `${y + (i / 5 | 0)}_${w + i % 5}`; n++; blok[k.split('_').map(v => Math.floor(v / 10)).join('_')] = 1; if (!er.has(`data/v/${k}.json`)) mist.push(k); } }
  for (const b of Object.keys(blok)) if (!er.has(`data/t/${b}.json`)) mist.push(b); if (!n || mist.length) throw new Error(n ? 'vakjes missen: ' + mist.slice(0, 5) : 'leeg');
} catch (e) { fouten.push('data/gebied.json: ' + e.message); }

// ---------- lijst voor sw.js ----------
// data/ staat er niet in: die lijst wisselt elke week en wordt los ververst, zonder "Nieuwe versie klaar".
const lijst = {}; let totaal = 0;
for (const f of alle) {
  if (f === 'sw.js' || f.startsWith('data/') || !/\.(html|css|js|webmanifest|svg|png|jpe?g|webp|woff2|json)$/.test(f)) continue;
  const b = await readFile(path.join(UIT, f)); totaal += b.length; lijst[f] = createHash('sha256').update(b).digest('hex');
}
if (totaal > 5e6) fouten.push(`De app is ${(totaal / 1e6).toFixed(1)} MB. Dat is te veel om op elk toestel te bewaren (max 5 MB).`);
let sw = er.has('sw.js') ? await lees('sw.js') : '';
const versie = createHash('sha256').update(sw + JSON.stringify(lijst)).digest('hex').slice(0, 10);
for (const [oud, nieuw] of [['const LIJST = {};', `const LIJST = ${JSON.stringify(lijst, null, 1)};`], ["const VERSIE = '';", `const VERSIE = '${versie}';`]]) {
  if (sw.split(oud).length !== 2) fouten.push(`sw.js: regel "${oud}" niet precies één keer gevonden`);
  sw = sw.replace(oud, () => nieuw);
}
if (fouten.length) { for (const f of fouten) console.log('::error::' + f); await rm(UIT, { recursive: true, force: true }); process.exit(1); }
if (process.env.NOODREM === 'true') { sw = await readFile(path.join(VAN, 'scripts/noodrem-sw.js'), 'utf8'); console.log('::warning::NOODREM staat aan: bewaarde versies worden overal gewist.'); }
await writeFile(path.join(UIT, 'sw.js'), sw);
console.log(`Klaar: ${Object.keys(lijst).length} bestanden, ${Math.round(totaal / 1000)} kB, versie ${versie}`);
