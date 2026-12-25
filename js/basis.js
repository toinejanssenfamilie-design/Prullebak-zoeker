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

  const AREA = { south: 50.74, west: 3.34, north: 53.58, east: 7.25 };   // Nederland
  // De lijst is geknipt in vakjes van ongeveer 5,5 bij 5,5 km. De app haalt alleen de vakjes op die je nodig hebt.
  const vakVan = p => Math.floor(p.lat * 20 + 1e-9) + '_' + Math.floor(p.lon * 12.5 + 1e-9);
  const vakRand = k => { const [y, x] = k.split('_').map(Number); return { south: y / 20, north: (y + 1) / 20, west: x / 12.5, east: (x + 1) / 12.5 }; };
  // Wat we per vakje tellen, in deze volgorde. wcvrij: zonder de toiletten die alleen voor klanten zijn.
  const TEL = ['wc', 'wcvrij', 'water'];
  const SOURCES = {
    osm:      { name: 'OpenStreetMap', credit: '© OpenStreetMap-bijdragers', licence: 'ODbL', url: 'https://www.openstreetmap.org/copyright' },
    gemeente: { name: 'Gemeenten en RIVM', credit: 'Open data van gemeenten en het RIVM', licence: 'per lijst anders, zoals CC0 en CC BY', url: 'https://data.overheid.nl' },
    bgt:      { name: 'BGT', credit: 'BGT, Kadaster (PDOK)', licence: 'CC0', url: 'https://api.pdok.nl/lv/bgt/ogc/v1' }
  };
  const bron = id => /^(bgt|gemeente|mens)\//.exec(id)?.[1] || 'osm';

  // Een rij is [lat, lon, soorten, id, weetjes]. Weetjes, alleen als we het weten:
  // n naam, h openingstijden, f gratis (no) of betaald (yes), c bedrag, a toegang, v in een gebouw, w rolstoel, x voor wie (m mannen, v vrouwen, b iedereen),
  // p adres, q het dichtstbijzijnde adres (niet dat van de plek zelf), e verdieping, b beheerder, t website, d uitleg, r douche, m wanneer nagekeken,
  // u alleen urinoirs, l verschoontafel, s werkt niet het hele jaar, g plek geschat, o mogelijk verouderd, j jaar
  // We laten alleen toiletten zien die er zeker zijn: een bron zegt dat ze er zijn. Geen gok (k), geen geschatte plek (g) en geen verouderde (o).
  const zeker = r => !(String(r[2]).includes('wc') && r[4] && (r[4].k || r[4].g || r[4].o));
  const DICHT = /^(customers|residents|permit)$/;
  const open = r => { const i = r[4] && typeof r[4] === 'object' ? r[4] : {}; return { lat: r[0], lon: r[1], types: r[2].split(',').filter(t => TYPE_IDS.includes(t)), id: r[3], i, restricted: DICHT.test(i.a || ''), source: bron(r[3]), old: !!i.o, year: i.j || 0 }; };
  // Gegevens van buiten kunnen kapot of vervalst zijn. Alleen goede rijen blijven over, zodat een slechte rij de app niet stopt.
  const okRow = r => Array.isArray(r) && Number.isFinite(r[0]) && Number.isFinite(r[1]) &&
    r[0] > AREA.south - .02 && r[0] < AREA.north + .02 && r[1] > AREA.west - .02 && r[1] < AREA.east + .02 &&
    typeof r[2] === 'string' && r[2].split(',').some(t => TYPE_IDS.includes(t)) &&
    typeof r[3] === 'string' && /^\w{1,12}\/\d{1,16}$/.test(r[3]);
  const clean = (rows, max = 20000) => Array.isArray(rows) ? rows.slice(0, max).filter(r => okRow(r) && zeker(r)) : [];

  root.PB = { TYPES, TYPE_IDS, AREA, SOURCES, TEL, vakVan, vakRand, distance, bearing, wind, formatDistance, open, clean, zeker };
})(globalThis);
