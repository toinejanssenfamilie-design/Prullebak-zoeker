// Eigen lijsten van gemeenten en provincies: openbare kaartdiensten met prullenbakken, containers en toiletten.
// Per lijst: waar hij staat, hoeveel er ongeveer in staan (n), en wat elk punt is. Lukt er één niet, dan gaat de rest door.
import { createHash } from 'node:crypto';
import '../js/bakken.js';
import { getJson } from './bronnen.mjs';

const number = s => parseInt(createHash('sha256').update(String(s)).digest('hex').slice(0, 12), 16);
const straat = () => ({ t: ['straat'] }), HOND = { t: ['straat'], hond: 1 };
const hondOf = v => /hond|poep/i.test(v || '') ? HOND : straat();
const FRACTIE = [[/papier|karton/i, 'papier'], [/glas/i, 'glas'], [/pbd|pmd|plastic|kunststof|verpakking/i, 'plastic'], [/rest/i, 'container']];
const container = v => { const f = FRACTIE.find(([r]) => r.test(v || '')); return f && { t: [f[1]], dicht: f[1] === 'container' ? 1 : 0 }; };
const wc = o => ({ wc: JSON.parse(JSON.stringify(o)) }), ja = v => /^(ja|true)$/i.test(v) ? 'yes' : /^(nee|false)$/i.test(v) ? 'no' : undefined, txt = s => typeof s === 'string' && s.trim() ? s.trim().slice(0, 70) : undefined;

const ago = (host, org, dienst, laag = 0) => `https://${host}.arcgis.com/${org}/arcgis/rest/services/${dienst}/FeatureServer/${laag}`;
const HLM = l => `https://data.haarlem.nl/geoserver/ogc/features/v1/collections/gemeentehaarlem:${l}/items?f=application%2Fgeo%2Bjson&limit=100000`;
const ODS = (h, d) => `https://${h}/api/explore/v2.1/catalog/datasets/${d}/exports/geojson`;
const RDAM = l => `https://diensten.rotterdam.nl/arcgis/rest/services/SB_Infra/${l}/MapServer`;
export const GEMEENTEN = [
  { id: 'haarlem', wie: 'Haarlem en Zandvoort', n: 5000, geojson: HLM('bor_afvalinzamel'), kies: p => {
    if (/buiten gebruik/i.test(p.status || '')) return null;
    if (/^(afvalbak|blikmikker|statiegeldbak)/i.test(p.naam || '')) return straat();
    if (/^container/i.test(p.naam || '')) return /textiel/i.test(p.fractie) ? { plek: 'textiel' } : container(p.fractie);
    return null;
  } },
  { id: 'haarlem-wc', wie: 'Haarlem en Zandvoort', n: 25, geojson: HLM('bor_straatmeubilair'), kies: p => p.object === 'Toilet' ? wc({ n: p.type === 'Urinoir' ? 'Urinoir' : undefined }) : null },
  { id: 'amsterdam', wie: 'Amsterdam', n: 9000, geojson: 'https://api.data.amsterdam.nl/v1/objectenopenbareruimte/afvalbakken?_format=geojson&_pageSize=20000', kies: p => String(p.actief) === '1' ? straat() : null },
  { id: 'amsterdam-wc', wie: 'Amsterdam', n: 80, geojson: 'https://maps.amsterdam.nl/open_geodata/geojson_lnglat.php?KAARTLAAG=OPENBARE_TOILETTEN&THEMA=openbare_toiletten', kies: p => wc({ n: txt(p.Soort), h: /^24 uur/i.test(p.Openingstijden || '') ? '24/7' : undefined, f: p.Prijs_per_gebruik > 0 ? 'yes' : p.Prijs_per_gebruik === 0 ? 'no' : undefined, c: p.Prijs_per_gebruik > 0 ? p.Prijs_per_gebruik + ' EUR' : undefined, w: /rolstoel/i.test(p.Soort || '') ? 'yes' : undefined }) },
  { id: 'rotterdam', wie: 'Rotterdam', n: 1000, arcgis: RDAM('Afvalbak'), kies: p => p.TEKST26 === 'weghalen' ? null : straat() },
  { id: 'rotterdam-wc', wie: 'Rotterdam', n: 5, arcgis: RDAM('Toilet'), kies: () => wc({}) },
  { id: 'utrecht', wie: 'Utrecht', n: 6800, arcgis: ago('services-eu1', 'SMnoOtmU2UWf0vRp', 'Inventarisatie_jongerenplekken', 7), kies: straat },
  { id: 'eindhoven', wie: 'Eindhoven', n: 4300, geojson: ODS('data.eindhoven.nl', 'afvalbakken0'), kies: straat },
  { id: 'denhaag', wie: 'Den Haag', n: 2100, arcgis: ago('services7', 'b8OtZx5E96LVMxxJ', 'InventarisatieBakkenBanken'), kies: straat },
  { id: 'denhaag-apart', wie: 'Den Haag', n: 3600, geojson: ODS('den-haag-opendata.opendatasoft.com', 'bakken'), kies: p => p.imgeostatus_omsc && p.imgeostatus_omsc !== 'bestaand' ? null : container(p.afvalfractie_omsc) },
  { id: 'denhaag-wc', wie: 'Den Haag', n: 70, geojson: ODS('den-haag-opendata.opendatasoft.com', 'openbaretoiletten'), kies: p => wc({ n: txt(p.omschrijving), h: p.openingstijden === '24/7' ? '24/7' : undefined, w: ja(p.rolstoel_toegankelijk), v: p.soort === 'Opengesteld' ? 1 : undefined }) },
  { id: 'arnhem', wie: 'Arnhem', n: 1890, arcgis: 'https://geo.arnhem.nl/arcgis/rest/services/OpenData/Afvalbakken/MapServer/0', kies: straat },
  { id: 'delft', wie: 'Delft', n: 1590, arcgis: ago('services3', 'j07voPd56xoB4c87', 'afvalbakken(bacdb4f45d5b4239875ae8b093ee372a)'), kies: p => p.TYPE === 'Afvalbakken' && !/School/.test(p.BEHEERDER || '') ? hondOf(p.MODEL && /DepoDog/i.test(p.MODEL) ? 'hond' : '') : null },
  { id: 'deventer', wie: 'Deventer', n: 1230, arcgis: ago('services3', 'vIFGkPPowfxZWvaV', 'Afvalbakken_Deventer_openbaar'), kies: straat },
  { id: 'deventer-wc', wie: 'Deventer', n: 60, arcgis: ago('services3', 'vIFGkPPowfxZWvaV', 'Openbare_toiletten_Deventer'), kies: p => wc({ n: txt(p.Naam), f: ja(p.Gratis) === 'yes' ? 'no' : ja(p.Gratis) === 'no' ? 'yes' : undefined, v: /^Openbaar/.test(p.Toegang || '') ? undefined : 1 }) },
  { id: 'zwolle', wie: 'Zwolle', n: 1180, arcgis: 'https://gisservices.zwolle.nl/arcgis/rest/services/BOR_groen_wegen/FeatureServer/3', kies: straat },
  { id: 'almelo', wie: 'Almelo', n: 800, arcgis: ago('services-eu1', '2FmtZGxkWSsSDBQm', 'Afvalbakken_test'), kies: p => hondOf(p.Type) },
  { id: 'assen', wie: 'Assen', n: 690, arcgis: ago('services1', 'p5QhXC0i0sZjprM1', 'Dataset_Raadplegen_Afvalbakken_Assen'), kies: p => p.Staat_ === 'Verdwenen' ? null : hondOf(p.Type_) },
  { id: 'avri', wie: 'Avri (Rivierenland)', n: 1780, arcgis: ago('services3', 'rtMkrEGPaJ2WD453', 'IN_Afvalbakken'), kies: straat },
  { id: 'bar', wie: 'Barendrecht, Albrandswaard en Ridderkerk', n: 1700, jaar: 2020, arcgis: ago('services5', 'YcaUb9DjrbJgZAt2', 'Gorzen'), kies: p => hondOf(p.SOORT_AFVALVOORZIENING) },
  { id: 'rijswijk', wie: 'Rijswijk', n: 1020, arcgis: ago('services8', 'tYFVZdYwknlgqZDz', 'Gemeente_Rijswijk_Basiskaart_2027_afvalraster_openbaar', 2), kies: straat },
  { id: 'hollandskroon', wie: 'Hollands Kroon', n: 700, arcgis: ago('services-eu1', 'qDfhFiGjvd1XSwW3', 'Afval', 31), kies: p => /^(Afvalbakken|Hondenpoepbak)$/.test(p.Objecttype) ? hondOf(p.Objecttype) : null },
  { id: 'oldenzaal', wie: 'Oldenzaal', n: 610, arcgis: ago('services-eu1', '7xiagrBroJfJtUwE', 'Afvalbakken_nieuw_weergave_f8645'), kies: p => p.Status === 'Bestaand' && p.Verwijderen !== 'Ja' ? straat() : null },
  { id: 'haaksbergen', wie: 'Haaksbergen', n: 230, arcgis: ago('services-eu1', 'VF1e0uEUlLqfrvS7', 'Afvalbakken_Haaksbergen_1992025_weergave'), kies: p => hondOf(p.Type) },
  { id: 'papendrecht', wie: 'Papendrecht', n: 590, arcgis: ago('services8', 'N2ZPbegWW3xBVs83', 'Locaties_afvalbakken'), kies: straat },
  { id: 'wageningen', wie: 'Wageningen', n: 570, arcgis: 'https://geoportaal.wageningen.nl/arcgis/rest/services/Thema/Straatmeubilair/FeatureServer/2', kies: p => /afvalbak/i.test(p.f9 || '') ? straat() : null },
  { id: 'hoogeveen', wie: 'Hoogeveen', n: 430, arcgis: ago('services-eu1', 'eOyicIRMWC7R55HD', 'SWO_HGV_DWD_Afvalbakken_2025', 2), kies: straat },
  { id: 'dewolden', wie: 'De Wolden', n: 105, arcgis: ago('services-eu1', 'eOyicIRMWC7R55HD', 'SWO_HGV_DWD_Afvalbakken_2025', 0), kies: straat },
  { id: 'debilt', wie: 'De Bilt', n: 320, arcgis: ago('services-eu1', 'nMYVZUDlxR25NwF3', 'spelen_en_afvalbak'), kies: p => /afvalbak|prullenbak/i.test(p.type_objec || '') ? straat() : null },
  { id: 'rheden', wie: 'Rheden', n: 360, arcgis: ago('services3', 'zi6uvGhzrY8amIBi', 'mor_afvalbak_gbi'), kies: straat },
  { id: 'oosterhout', wie: 'Oosterhout', n: 130, arcgis: ago('services-eu1', 'S3k8SbMHSgeZoWdF', 'Hondenpoep_afvalbakken'), kies: () => HOND },
  { id: 'amsterdam-apart', wie: 'Amsterdam', n: 4000, geojson: 'https://api.data.amsterdam.nl/v1/huishoudelijkafval/container?_format=geojson&_pageSize=50000', kies: p => {
    if (String(p.status ?? 1) !== '1' || p.datumBeeindiging) return null; const f = p.fractieOmschrijving || ''; if (/textiel/i.test(f)) return { plek: 'textiel' };
    const c = container(f); return c && !c.dicht ? c : null;   // restafval is daar voor bewoners en staat al genoeg op de kaart
  } },
  { id: 'huizen-wc', wie: 'Huizen', n: 16, arcgis: ago('services-eu1', 'VIvzN69YXjbXJsgR', 'Opengestelde_toiletten_WFL1'), kies: p => wc({ n: txt(p.Naam_toilet), f: /kosteloos|gratis/i.test(p.Aanvullende_informatie || '') ? 'no' : undefined, w: ja(p.Invalidentoilet_aanwezig), v: 1 }) },
  { id: 'rheden-hond', wie: 'Rheden', n: 85, arcgis: ago('services3', 'zi6uvGhzrY8amIBi', 'mor_poepafvalbak'), kies: () => HOND },
  { id: 'wshd', wie: 'Waterschap Hollandse Delta', n: 130, arcgis: ago('services1', 'kuOZuNSbAumsw8wc', 'WSHD_Straatmeubilair_(extern)', 1), kies: p => p.TYPE === 'afvalbak' && p.STATUSOBJECT === 'gerealiseerd' ? straat() : null },
  { id: 'zuidholland', wie: 'Provincie Zuid-Holland', n: 530, arcgis: 'https://geoservices.zuid-holland.nl/arcgis/rest/services/Verkeer/Verkeer_weg_beheer/MapServer/18', kies: straat }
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
// Eén lijst -> { bins, places }. Het nummer hangt af van de plek en de soort, want veel lijsten hebben geen vast nummer.
export function lees(g, punten, now = new Date()) {
  const bins = new Map(), places = new Map(), { AREA } = PB;
  for (const { p, lat, lon } of punten) {
    if (!(lat > AREA.south && lat < AREA.north && lon > AREA.west && lon < AREA.east)) continue;
    const k = g.kies(p); if (!k) continue;
    const id = 'gemeente/' + number([lat.toFixed(5), lon.toFixed(5), k.wc ? 'wc' : k.plek || k.t + (k.hond ? 'hond' : '')].join());
    if (k.wc || k.plek) places.set(id, [+lat.toFixed(6), +lon.toFixed(6), k.wc ? 'wc' : k.plek, id, k.wc || {}]);
    else bins.set(id, { key: 'gemeente:' + id, source: 'gemeente', types: k.t, lat, lon, note: k.hond ? 'hond' : '', restricted: !!k.dicht, old: !!g.jaar && now.getUTCFullYear() - g.jaar > 5, year: g.jaar || 0 });
  }
  return { bins: [...bins.values()], places: [...places.values()] };
}
export const haal = async (g, opt, now) => lees(g, await (g.arcgis ? arcgis(g.arcgis, opt) : geojson(g.geojson, opt)), now);
