// Haalt alle bakken op en schrijft data/bakken.json. Lukt dat niet, dan blijft de versie van de live site.
import { mkdir, writeFile } from 'node:fs/promises';
import '../js/bakken.js';
let data;
try { data = await PB.download(500); console.log('Nieuw opgehaald:', data.bins.length); }
catch (e) {
  console.log('::warning::Ophalen mislukt: ' + e.message);
  try {
    const r = await fetch(process.env.SITE_URL.replace(/\/?$/, '/') + 'data/bakken.json');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    data = await r.json();
    if (!Array.isArray(data.bins) || data.bins.length < 500) throw new Error('oude lijst onbruikbaar');
    console.log('Oude lijst gehouden:', data.bins.length);
  } catch (e2) { console.log('::warning::Geen oude lijst: ' + e2.message + '. De website haalt de bakken dan zelf op.'); }
}
if (data) { await mkdir('data', { recursive: true }); await writeFile('data/bakken.json', JSON.stringify(data)); }
