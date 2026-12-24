// Zet de website klaar voor de app: iphone/www. Gebruik: npm run klaar
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HIER = path.dirname(fileURLToPath(import.meta.url)), UIT = path.join(HIER, 'www'), LIVE = 'https://toinejanssenfamilie-design.github.io';
await rm(UIT, { recursive: true, force: true });
if (spawnSync(process.execPath, [path.join(HIER, '../scripts/bouw.mjs'), UIT], { stdio: 'inherit' }).status) process.exit(1);
// Hoort alleen bij een website, of komt van internet.
for (const f of ['sw.js', 'data', 'snelknop.html', 'snelknop.webmanifest', 'icons/deel.png', 'js/x-snelknop.js']) await rm(path.join(UIT, f), { recursive: true, force: true });
await cp(path.join(HIER, 'laag.js'), path.join(UIT, 'laag.js'));
const vervang = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('Niet precies één keer gevonden: ' + a); return s.replace(a, () => b); };
for (const f of ['index.html', 'privacy.html']) {
  let s = await readFile(path.join(UIT, f), 'utf8');
  if (f === 'index.html') { s = vervang(s, "connect-src 'self'", `connect-src 'self' ${LIVE}`); s = vervang(s, '<script async src="js/vroeg.js"></script>', '<script src="laag.js"></script><script async src="js/vroeg.js"></script>'); s = s.replace(/^<link rel="(apple-touch-startup-image|manifest)".*\n/gm, ''); }
  else s = vervang(s, '<script src="js/thema.js"></script>', '<script src="laag.js"></script><script src="js/thema.js"></script>');
  await writeFile(path.join(UIT, f), s);
}
console.log('iphone/www staat klaar');
