// Proef voor scripts/steden.mjs: node tests/steden.mjs
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
const uit = await mkdtemp(tmpdir() + '/steden-'); await mkdir(uit + '/data/v', { recursive: true });
const rij = (n, i, t = 'wc') => [52.38 + n / 1000, 4.63, t, 'node/' + n, { p: 'Teststraat ' + n + ', Haarlem', ...i }];
await writeFile(uit + '/data/v/1047_57.json', JSON.stringify({ p: [
  rij(1, { f: 'no', h: '24/7' }), rij(2, { f: 'yes', c: '€ 0,50', n: '<script>x</script>' }), rij(3, { q: 1, h: 'Mo-Sa 09:00-18:00' }),
  rij(4, { a: 'customers' }), rij(5, { k: 1 }), rij(6, {}, 'water'), rij(7, { p: 'Zonder plaats 1' }), rij(8, { z: 'be' })
] }));
const log = execFileSync('node', ['scripts/steden.mjs', uit], { encoding: 'utf8' });
const h = await readFile(uit + '/toiletten/haarlem/index.html', 'utf8');
assert.match(log, /1 plaatspagina/); assert.match(h, /3 toiletten, waarvan 1 gratis/); assert.equal(h.match(/<li>/g).length, 3);
assert.ok(!h.includes('<script>'), 'vreemde tekst moet onschadelijk zijn');
assert.match(h, /#plek=node\/1@52\.3810,4\.6300/); assert.match(h, /Open: ma-za 09:00-18:00/); assert.match(h, /Altijd open/);
assert.match(await readFile(uit + '/sitemap.xml', 'utf8'), /toiletten\/haarlem\//);
assert.match(await readFile(uit + '/robots.txt', 'utf8'), /sitemap\.xml/);
console.log('steden: alles goed', uit);
