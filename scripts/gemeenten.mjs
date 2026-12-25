// Eigen lijsten van gemeenten met openbare toiletten, en de waterkranen van het RIVM: openbare kaartdiensten.
// Per lijst: waar hij staat, hoeveel er ongeveer in staan (n), en wat elk punt is. Lukt er één niet, dan gaat de rest door.
import '../js/basis.js';
import { getJson, number } from './bronnen.mjs';

const wc = o => JSON.parse(JSON.stringify(o)), ja = v => /^(ja|true|yes|1)$/i.test(v) ? 'yes' : /^(nee|false|no|0)$/i.test(v) ? 'no' : undefined, txt = s => typeof s === 'string' && s.trim() ? s.trim().slice(0, 70) : undefined;
const urinoir = v => /^(urinoir|plaskrul|uri-?lift)/i.test(v || '') ? { x: 'm', u: 1 } : {};

// Tijden per dag (ma_van, ma_tot) -> de schrijfwijze van OpenStreetMap. Klopt er één niet, dan nemen we niets over.
const DAGEN = { ma: 'Mo', di: 'Tu', wo: 'We', do: 'Th', vr: 'Fr', za: 'Sa', zo: 'Su' }, uur = v => { const m = /^(\d{1,2})[:.](\d{2})$/.exec(String(v ?? '').trim()); return m && +m[1] < 25 && +m[2] < 60 ? m[1].padStart(2, '0') + ':' + m[2] : null; };
export function dagtijden(p) {
  const uit = []; for (const [d, en] of Object.entries(DAGEN)) {
    if (p[d] == null) return; if (ja(p[d]) !== 'yes') { uit.push([en, 'off']); continue; }
    const a = uur(p[d + '_van']), b = uur(p[d + '_tot']); if (!a || !b || a === b) return; uit.push([en, a + '-' + (b === '00:00' ? '24:00' : b)]);
  }
  const rij = []; for (const [d, t] of uit) { const l = rij.at(-1); if (l && l.t === t) l.b = d; else rij.push({ a: d, b: d, t }); }
  return rij.every(r => r.t === 'off') ? undefined : rij.map(r => (r.a === r.b ? r.a : r.a + '-' + r.b) + ' ' + r.t).join('; ');
}
// '€ 0,50' -> betaald. Staan er twee bedragen in, dan is het voor de een gratis en voor de ander niet: dan zeggen we niets.
const prijs = v => { const m = String(v ?? '').match(/\d+[,.]\d+|\d+/g); if (/^(geen|gratis)$/i.test(v || '')) return { f: 'no' }; if (m?.length !== 1) return {}; const x = +m[0].replace(',', '.'); return x > 0 ? { f: 'yes', c: x.toFixed(2) + ' EUR' } : { f: 'no' }; };
const kraan = s => { s = (s || '').replace(/^(drink)?water(tap)?(punt)?(kraan)?\b[\s,:-]*/i, '').replace(/\s+/g, ' ').replace(/[\s.,]+$/, ''); if (s.length > 70) s = s.slice(0, 69).replace(/\s+\S*$/, '') + '…'; return s.length > 3 ? s[0].toUpperCase() + s.slice(1) : undefined; };

const ago = (host, org, dienst, laag = 0) => `https://${host}.arcgis.com/${org}/arcgis/rest/services/${dienst}/FeatureServer/${laag}`;
const HLM = l => `https://data.haarlem.nl/geoserver/ogc/features/v1/collections/gemeentehaarlem:${l}/items?f=application%2Fgeo%2Bjson&limit=100000`;
const ODS = (h, d) => `https://${h}/api/explore/v2.1/catalog/datasets/${d}/exports/geojson`;
const RDAM = l => `https://diensten.rotterdam.nl/arcgis/rest/services/SB_Infra/${l}/MapServer`;
export const GEMEENTEN = [
  { id: 'haarlem-wc', wie: 'Haarlem en Zandvoort', n: 25, geojson: HLM('bor_straatmeubilair'), kies: p => p.object === 'Toilet' ? wc({ ...urinoir(p.type) }) : null },
  { id: 'amsterdam-wc', wie: 'Amsterdam', n: 80, geojson: 'https://maps.amsterdam.nl/open_geodata/geojson_lnglat.php?KAARTLAAG=OPENBARE_TOILETTEN&THEMA=openbare_toiletten', kies: p => wc({ n: txt(p.Soort), ...urinoir(p.Soort), h: /^24 uur/i.test(p.Openingstijden || '') ? '24/7' : undefined, f: p.Prijs_per_gebruik > 0 ? 'yes' : p.Prijs_per_gebruik === 0 ? 'no' : undefined, c: p.Prijs_per_gebruik > 0 ? p.Prijs_per_gebruik + ' EUR' : undefined, w: /rolstoel/i.test(p.Soort || '') ? 'yes' : undefined }) },
  { id: 'rotterdam-wc', wie: 'Rotterdam', n: 5, arcgis: RDAM('Toilet'), kies: () => wc({}) },
  { id: 'denhaag-wc', wie: 'Den Haag', n: 70, geojson: ODS('den-haag-opendata.opendatasoft.com', 'openbaretoiletten'), kies: p => wc({ n: txt(p.omschrijving), h: p.openingstijden === '24/7' ? '24/7' : undefined, w: ja(p.rolstoel_toegankelijk), v: p.soort === 'Opengesteld' ? 1 : undefined }) },
  { id: 'deventer-wc', wie: 'Deventer', n: 60, arcgis: ago('services3', 'vIFGkPPowfxZWvaV', 'Openbare_toiletten_Deventer'), kies: p => wc({ n: txt(p.Naam), f: ja(p.Gratis) === 'yes' ? 'no' : ja(p.Gratis) === 'no' ? 'yes' : undefined, v: /^Openbaar/.test(p.Toegang || '') ? undefined : 1 }) },
  { id: 'huizen-wc', wie: 'Huizen', n: 16, arcgis: ago('services-eu1', 'VIvzN69YXjbXJsgR', 'Opengestelde_toiletten_WFL1'), kies: p => wc({ n: txt(p.Naam_toilet), f: /kosteloos|gratis/i.test(p.Aanvullende_informatie || '') ? 'no' : undefined, w: ja(p.Invalidentoilet_aanwezig), v: 1 }) },
  { id: 'denhaag-binnen-wc', wie: 'Den Haag', n: 100, geojson: ODS('den-haag-opendata.opendatasoft.com', 'toegankelijkheidtoiletten'), kies: p => /wordt gebouwd|geen toilet/i.test(p.opmerking || '') || !txt(p.eigenaar || p.name) ? null : wc({ n: txt(p.name) || txt(p.eigenaar), h: dagtijden(p), ...prijs(p.kosten), w: ja(p.miva_toilet), l: ja(p.baby_verschoontafel) === 'yes' ? 1 : undefined, v: 1 }) },
  { id: 'rivm-water', wie: 'RIVM (waterkranen)', soort: 'water', n: 3000, geojson: 'https://data.rivm.nl/geo/alo/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=alo:rivm_drinkwaterkranen_actueel&outputFormat=application/json&srsName=EPSG:4326', kies: p => /storing/i.test(p.type || '') ? null : wc({ n: kraan(p.beschrijvi) }) }
];

async function arcgis(url, opt) {
  if (/Server$/.test(url)) { const d = await getJson(url + '?f=json', opt); if (!d.layers?.length) throw new Error('geen laag'); url += '/' + d.layers[0].id; }   // eerste laag
  const meta = await getJson(url + '?f=json', opt), size = Math.min(meta.maxRecordCount || 1000, 1000), out = [];
  const oid = meta.objectIdField || meta.fields?.find(f => f.type === 'esriFieldTypeOID')?.name;
  for (let page = 0; page < 60; page++) {
    const d = await getJson(url + '/query?' + new URLSearchParams({ where: '1=1', outFields: '*', outSR: 4326, returnGeometry: true, ...(oid && { orderByFields: oid }), resultOffset: out.length, resultRecordCount: size, f: 'json' }), opt);
    if (!Array.isArray(d.features)) throw new Error('onbekend antwoord');
    out.push(...d.features.map(f => ({ p: f.attributes || {}, lat: f.geometry?.y, lon: f.geometry?.x })));
    if (!d.features.length || !d.exceededTransferLimit && d.features.length < size) return out;
  }
  throw new Error('lijst niet compleet');
}
async function geojson(url, opt) {
  const d = await getJson(url, { ...opt, headers: { ...opt.headers, Accept: '*/*' } }); if (!Array.isArray(d.features)) throw new Error('onbekend antwoord');
  return d.features.map(f => ({ p: f.properties || {}, c: f.geometry?.type === 'Point' ? f.geometry.coordinates : f.geometry?.type === 'MultiPoint' ? f.geometry.coordinates[0] : null })).filter(f => f.c).map(f => ({ p: f.p, lat: f.c[1], lon: f.c[0] }));
}
// Eén lijst -> rijen. Het nummer hangt af van de plek, want veel lijsten hebben geen vast nummer.
export function lees(g, punten) {
  const uit = new Map(), { AREA } = PB, soort = g.soort || 'wc';
  for (const { p, lat, lon } of punten) {
    if (!(lat > AREA.south && lat < AREA.north && lon > AREA.west && lon < AREA.east)) continue;
    const k = g.kies(p); if (!k) continue;
    const id = 'gemeente/' + number([lat.toFixed(5), lon.toFixed(5), soort].join());
    uit.set(id, [+lat.toFixed(6), +lon.toFixed(6), soort, id, k]);
  }
  return [...uit.values()];
}
export const haal = async (g, opt) => lees(g, await (g.arcgis ? arcgis(g.arcgis, opt) : geojson(g.geojson, opt)));
