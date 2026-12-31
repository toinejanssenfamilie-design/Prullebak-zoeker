// Proef voor scripts/steden.mjs: node tests/steden.mjs
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
const uit = await mkdtemp(tmpdir() + '/steden-'); await mkdir(uit + '/data/v', { recursive: true });
const rij = (n, i, t = 'wc') => [52.38 + n / 1000, 4.63, t, 'node/' + n, { p: 'Teststraat ' + n + ', Haarlem', ...i }];
const york = (n, i, t = 'wc') => [53.9591 + n / 1000, -1.0815, t, 'node/' + (100 + n), { z: 'gb', ...i }];
await mkdir(uit + '/werk'); await writeFile(uit + '/werk/osm-gb.json', JSON.stringify({ plaats: [['York', 53.9591, -1.0815, 0, 150000, []], ['York', 50, 0, 1, 10, []], ['Leeg', 54.5, -1, 1, 0, []], ['Dorp', 53.96, -1.08, 2, 0, []]] }));
await writeFile(uit + '/data/v/1079_-14.json', JSON.stringify({ p: [...Array.from({ length: 9 }, (_, n) => york(n, { h: 'Mo-Sa 07:00-19:00; Su off', f: n ? 'yes' : 'no', c: '0.40 GBP', n: 'Silver Street ' + n })), york(20, { a: 'customers' }), york(21, { v: 1, n: 'Flares' }), york(90, {})] }));
await writeFile(uit + '/data/v/1047_57.json', JSON.stringify({ p: [
  rij(1, { f: 'no', h: '24/7' }), rij(2, { f: 'yes', c: '€ 0,50', n: '<script>x</script>' }), rij(3, { q: 1, h: 'Mo-Sa 09:00-18:00' }),
  rij(4, { a: 'customers' }), rij(5, { k: 1 }), rij(6, {}, 'water'), rij(7, { p: 'Zonder plaats 1' }), rij(8, { z: 'be' })
] }));
const log = execFileSync('node', ['scripts/steden.mjs', uit, uit + '/werk'], { encoding: 'utf8' });
const h = await readFile(uit + '/toiletten/haarlem/index.html', 'utf8');
assert.match(log, /"nl":1,"gb":1,"pt":0,"de":0,"be":0/); assert.match(h, /3 toiletten, waarvan 1 gratis/); assert.equal(h.match(/<li><strong>/g).length, 3);
assert.ok(!h.includes('<script>'), 'vreemde tekst moet onschadelijk zijn');
assert.match(h, /#plek=node\/1@52\.3810,4\.6300/); assert.match(h, /Open: ma-za 09:00-18:00/); assert.match(h, /Altijd open/);
assert.match(await readFile(uit + '/sitemap.xml', 'utf8'), /toiletten\/haarlem\//);
assert.match(await readFile(uit + '/robots.txt', 'utf8'), /sitemap\.xml/);
const y = await readFile(uit + '/en/public-toilets/york/index.html', 'utf8');
assert.match(y, /<html lang="en">/); assert.match(y, /9 public toilets in and around York, 1 of them known to be free\./); assert.match(y, /Paid \(0\.40 GBP\) · Open: Mon-Sat 07:00-19:00; Sun closed/); assert.match(y, /#plek=node\/100@53\.9591,-1\.0815/); assert.ok(!y.includes('Flares'), 'café is geen openbaar toilet'); assert.ok(!/toilet in |Gratis|Bij /.test(y), 'Nederlands op een Engelse pagina');
assert.match(await readFile(uit + '/sitemap.xml', 'utf8'), /en\/public-toilets\/york\//);
for (const g of ['vrienden-terugvinden', 'fiets-terugvinden', 'toilet-in-de-stad', 'toilet-met-kinderen', 'rolstoeltoilet', 'waterfles-vullen', 'en/find-friends-festival', 'en/find-my-bike']) { const x = await readFile(`${uit}/${g}/index.html`, 'utf8'); assert.match(x, /<ol><li>/); assert.match(x, /href="\/\?van=gids"/); assert.ok(!x.includes('undefined')); assert.ok((await readFile(uit + '/sitemap.xml', 'utf8')).includes('/' + g + '/')); }
assert.match(h, /\/vrienden-terugvinden\//); assert.match(y, /\/en\/find-my-bike\//);
console.log('steden: alles goed', uit);
