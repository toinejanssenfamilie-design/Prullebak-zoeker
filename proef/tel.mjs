import { createReadStream } from 'node:fs'; import { createInterface } from 'node:readline';
import '../js/basis.js'; Object.assign(PB.AREA, { south: 47, west: -9, north: 61, east: 15.5 });
const { readOsm, split } = await import('../scripts/haal.mjs');
const r = await readOsm(createInterface({ input: createReadStream(process.argv[2]) })), s = split(r), tel = {}; for (const x of r) for (const k of Object.keys(x[4])) tel[k] = (tel[k] || 0) + 1;
console.log('RIJEN', r.length, 'telling', s.total, 'vakjes', Object.keys(s.cells).length, 'bytes', JSON.stringify(r).length, 'grootste', Math.max(...Object.values(s.cells).map(c => c.p.length)), JSON.stringify(tel));
const b = {}; for (const x of r) if (x[4].c) b[x[4].c] = (b[x[4].c] || 0) + 1; console.log('BEDRAG', JSON.stringify(Object.entries(b).sort((a, c) => c[1] - a[1]).slice(0, 40)));
