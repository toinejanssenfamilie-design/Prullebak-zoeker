// Eigen lijsten van gemeenten met openbare toiletten: openbare kaartdiensten.
// Per lijst: waar hij staat, hoeveel er ongeveer in staan (n), en wat elk punt is. Lukt er één niet, dan gaat de rest door.
import '../js/basis.js';
import { getJson, number } from './bronnen.mjs';

const wc = o => JSON.parse(JSON.stringify(o)), ja = v => /^(ja|true|yes|1)$/i.test(v) ? 'yes' : /^(nee|false|no|0)$/i.test(v) ? 'no' : undefined, txt = s => typeof s === 'string' && s.trim() ? s.trim().slice(0, 70) : undefined;
const urinoir = v => /^(urinoir|plaskrul|uri-?lift)/i.test(v || '') ? { x: 'm', u: 1 } : {};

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
  { id: 'huizen-wc', wie: 'Huizen', n: 16, arcgis: ago('services-eu1', 'VIvzN69YXjbXJsgR', 'Opengestelde_toiletten_WFL1'), kies: p => wc({ n: txt(p.Naam_toilet), f: /kosteloos|gratis/i.test(p.Aanvullende_informatie || '') ? 'no' : undefined, w: ja(p.Invalidentoilet_aanwezig), v: 1 }) }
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
  return d.features.filter(f => f.geometry?.type === 'Point').map(f => ({ p: f.properties || {}, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }));
}
// Eén lijst -> rijen. Het nummer hangt af van de plek, want veel lijsten hebben geen vast nummer.
export function lees(g, punten) {
  const uit = new Map(), { AREA } = PB;
  for (const { p, lat, lon } of punten) {
    if (!(lat > AREA.south && lat < AREA.north && lon > AREA.west && lon < AREA.east)) continue;
    const k = g.kies(p); if (!k) continue;
    const id = 'gemeente/' + number([lat.toFixed(5), lon.toFixed(5), 'wc'].join());
    uit.set(id, [+lat.toFixed(6), +lon.toFixed(6), 'wc', id, k]);
  }
  return [...uit.values()];
}
export const haal = async (g, opt) => lees(g, await (g.arcgis ? arcgis(g.arcgis, opt) : geojson(g.geojson, opt)));
