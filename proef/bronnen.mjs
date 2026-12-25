const L = {
 gent2: 'https://data.stad.gent/api/explore/v2.1/catalog/datasets/publiek-sanitair-gent', brusselmeta: 'https://opendata.brussels.be/api/explore/v2.1/catalog/datasets/toilettes-urinoirs-publics-openbare-toiletten-urinoirs-vbx',
 berlincap: 'https://gdi.berlin.de/services/wfs/toiletten?request=GetCapabilities&service=WFS', muc: 'https://geoportal.muenchen.de/geoserver/gsm_wfs/ows?service=WFS&version=1.1.0&request=GetFeature&typeName=gsm_wfs:wc_finder_opendata&outputFormat=application/json&srsName=EPSG:4326',
 oldenburg: 'https://opendata.oldenburg.de/sites/default/files/E0504_oeffentliche-toiletten-oldenburg_0.geojson', bonn: 'https://opendata.bonn.de/dataset/0f32d9d1-8a51-4ed8-afb7-4fdb0af23768/resource/fec0601f-6709-4bc8-b458-507e0d36ef09',
 moers: 'https://geoportal-niederrhein.de/lgv-config/geojson/moers/POI_Toiletten.geojson', wesel: 'https://geoportal.wesel.de/opendata/oeff_toiletten/oeff_toiletten.geojson', neuss: 'https://opendata.rhein-kreis-neuss.de/api/v2/catalog/datasets/stadt-neuss-oeffentliche-toiletten/exports/geojson',
 dus: 'https://opendata.duesseldorf.de/sites/default/files/Standorte%20%C3%B6ffentlicher%20Toiletten%20D%C3%BCsseldorf%202017_0.geojson', gels: 'https://maps.gelsenkirchen.de/geoserver/infrastrukturdatenbank/ogc/features/v1/collections/oeffentliche_toilette/items?f=json&limit=1000', freiburg: 'https://geoportal.freiburg.de/wfs/gmf_toiletten/gmf_toiletten?REQUEST=GetFeature&SRSNAME=EPSG:4326&SERVICE=WFS&VERSION=2.0.0&TYPENAMES=oeff_toiletten&OUTPUTFORMAT=geojson',
 hamburg: 'https://geodienste.hamburg.de/HH_WFS_Oeffentliche_Toiletten?SERVICE=WFS&REQUEST=GetCapabilities', hamburg2: 'https://api.hamburg.de/datasets/v1/toiletten?f=json', koeln: 'https://ckan.open.nrw.de/api/3/action/package_show?id=offentliche-toiletten-koln-k',
 antw: 'https://portaal-stadantwerpen.opendata.arcgis.com/api/search/v1/collections/dataset/items/4eb7682a37204454835d403fb3343581'
};
const kop = { 'User-Agent': 'Pinloo/5 (https://pinloo.nl)' };
for (const [n, u] of Object.entries(L)) try {
  const r = await fetch(u, { headers: kop, signal: AbortSignal.timeout(40000) }), t = await r.text(); let uit;
  try { const d = JSON.parse(t); uit = d.features ? d.features.length + ' punten ' + JSON.stringify(d.features.slice(0, 2)).slice(0, 1500) : JSON.stringify(d).slice(0, 1800); if (d.properties) uit = JSON.stringify([d.properties.url, d.properties.licenseInfo, d.properties.license]).slice(0, 900); } catch { uit = [...t.matchAll(/<(?:\w+:)?(?:Name|Title|DefaultCRS|Fees|AccessConstraints)>([^<]*)/g)].map(m => m[1]).slice(0, 30).join(' | ') + ' ' + t.slice(0, 200).replace(/\s+/g, ' '); }
  console.log(`## ${n} ${r.status} ${uit}`);
} catch (e) { console.log(`## ${n} MIS ${e.message} ${e.cause?.code || ''}`); }
// Britse toiletkaart
const h = await (await fetch('https://www.toiletmap.org.uk/dataset', { headers: kop })).text(), u = /https:\/\/[^"]+\/exports\/[^"]+\.json\?download=1/.exec(h)[0].replace(/&amp;/g, '&'); const d = await (await fetch(u, { headers: kop })).json();
const a = Array.isArray(d) ? d : Object.values(d).find(Array.isArray) || Object.values(d); console.log('## GB', a.length, Object.keys(d).slice(0, 5), JSON.stringify(a.slice(0, 3)).slice(0, 4000));
const tel = {}; for (const x of a) for (const [k, v] of Object.entries(x)) if (v !== null && (typeof v !== 'object') && String(v).length < 12) { const q = (tel[k] ??= {}); if (Object.keys(q).length < 8 || q[v]) q[v] = (q[v] || 0) + 1; } console.log('GBTEL', JSON.stringify(tel).slice(0, 3500));
