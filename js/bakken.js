// Soorten bakken en rekenwerk. Gebruikt door de website en door scripts/haal-bakken.mjs.
(function (root) {
  'use strict';
  const TYPES = {
    straat:    { name: 'Prullenbak',     plural: 'Prullenbakken', hint: 'Kleine bak langs de weg' },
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

  const AREA = { south: 52.30, west: 4.49, north: 52.46, east: 4.72 };   // Haarlem en omstreken
  // Eerst servers die gebruik door apps toestaan. overpass-api.de is vooral voor kaartenmakers: alleen de wekelijkse bouw gebruikt die, als laatste.
  const SERVERS = ['https://overpass.private.coffee/api/interpreter', 'https://ovp.dresel.systems/api/interpreter'];
  const QUERY = `[out:json][timeout:60];nwr["amenity"~"^(waste_basket|waste_disposal|recycling)$"](${AREA.south},${AREA.west},${AREA.north},${AREA.east});out center tags;`;

  // Bronnen. Een letter in de rij zegt uit welke bron een bak komt; zonder letter is het OpenStreetMap.
  const SOURCES = {
    osm:       { code: '',  name: 'OpenStreetMap', credit: '© OpenStreetMap-bijdragers', licence: 'ODbL', url: 'https://www.openstreetmap.org/copyright' },
    heemstede: { code: 'h', name: 'Gemeente Heemstede', credit: 'Gemeente Heemstede', licence: 'CC0', url: 'https://data.overheid.nl/dataset/7169-afvalbakken-gemeente-heemstede' },
    bgt:       { code: 'b', name: 'BGT', credit: 'BGT, Kadaster (PDOK)', licence: 'CC0', url: 'https://api.pdok.nl/lv/bgt/ogc/v1' }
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
  const clean = rows => Array.isArray(rows) ? rows.slice(0, 20000).filter(okRow) : [];

  // Haalt OpenStreetMap op. Extra's voor de bouw: servers, headers, rounds (aantal rondes), wait (ms tussen rondes), check(lijst), log(tekst).
  async function download(minimum, { servers = SERVERS, headers = {}, rounds = 1, wait = 30000, check, log = () => {} } = {}) {
    const errors = {}, refused = new Set();
    for (let round = 1; round <= rounds; round++) {
      let pause = wait * round;
      for (const url of servers) {
        if (refused.has(url)) continue;
        try {
          const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: QUERY }), headers, signal: AbortSignal.timeout(70000) });
          if (!r.ok) {
            if (r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 408) refused.add(url);   // nog eens vragen heeft dan geen zin
            const after = Number(r.headers.get('retry-after')); if (after > 0) pause = Math.max(pause, Math.min(after, 180) * 1000);
            throw new Error('HTTP ' + r.status);
          }
          const d = await r.json();
          const rows = clean((d.elements || []).map(fromOsm).filter(Boolean).map(pack));
          if (d.remark || rows.length < minimum) throw new Error(d.remark || 'te weinig bakken: ' + rows.length);
          const list = { date: d.osm3s?.timestamp_osm_base || new Date().toISOString(), bins: rows };
          check?.(list);
          return list;
        } catch (e) { errors[url] = e.message; log(`Ronde ${round}, ${url}: ${e.message}`); }
      }
      if (round === rounds || servers.every(u => refused.has(u))) break;
      await new Promise(ok => setTimeout(ok, pause));
    }
    throw new Error(Object.entries(errors).map(e => e.join(': ')).join('; ') || 'geen server');
  }
  root.PB = { TYPES, TYPE_IDS, AREA, SOURCES, SERVERS, distance, bearing, wind, formatDistance, fromOsm, pack, unpack, clean, download };
})(globalThis);
