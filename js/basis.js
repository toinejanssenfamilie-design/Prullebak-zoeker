// Soorten plekken en rekenwerk. Gebruikt door de website en door scripts/haal.mjs.
(function (root) {
  'use strict';
  const TYPES = {
    wc:    { name: 'Toilet',   plural: 'Toiletten',  hint: 'Openbaar toilet' },
    water: { name: 'Watertap', plural: 'Drinkwater', hint: 'Vul hier je flesje' }
  };
  const TYPE_IDS = Object.keys(TYPES);

  const rad = d => d * Math.PI / 180;
  function distance(a, b) {
    const s = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
      Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  function bearing(a, b) {
    const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
    const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
      Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  }
  const WINDS = ['noorden', 'noordoosten', 'oosten', 'zuidoosten', 'zuiden', 'zuidwesten', 'westen', 'noordwesten'];
  const wind = deg => WINDS[Math.round(deg / 45) % 8];
  function formatDistance(m) {
    if (m < 10) return Math.round(m) + ' m';
    if (m < 1000) return Math.round(m / 5) * 5 + ' m';
    return (m / 1000).toFixed(1).replace('.', ',') + ' km';
  }

  // Waar we toiletten hebben, als ruwe vakken: Nederland, België, Duitsland, het Verenigd Koninkrijk en Madeira (pt, met Porto Santo; de rest van Portugal niet).
  const LANDEN = { nl: { south: 50.74, west: 3.34, north: 53.58, east: 7.25 }, be: { south: 49.49, west: 2.5, north: 51.52, east: 6.42 }, de: { south: 47.26, west: 5.85, north: 55.1, east: 15.06 }, gb: { south: 49.84, west: -8.68, north: 60.9, east: 1.8 }, pt: { south: 32.35, west: -17.35, north: 33.2, east: -16.2 } };
  const alle = Object.values(LANDEN), AREA = { south: Math.min(...alle.map(v => v.south)), west: Math.min(...alle.map(v => v.west)), north: Math.max(...alle.map(v => v.north)), east: Math.max(...alle.map(v => v.east)) };
  const binnen = (v, lat, lon, ruim = 0) => lat > v.south - ruim && lat < v.north + ruim && lon > v.west - ruim && lon < v.east + ruim;
  const inGebied = (p, ruim) => alle.some(v => binnen(v, p.lat, p.lon, ruim));
  // De grens van Nederland, grof nagetekend (lengte, breedte). Het vak hierboven is te ruim: daar vallen Antwerpen en Düsseldorf ook in.
  const GRENS = [[3.3, 51.7], [3.36, 51.37], [3.43, 51.24], [3.8, 51.21], [4.24, 51.35], [4.42, 51.36], [4.4, 51.45], [4.67, 51.42], [4.85, 51.41], [5.04, 51.47], [5.1, 51.43], [5.24, 51.26], [5.52, 51.28], [5.85, 51.14], [5.75, 50.95], [5.64, 50.87], [5.69, 50.75], [6.02, 50.75], [6.09, 50.92], [5.88, 51.05], [6.17, 51.15], [6.07, 51.24], [6.22, 51.36], [6.22, 51.5], [5.95, 51.75], [5.98, 51.83], [6.17, 51.9], [6.4, 51.83], [6.72, 51.9], [6.83, 51.98], [6.69, 52.04], [7.06, 52.24], [7.07, 52.38], [6.7, 52.49], [6.7, 52.65], [7.05, 52.64], [7.21, 53], [7.21, 53.25], [6.9, 53.45], [6.4, 53.65], [4.7, 53.4], [4.4, 52.6]];
  const inNL = p => { let in_ = false; for (let i = 0, j = GRENS.length - 1; i < GRENS.length; j = i++) { const [x1, y1] = GRENS[i], [x2, y2] = GRENS[j]; if (y1 > p.lat !== y2 > p.lat && p.lon < (x2 - x1) * (p.lat - y1) / (y2 - y1) + x1) in_ = !in_; } return in_; };
  // De lijst is geknipt in vakjes van ongeveer 5,5 bij 5,5 km. De app haalt alleen de vakjes op die je nodig hebt.
  const vakVan = p => Math.floor(p.lat * 20 + 1e-9) + '_' + Math.floor(p.lon * 12.5 + 1e-9);
  const vakRand = k => { const [y, x] = k.split('_').map(Number); return { south: y / 20, north: (y + 1) / 20, west: x / 12.5, east: (x + 1) / 12.5 }; };
  // Voor het overzicht horen 5 bij 5 vakjes bij één hok (27 km), en 10 bij 10 vakjes staan samen in één telbestand. Links van Greenwich zijn de getallen negatief.
  const deel = n => k => k.split('_').map(x => Math.floor(x / n)).join('_'), hokVan = deel(5), blokVan = deel(10);
  const bitVan = k => { const [y, x] = k.split('_').map(Number); return (y - Math.floor(y / 5) * 5) * 5 + x - Math.floor(x / 5) * 5; };   // welk van de 25 vakjes
  // Wat we per vakje tellen, in deze volgorde. wcvrij: zonder de toiletten die alleen voor klanten zijn.
  const TEL = ['wc', 'wcvrij', 'water'];
  const SOURCES = {
    osm:      { name: 'OpenStreetMap', credit: '© OpenStreetMap-bijdragers', licence: 'ODbL', url: 'https://www.openstreetmap.org/copyright' },
    gemeente: { name: 'Steden en open lijsten', credit: 'Open data van steden, het RIVM en Toilet Map', licence: 'per lijst anders, zoals CC0 en CC BY 4.0', url: 'https://www.toiletmap.org.uk/dataset' },
    bgt:      { name: 'BGT', credit: 'BGT, Kadaster (PDOK)', licence: 'CC0', url: 'https://api.pdok.nl/lv/bgt/ogc/v1' }
  };
  const bron = id => /^(bgt|gemeente|mens)\//.exec(id)?.[1] || 'osm';

  // Een rij is [lat, lon, soorten, id, weetjes]. Weetjes, alleen als we het weten:
  // n naam, h openingstijden, f gratis (no) of betaald (yes), c bedrag, a toegang, v in een gebouw, w rolstoel, x voor wie (m mannen, v vrouwen, b iedereen),
  // p adres, q het dichtstbijzijnde adres (niet dat van de plek zelf), e verdieping, b beheerder, t website, d uitleg, r douche, m wanneer nagekeken,
  // z land (be, de, gb of pt; niets is Nederland), u alleen urinoirs, l verschoontafel, s werkt niet het hele jaar, g plek geschat, o mogelijk verouderd, j jaar
  // We laten alleen toiletten zien die er zeker zijn: een bron zegt dat ze er zijn. Geen gok (k), geen geschatte plek (g) en geen verouderde (o).
  const zeker = r => !(String(r[2]).includes('wc') && r[4] && (r[4].k || r[4].g || r[4].o));
  const DICHT = /^(customers|residents|permit)$/;
  const open = r => { const i = r[4] && typeof r[4] === 'object' ? r[4] : {}; return { lat: r[0], lon: r[1], types: r[2].split(',').filter(t => TYPE_IDS.includes(t)), id: r[3], i, restricted: DICHT.test(i.a || ''), source: bron(r[3]), old: !!i.o, year: i.j || 0 }; };
  // Gegevens van buiten kunnen kapot of vervalst zijn. Alleen goede rijen blijven over, zodat een slechte rij de app niet stopt.
  const okRow = r => Array.isArray(r) && Number.isFinite(r[0]) && Number.isFinite(r[1]) &&
    inGebied({ lat: r[0], lon: r[1] }, .02) &&
    typeof r[2] === 'string' && r[2].split(',').some(t => TYPE_IDS.includes(t)) &&
    typeof r[3] === 'string' && /^\w{1,12}\/\d{1,16}$/.test(r[3]);
  const clean = (rows, max = 20000) => Array.isArray(rows) ? rows.slice(0, max).filter(r => okRow(r) && zeker(r)) : [];

  root.PB = { TYPES, TYPE_IDS, AREA, LANDEN, inGebied, inNL, hokVan, blokVan, bitVan, SOURCES, TEL, vakVan, vakRand, distance, bearing, wind, formatDistance, open, clean, zeker };
})(globalThis);
