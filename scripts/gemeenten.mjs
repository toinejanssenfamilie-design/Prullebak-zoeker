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
// ---- over de grens ----
const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'], hhmm = v => /^\d\d:\d\d$/.test(v || '');
// Zeven dagen met elk [van, tot] of niets -> de schrijfwijze van OpenStreetMap. Klopt er één niet, dan nemen we niets over.
export function weektijden(w) {
  if (!Array.isArray(w) || w.length !== 7) return; const rij = [];
  for (let i = 0; i < 7; i++) {
    const d = w[i]; let t = 'off'; if (Array.isArray(d) && d.length) { if (d.length !== 2 || !hhmm(d[0]) || !hhmm(d[1])) return; t = d[0] === d[1] ? (d[0] === '00:00' ? '00:00-24:00' : null) : d[0] + '-' + (d[1] === '00:00' ? '24:00' : d[1]); if (!t) return; }
    const l = rij.at(-1); if (l && l.t === t) l.b = i; else rij.push({ a: i, b: i, t });
  }
  if (rij.length === 1) return rij[0].t === 'off' ? undefined : rij[0].t === '00:00-24:00' ? '24/7' : 'Mo-Su ' + rij[0].t;
  return rij.map(r => (r.a === r.b ? WEEK[r.a] : WEEK[r.a] + '-' + WEEK[r.b]) + ' ' + r.t).join('; ');
}
// '20p', '£0.50' -> '0.20 GBP'. Iets anders weten we niet zeker.
const pond = v => { const t = String(v ?? '').trim(), p = /^(\d{1,3})\s*p$/i.exec(t), l = /^£\s*(\d+(?:\.\d{1,2})?)$/.exec(t), x = p ? +p[1] / 100 : l ? +l[1] : 0; return x > 0 && x <= 10 ? x.toFixed(2) + ' GBP' : undefined; };
// De Britse lijst: alleen wat sinds 2021 is nagekeken of veranderd. Ouder is te onzeker, want veel openbare toiletten zijn daar gesloten.
export const britsVers = p => (p.verified_at || (String(p.updated_at).startsWith('2025-11-23T01') ? p.created_at : p.updated_at) || '').slice(0, 4) >= '2021';   // 23 november 2025: toen is de hele lijst in één keer aangeraakt
export function brits(p) {
  if (p.active !== true || !britsVers(p)) return null; const c = pond(p.payment_details), kaal = /^(public )?(toilets?|wc|convenience)s?$/i.test(p.name || '');
  return wc({ n: kaal ? undefined : txt(p.name), h: weektijden(p.opening_times), f: p.no_payment === true ? 'no' : p.no_payment === false ? 'yes' : undefined, c: p.no_payment === true ? undefined : c, w: p.accessible === true ? 'yes' : p.accessible === false ? 'no' : undefined, l: p.baby_change === true ? 1 : undefined, m: p.verified_at ? p.verified_at.slice(0, 10) : undefined,
    ...(p.urinal_only === true ? { x: 'm', u: 1 } : p.all_gender === true || p.men === true && p.women === true ? { x: 'b' } : p.men === true && p.women === false ? { x: 'm' } : p.women === true && p.men === false ? { x: 'v' } : {}) });
}
const OSMTIJD = /^(?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))? \d\d:\d\d-\d\d:\d\d(?:; )?)+$/, duits = s => { s = String(s ?? '').replace(/\s*\n\s*/g, '; ').replace(/\bDi\b/g, 'Tu').replace(/\bMi\b/g, 'We').replace(/\bDo\b/g, 'Th').replace(/\bSo\b/g, 'Su').trim(); return /^24 ?h$/i.test(s) ? '24/7' : OSMTIJD.test(s) ? s : undefined; };
export const berlijn = p => /Veranstaltung/.test(p.kategorie || '') ? null : wc({ n: txt(p.standort), h: duits(p.oeffnungszeiten), f: p.nutzungsentgelt > 0 ? 'yes' : p.nutzungsentgelt === 0 ? 'no' : undefined, c: p.nutzungsentgelt > 0 ? p.nutzungsentgelt.toFixed(2) + ' EUR' : undefined, w: p.barrierefrei === 'ja' ? 'yes' : p.barrierefrei === 'nein' ? 'no' : p.barrierefrei === 'zum Teil' ? 'limited' : undefined, l: p.wickeltisch === 'ja' ? 1 : undefined, b: txt(p.betreiber), v: /Gebäude|Bahnhof|Gastronomie|Kooperation/.test(p.kategorie || '') ? 1 : undefined, ...(p.kategorie === 'Pissoir' ? { x: 'm', u: 1 } : p.kabinen ? { x: 'b' } : {}) });
// Heren en dames staan er los in, vlak naast elkaar. Bij ons is dat één plek, dus dan zeggen we niets over voor wie.
export const munchen = p => { if (/defekt/i.test(p.zustand || '')) return null; const t = /^Täglich,? (\d\d)[:.](\d\d)(?: Uhr)?\s*(?:bis|-)\s*(\d\d)[:.](\d\d) Uhr$/.exec(p.oeffnungszeiten || ''), k = p.kategorie || ''; return wc({ n: txt(p.name), h: p.oeffnungszeiten === 'Durchgehend' ? '24/7' : t ? `Mo-Su ${t[1]}:${t[2]}-${t[3]}:${t[4]}` : undefined, f: p.preis > 0 ? 'yes' : p.preis === 0 ? 'no' : undefined, c: p.preis > 0 ? p.preis.toFixed(2) + ' EUR' : undefined, w: /barrierefrei/.test(k) ? 'yes' : undefined, l: p.wickeln === 1 || p.wickeln === true ? 1 : undefined, e: p.etage === '1.UG' ? -1 : p.etage === '2.UG' ? -2 : undefined, ...(/unisex/.test(k) || k === 'barrierefrei' ? { x: 'b' } : {}) }); };
const sittard = p => { if (/gesloten/i.test(p.STATUS || '')) return null; const u = v => { const m = /^(\d{1,2})[.:](\d\d)$/.exec(String(v ?? '')); return m && m[1].padStart(2, '0') + ':' + m[2]; }; const w = ['MA', 'DI', 'WO', 'DO', 'VR', 'ZA', 'ZO'].map(d => /gesloten/i.test(p['OT_' + d] || '') ? [] : u(p['OT_' + d]) && u(p['ST_' + d]) ? [u(p['OT_' + d]), u(p['ST_' + d])] : null); return wc({ n: txt(p.LOCATIE), h: w.every(Boolean) ? weektijden(w) : undefined, w: ja(p.MIVA), v: 1 }); };
const SITTARD = ago('services-eu1', 'dMfAiGDrzJp0VT94', 'Openbare_opengestelde_toiletten_3d6ab', 1);
export const GEMEENTEN = [
  { id: 'haarlem-wc', wie: 'Haarlem en Zandvoort', n: 25, geojson: HLM('bor_straatmeubilair'), kies: p => p.object === 'Toilet' ? wc({ ...urinoir(p.type) }) : null },
  { id: 'amsterdam-wc', wie: 'Amsterdam', n: 80, geojson: 'https://maps.amsterdam.nl/open_geodata/geojson_lnglat.php?KAARTLAAG=OPENBARE_TOILETTEN&THEMA=openbare_toiletten', kies: p => wc({ n: txt(p.Soort), ...urinoir(p.Soort), h: /^24 uur/i.test(p.Openingstijden || '') ? '24/7' : undefined, f: p.Prijs_per_gebruik > 0 ? 'yes' : p.Prijs_per_gebruik === 0 ? 'no' : undefined, c: p.Prijs_per_gebruik > 0 ? p.Prijs_per_gebruik + ' EUR' : undefined, w: /rolstoel/i.test(p.Soort || '') ? 'yes' : undefined }) },
  { id: 'rotterdam-wc', wie: 'Rotterdam', n: 5, arcgis: RDAM('Toilet'), kies: () => wc({}) },
  { id: 'denhaag-wc', wie: 'Den Haag', n: 70, geojson: ODS('den-haag-opendata.opendatasoft.com', 'openbaretoiletten'), kies: p => wc({ n: txt(p.omschrijving), h: p.openingstijden === '24/7' ? '24/7' : undefined, w: ja(p.rolstoel_toegankelijk), v: p.soort === 'Opengesteld' ? 1 : undefined }) },
  { id: 'deventer-wc', wie: 'Deventer', n: 60, arcgis: ago('services3', 'vIFGkPPowfxZWvaV', 'Openbare_toiletten_Deventer'), kies: p => wc({ n: txt(p.Naam), f: ja(p.Gratis) === 'yes' ? 'no' : ja(p.Gratis) === 'no' ? 'yes' : undefined, v: /^Openbaar/.test(p.Toegang || '') ? undefined : 1 }) },
  { id: 'huizen-wc', wie: 'Huizen', n: 16, arcgis: ago('services-eu1', 'VIvzN69YXjbXJsgR', 'Opengestelde_toiletten_WFL1'), kies: p => wc({ n: txt(p.Naam_toilet), f: /kosteloos|gratis/i.test(p.Aanvullende_informatie || '') ? 'no' : undefined, w: ja(p.Invalidentoilet_aanwezig), v: 1 }) },
  { id: 'denhaag-binnen-wc', wie: 'Den Haag', n: 100, geojson: ODS('den-haag-opendata.opendatasoft.com', 'toegankelijkheidtoiletten'), kies: p => /wordt gebouwd|geen toilet/i.test(p.opmerking || '') || !txt(p.eigenaar || p.name) ? null : wc({ n: txt(p.name) || txt(p.eigenaar), h: dagtijden(p), ...prijs(p.kosten), w: ja(p.miva_toilet), l: ja(p.baby_verschoontafel) === 'yes' ? 1 : undefined, v: 1 }) },
  { id: 'sittard-wc', wie: 'Sittard-Geleen', n: 19, arcgis: SITTARD, kies: sittard },
  { id: 'sittard2-wc', wie: 'Sittard-Geleen', n: 21, arcgis: SITTARD.replace(/1$/, '2'), kies: sittard },
  { id: 'capelle-wc', wie: 'Capelle aan den IJssel', n: 3, arcgis: ago('services3', 'pDloPWryEDW2ceQX', 'Openbare_Toiletten_Capelle', 1), kies: p => wc({ n: /^openbaar toilet$/i.test(p.Naam || '') ? undefined : txt(p.Naam), f: ja(p.Gratis) === 'yes' ? 'no' : undefined, v: /^openbaar toilet$/i.test(p.Naam || '') ? undefined : 1 }) },
  { id: 'groningen-wc', wie: 'Groningen', n: 4, arcgis: ago('services-eu1', 'h3O43YQQl5FOo5XH', 'Openbare_toiletten_aan_de_diepenring', 15), kies: p => wc({ ...(/urinoir/i.test(p.omschrijvh || '') ? { x: 'm', u: 1 } : {}) }) },
  { id: 'brussel-wc', z: 'be', wie: 'Brussel (CC BY 4.0)', n: 150, geojson: ODS('opendata.brussels.be', 'toilettes-urinoirs-publics-openbare-toiletten-urinoirs-vbx'), kies: p => wc({ n: txt(p.building_name_nl), f: p.pricing_nl === 'Gratis' ? 'no' : p.pricing_nl === 'Betalend' ? 'yes' : undefined, w: p.prm_nl === 'PBM' ? 'yes' : p.prm_nl === 'Niet-PBM' ? 'no' : undefined, v: /Gastvrije|Privaat/.test(p.category_nl || '') ? 1 : undefined, ...urinoir(p.type_nl) }) },
  { id: 'gent-wc', z: 'be', wie: 'Gent', n: 150, arcgis: ago('services2', 'OQYBICPIMNxTZfru', 'Voorzieningen_voor_publiek_sanitair_(toiletten)'), kies: p => p.statusVoorziening !== 'Open' || !(p.aantalToilet > 0 || p.aantalUrinoir > 0 || p.aantalMVToilet > 0) ? null : wc({ n: txt((p.straatnaam || '').replace(/^Publiek Sanitair\s*-\s*/i, '')), w: p.aantalMVToilet > 0 ? 'yes' : undefined, l: p.aantalLuiertafel > 0 ? 1 : undefined, v: /^Inpandig/.test(p.aardlocatie || '') ? 1 : undefined, ...(!(p.aantalToilet > 0) && !(p.aantalMVToilet > 0) ? { x: 'm', u: 1 } : {}) }) },
  { id: 'berlijn-wc', z: 'de', wie: 'Berlijn', n: 530, geojson: 'https://gdi.berlin.de/services/wfs/toiletten?service=WFS&version=2.0.0&request=GetFeature&typeNames=toiletten:toiletten&outputFormat=application/json&srsName=EPSG:4326', kies: berlijn },
  { id: 'munchen-wc', z: 'de', wie: 'München (dl-de/by-2-0)', n: 310, geojson: 'https://geoportal.muenchen.de/geoserver/gsm_wfs/ows?service=WFS&version=1.1.0&request=GetFeature&typeName=gsm_wfs:wc_finder_opendata&outputFormat=application/json&srsName=EPSG:4326', kies: munchen },
  { id: 'dortmund-wc', z: 'de', wie: 'Dortmund', n: 150, geojson: ODS('open-data.dortmund.de', 'offentliche-toiletten'), kies: p => wc({ n: /^öffentliche toilette$/i.test(p.objektname || '') ? undefined : txt(p.objektname), w: /behindertengerecht/i.test(p.bezeichnung || '') || /Roll\S*eignung: Ja|Rollstuhlgeignung: Ja/i.test(p.i_zusinfo || '') ? 'yes' : undefined, v: p.objektzusa === 'Nette Toilette' ? 1 : undefined, ...(/Pissoir$/.test(p.bezeichnung || '') ? { x: 'm', u: 1 } : {}) }) },
  { id: 'gelsenkirchen-wc', z: 'de', wie: 'Gelsenkirchen', n: 36, geojson: 'https://maps.gelsenkirchen.de/geoserver/infrastrukturdatenbank/ogc/features/v1/collections/oeffentliche_toilette/items?f=json&limit=1000', kies: p => wc({ n: txt(p.Name) }) },
  { id: 'toiletmap-wc', z: 'gb', wie: 'Bevat gegevens van Toilet Map © 2025 (toiletmap.org.uk, CC BY 4.0), door ons ingekort', n: 8000, lijst: 'https://www.toiletmap.org.uk/dataset', kies: brits },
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
  const uit = new Map(), soort = g.soort || 'wc';
  for (const { p, lat, lon } of punten) {
    if (!PB.inGebied({ lat, lon })) continue;
    const k = g.kies(p); if (!k) continue;
    const id = 'gemeente/' + number([lat.toFixed(5), lon.toFixed(5), soort].join());
    uit.set(id, [+lat.toFixed(6), +lon.toFixed(6), soort, id, g.z ? { ...k, z: g.z } : k]);
  }
  return [...uit.values()];
}
// De Britse lijst krijgt elke nacht een nieuw adres; dat staat op hun pagina.
async function toiletmap(url, opt) {
  const r = await fetch(url, { headers: { ...opt.headers, Accept: 'text/html' }, signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error('HTTP ' + r.status);
  const m = /https:\/\/\w+\.public\.blob\.vercel-storage\.com\/exports\/[^"\s<>]+\.json\?download=1/.exec(await r.text()); if (!m) throw new Error('link niet gevonden');
  const d = await getJson(m[0], opt); if (!Array.isArray(d)) throw new Error('onbekend antwoord');
  return d.map(p => ({ p, lat: p.location?.coordinates?.[1], lon: p.location?.coordinates?.[0] }));
}
export const haal = async (g, opt) => lees(g, await (g.lijst ? toiletmap(g.lijst, opt) : g.arcgis ? arcgis(g.arcgis, opt) : geojson(g.geojson, opt)));
