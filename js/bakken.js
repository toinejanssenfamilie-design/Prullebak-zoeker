// Soorten bakken en rekenwerk. Gebruikt door de website en door scripts/haal-bakken.mjs.
(function (root) {
  'use strict';
  const TYPES = {
    straat:    { name: 'Prullenbak',     plural: 'Prullenbakken', hint: 'Voor klein afval op straat' },
    container: { name: 'Restafvalbak',   plural: 'Restafval',   hint: 'Grote bak voor restafval' },
    glas:      { name: 'Glasbak',        plural: 'Glas',         hint: 'Flessen en potten' },
    papier:    { name: 'Papierbak',      plural: 'Papier',       hint: 'Papier en karton' },
    plastic:   { name: 'Plasticbak',     plural: 'Plastic en blik', hint: 'Plastic, blik en pakken' },
    onbekend:  { name: 'Onbekende bak',  plural: 'Onbekend',     hint: 'De soort is niet bekend' }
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
  function boundsAround(p, m) {
    const dLat = m / 111195, dLon = dLat / Math.cos(rad(p.lat));
    return { south: p.lat - dLat, north: p.lat + dLat, west: p.lon - dLon, east: p.lon + dLon };
  }
  function formatDistance(m) {
    if (m < 10) return Math.round(m) + ' m';
    if (m < 1000) return Math.round(m / 5) * 5 + ' m';
    return (m / 1000).toFixed(1).replace('.', ',') + ' km';
  }

  // OpenStreetMap-element -> bak, of null als het geen openbare prullenbak is.
  const RECYCLING = {
    container: /^(waste|trash)$/,
    glas: /^(glass|glass_bottles)(:|$)/,
    papier: /^(paper|cardboard|newspaper|magazines|paper_packaging)$/,
    plastic: /^(plastic|plastic_packaging|plastic_bottles|pmd|pet|beverage_cartons|cans|aluminium_cans|steel_cans)$/i
  };
  const NAMES = { glas: /\bglas/i, papier: /\b(papier|karton)/i, plastic: /\b(plastic|pmd|pbd)/i, container: /\brestafval/i };
  function fromOsm(e) {
    const t = e.tags || {};
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (t.access === 'private' || t.access === 'no') return null;
    let types = [], note = '';
    if (t.amenity === 'waste_basket') {
      types = ['straat'];
      if (/^(dog_excrement|dog_waste)$/.test(t.waste || '')) note = 'hond';
    } else if (t.amenity === 'waste_disposal') {
      if (/^(organic|green_waste|chemical|hazardous|sewage)$/.test(t.waste || '')) return null;
      types = ['container'];
    } else if (t.amenity === 'recycling') {
      if (t.recycling_type === 'centre' || t.recycling_type === 'reverse_vending_machine') return null;
      const keys = Object.keys(t).filter(k => k.startsWith('recycling:') && t[k] !== 'no').map(k => k.slice(10));
      types = Object.keys(RECYCLING).filter(id => keys.some(k => RECYCLING[id].test(k)));
      if (!types.length && t.name) types = Object.keys(NAMES).filter(id => NAMES[id].test(t.name));
      if (!types.length) {
        // Alleen kleding, gft, batterijen en dergelijke: geen prullenbak.
        if (keys.some(k => k !== 'bottles')) return null;
        types = ['onbekend'];
      }
    } else return null;
    types.sort((a, b) => TYPE_IDS.indexOf(a) - TYPE_IDS.indexOf(b));
    const restricted = /^(residents|permit|customers)$/.test(t.access || '');
    return { key: `osm:${e.type}/${e.id}`, source: 'osm', types, lat, lon, status: 'approved', restricted, note };
  }

  const AREA = { south: 50.74, west: 3.34, north: 53.58, east: 7.25 };   // Nederland
  // De lijst is geknipt in vakjes van ongeveer 5,5 bij 5,5 km. De app haalt alleen de vakjes op die je nodig hebt.
  const vakVan = p => Math.floor(p.lat * 20 + 1e-9) + '_' + Math.floor(p.lon * 12.5 + 1e-9);
  const vakRand = k => { const [y, x] = k.split('_').map(Number); return { south: y / 20, north: (y + 1) / 20, west: x / 12.5, east: (x + 1) / 12.5 }; };
  // Wat we per vakje tellen, in deze volgorde. Zo weet de app waar de dichtstbijzijnde te vinden is zonder alles op te halen.
  const TEL = ['straat', 'container', 'glas', 'papier', 'plastic', 'onbekend', 'hond', 'alles', 'wc', 'wcvrij', 'water', 'textiel', 'batterij', 'milieustraat', 'statiegeld'];
  // Bronnen. Een letter in de rij zegt uit welke bron een bak komt; zonder letter is het OpenStreetMap.
  const SOURCES = {
    osm:       { code: '',  name: 'OpenStreetMap', credit: '© OpenStreetMap-bijdragers', licence: 'ODbL', url: 'https://www.openstreetmap.org/copyright' },
    heemstede: { code: 'h', name: 'Gemeente Heemstede', credit: 'Gemeente Heemstede', licence: 'CC0', url: 'https://data.overheid.nl/dataset/7169-afvalbakken-gemeente-heemstede' },
    bgt:       { code: 'b', name: 'BGT', credit: 'BGT, Kadaster (PDOK)', licence: 'CC0', url: 'https://api.pdok.nl/lv/bgt/ogc/v1' },
    gemeente:  { code: 'g', name: 'Gemeenten', credit: 'Open data van gemeenten', licence: 'per gemeente anders, zoals CC0 en CC BY', url: 'https://data.overheid.nl' }
  };
  const BY_CODE = Object.fromEntries(Object.entries(SOURCES).map(([id, s]) => [s.code, id]));

  // Compact: [lat, lon, soorten, id, 1 = alleen voor bewoners, 1 = hondenpoepbak]
  // Bakken uit andere bronnen hebben er drie bij: [..., bronletter, 1 = mogelijk verouderd, jaar van registratie of 0]
  const pack = b => {
    const r = [+b.lat.toFixed(6), +b.lon.toFixed(6), b.types.join(','), b.key.slice(b.key.indexOf(':') + 1), b.restricted ? 1 : 0, b.note === 'hond' ? 1 : 0];
    const code = SOURCES[b.source]?.code;
    return code ? [...r, code, b.old ? 1 : 0, b.year || 0] : r;
  };
  const unpack = r => ({ lat: r[0], lon: r[1], types: r[2].split(','), id: r[3], restricted: !!r[4], dog: !!r[5], source: BY_CODE[r[6] || ''] || 'osm', old: !!r[7], year: r[8] || 0 });

  // Gegevens van buiten kunnen kapot of vervalst zijn. Alleen goede rijen blijven over, zodat een slechte rij de app niet stopt.
  const okRow = r => Array.isArray(r) && Number.isFinite(r[0]) && Number.isFinite(r[1]) &&
    r[0] > AREA.south - .02 && r[0] < AREA.north + .02 && r[1] > AREA.west - .02 && r[1] < AREA.east + .02 &&
    typeof r[2] === 'string' && r[2].split(',').every(t => TYPE_IDS.includes(t)) &&
    typeof r[3] === 'string' && /^\w{1,12}\/\d{1,15}$/.test(r[3]);
  const clean = (rows, max = 20000) => Array.isArray(rows) ? rows.slice(0, max).filter(okRow) : [];

  root.PB = { TYPES, TYPE_IDS, AREA, SOURCES, TEL, vakVan, vakRand, distance, bearing, wind, formatDistance, fromOsm, pack, unpack, clean };
})(globalThis);
