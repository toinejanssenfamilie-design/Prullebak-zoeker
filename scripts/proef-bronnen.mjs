// Tijdelijk: zoekt open lijsten met toiletten in Nederland.
const j = async u => { try { const r = await fetch(u, { headers: { 'User-Agent': 'Pinloo/5' }, signal: AbortSignal.timeout(8000) }); return r.ok ? await r.json() : { _: r.status }; } catch (e) { return { _: e.message }; } };
const gezien = new Map();
for (const q of ['toilet', 'toiletten', 'openbare toiletten', 'openbaar toilet', 'urinoir', 'urinoirs', 'WC', 'hoge nood', 'opengestelde toiletten', 'openbaar sanitair', 'watertappunten', 'drinkwater tappunt']) for (let start = 1; start < 400; start += 100) {
  const d = await j('https://www.arcgis.com/sharing/rest/search?' + new URLSearchParams({ q: `${q} AND (type:"Feature Service" OR type:"Map Service")`, bbox: '3.3,50.7,7.3,53.6', num: 100, start, f: 'json' }));
  for (const r of d.results || []) if (/toilet|urino|wc|sanitair|nood|tappunt|drinkwater/i.test(r.title + ' ' + (r.tags || []).join(' ') + ' ' + (r.snippet || ''))) gezien.set(r.url, r); if (!(d.nextStart > 0)) break;
}
console.log('ARCGIS', gezien.size);
const lijst = [...gezien]; await Promise.all(Array.from({ length: 24 }, async () => { while (lijst.length) { const [url, r] = lijst.shift();
  if (!url) continue; const meta = await j(url + '?f=json'); if (!meta.layers) continue;
  for (const l of meta.layers) {
    if (!/toilet|urino|wc|sanitair|nood|tappunt|water/i.test(l.name + ' ' + r.title)) continue; if (l.geometryType && l.geometryType !== 'esriGeometryPoint') continue;
    const n = await j(`${url}/${l.id}/query?where=1%3D1&returnCountOnly=true&geometry=3.3,50.7,7.3,53.6&geometryType=esriGeometryEnvelope&inSR=4326&f=json`); if (!(n.count > 3)) continue;
    const s = await j(`${url}/${l.id}/query?where=1%3D1&outFields=*&outSR=4326&resultRecordCount=1&geometry=3.3,50.7,7.3,53.6&geometryType=esriGeometryEnvelope&inSR=4326&f=json`), f = s.features?.[0];
    console.log('A|', r.title, '|', l.name, '|', n.count, '|', r.owner, '|', (r.licenseInfo || '').replace(/<[^>]+>/g, '').slice(0, 60), '|', url + '/' + l.id, '|', f?.geometry?.y?.toFixed(3), f?.geometry?.x?.toFixed(3), '|', JSON.stringify(f?.attributes || {}).slice(0, 420));
  }
} }));
for (const h of ['data.eindhoven.nl', 'den-haag-opendata.opendatasoft.com', 'opendata.nijmegen.nl', 'data.groningen.nl', 'opendata.cbs.nl', 'ckan.dataplatform.nl', 'public.opendatasoft.com', 'data.opendatasoft.com', 'data.leiden.nl', 'opendata.breda.nl', 'data.utrecht.nl']) {
  const d = await j(`https://${h}/api/explore/v2.1/catalog/datasets?where=${encodeURIComponent('search("toilet") or search("toiletten")')}&limit=40`);
  for (const x of d.results || []) { const m = x.metas?.default || {}; console.log('O|', h, x.dataset_id, m.title, m.records_count, m.license, JSON.stringify(m.territory || '')); }
}
for (const h of ['data.overheid.nl/data', 'ckan.dataplatform.nl', 'opendata.nijmegen.nl', 'data.gov.nl']) for (const q of ['toilet', 'toiletten', 'watertappunten', 'drinkwaterpunten']) {
  const d = await j(`https://${h}/api/3/action/package_search?rows=60&q=${q}`); for (const x of d.result?.results || []) console.log('C|', h, q, '|', x.title, '|', x.organization?.title, '|', x.license_title || x.license_id, '|', (x.resources || []).map(r => `${r.format}:${r.url}`).join(' ').slice(0, 400));
}
