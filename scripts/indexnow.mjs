// Vertelt Bing, DuckDuckGo en andere zoekmachines (niet Google) welke pagina's er zijn, via indexnow.org. Draait na het online zetten.
// De sleutel is niet geheim: hij staat ook als bestand op de site, zo weten ze dat het echt onze site is.
const S = 'https://pinloo.nl/', key = '2804b01bfb7117584557197302b830aa';
const bewijs = (await (await fetch(S + key + '.txt')).text()).trim();
if (bewijs !== key) throw Error('Sleutel staat nog niet online');
const urlList = [...(await (await fetch(S + 'sitemap.xml')).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]).filter(u => u.startsWith(S)).slice(0, 10000);
const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host: 'pinloo.nl', key, keyLocation: S + key + '.txt', urlList }) });
console.log(urlList.length + ' pagina\'s doorgegeven, antwoord ' + r.status); if (r.status > 299) process.exit(1);
